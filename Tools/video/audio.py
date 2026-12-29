"""Removes, replaces or extracts the sound of a video (UC-F3-02).

One piece per mode (DA-05). The effects end first and stay in a file; then the sound is
treated, and the picture is copied as it is. So it is only encoded when an effect changes
it, or when it is not H.264 with 8 bits.
"""
import json
import os
import subprocess
import tempfile
from pathlib import Path

from merge import merge_videos
from video_processor import (DURATION_TOLERANCE_S, FINAL, INTERMEDIATE, OutputCheckFailed, ProcessingError,
                             atempo_chain, check_output, picture_can_be_copied, probe, process_video,
                             resolve_speed, time_window, validate_tools)

M4A_AUDIO = ["-c:a", "aac", "-b:a", "192k"]
# Part of the progress of what comes before the sound, which is quick
BEFORE_SOUND = 0.95


class NoAudioStream(Exception):
    """There is no sound to extract."""


def _ffmpeg(*args):
    result = subprocess.run(["ffmpeg", "-y", "-v", "error", *args], capture_output=True, text=True)
    if result.returncode:
        raise ProcessingError(result.stderr.strip()[-500:] or "Failed to change the sound")


def _exactly(seconds):
    """Filters that fill with silence, or cut, to get this length."""
    return f"apad=whole_dur={seconds:.6f},atrim=end={seconds:.6f}"


# Keeps the sound in its place when it starts late or has gaps
IN_PLACE = "aresample=async=1:first_pts=0"


def _without_sound(_audio, _seconds, _encoding):
    return [], ["-an"]


def _with_new_sound(audio, seconds, encoding):
    # From the start of the video, and only the sound: an MP3 may have a cover
    return (["-i", audio["uri"]],
            ["-map", "1:a:0", "-af", f"{IN_PLACE},{_exactly(seconds)}", "-ar", "48000", *encoding["audio"]])


# What each mode adds to the command that writes the video: inputs and options
SOUND_OF = {"remove": _without_sound, "replace": _with_new_sound}


def _write_video(source, output_path, audio, encoding):
    """Writes the picture of `source`, untouched, with the sound of the mode."""
    info = probe(source)
    seconds = info["video_duration"] or info["duration"]
    inputs, options = SOUND_OF[audio["mode"]](audio, seconds, encoding)
    # A picture that starts after its old sound now starts at once
    late = ["-itsoffset", f"{-info['video_start']:.6f}"] if info["video_start"] > 0 else []
    _ffmpeg(*late, "-i", source, *inputs, "-map", "0:v:0", "-c:v", "copy", *options,
            "-movflags", "+faststart", "-f", "mp4", output_path)
    result = check_output(output_path, seconds, info["fps"])
    if result["has_audio"] != (audio["mode"] == "replace"):
        raise OutputCheckFailed("The result does not have the expected sound")
    result["frames"] = round(result["duration"] * result["fps"])
    return result


def _change_sound(output_path, audio, encoding, before, progress_cb):
    """`before(path)` returns the video whose sound changes: `path`, if it had to write one."""
    target = Path(output_path).resolve()
    target.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="audio-", dir=target.parent) as work:
        source = before(str(Path(work) / "edited.mp4"))
        partial = str(Path(work) / "sound.mp4")
        result = _write_video(source, partial, audio, encoding)
        os.replace(partial, target)
    if progress_cb:
        progress_cb(100)
    return result


def _scaled(progress_cb):
    return progress_cb and (lambda percent: progress_cb(int(percent * BEFORE_SOUND)))


def process_audio(input_path, output_path, tools, audio, progress_cb=None, preview=False,
                  intermediate=False, allow_copy=False):
    """The effects of one video and then its audio tool ({mode, uri})."""
    if audio["mode"] == "extract":
        return extract_sound(input_path, output_path, tools, progress_cb, allow_copy)
    options = {"preview": preview, "intermediate": intermediate, "allow_copy": allow_copy}
    info = probe(input_path)
    if audio["mode"] == "remove" and not info["has_audio"]:
        return process_video(input_path, output_path, tools, progress_cb=progress_cb, **options)

    def before(edited):
        if allow_copy and not tools and picture_can_be_copied(info):
            return input_path
        process_video(input_path, edited, tools, progress_cb=_scaled(progress_cb), **options)
        return edited

    return _change_sound(output_path, audio, INTERMEDIATE if intermediate else FINAL, before, progress_cb)


def merge_with_audio(inputs, output_path, audio, progress_cb=None):
    """Joins the videos and then changes the sound of the final one, so a song goes on
    without a break from one video to the next (REQ-F3-AUDIO-015)."""
    def before(edited):
        merge_videos(inputs, edited, progress_cb=_scaled(progress_cb))
        return edited

    if audio["mode"] == "remove" and not any(probe(video["uri"])["has_audio"] for video in inputs):
        return merge_videos(inputs, output_path, progress_cb=progress_cb)
    # The final video always has stereo sound (REQ-F3-MERGE-029)
    stereo = {**FINAL, "audio": [*FINAL["audio"], "-ac", "2"]}
    return _change_sound(output_path, audio, stereo, before, progress_cb)


# --------------------------------------------------------------------------- extract

def _passes(tools):
    """The trims and speeds, in the groups in which the video would apply them: the
    captions, which do not change the sound, start another one."""
    groups = [[]]
    for tool in tools:
        if tool.get("procedure") == "subtitles":
            groups.append([])
        elif tool.get("procedure") in ("trim", "speed"):
            groups[-1].append(tool)
    return [group for group in groups if group]


def _check_sound(path, expected):
    result = subprocess.run(["ffprobe", "-v", "error", "-print_format", "json", "-show_format", "-show_streams", path],
                            capture_output=True, text=True)
    data = json.loads(result.stdout or "{}")
    if result.returncode or [s["codec_type"] for s in data.get("streams", [])] != ["audio"]:
        raise OutputCheckFailed("The sound that was written cannot be opened")
    duration = float(data["format"].get("duration") or 0)
    if abs(duration - expected) > DURATION_TOLERANCE_S + 1e-3:
        raise OutputCheckFailed(f"The sound has {duration:.2f} s and should have {expected:.2f} s")
    return {"duration": duration, "audio_codec": data["streams"][0]["codec_name"]}


def extract_sound(input_path, output_path, tools, progress_cb=None, allow_copy=False):
    """Writes the first sound track of the video to an M4A, with its trims and speeds."""
    validate_tools(tools)
    info = probe(input_path)
    if not info["has_audio"]:
        raise NoAudioStream("The video has no sound")

    # The picture sets the length, as in the videos
    seconds = info["video_duration"] or info["duration"]
    passes = _passes(tools)
    same_length = info["audio_duration"] and abs(info["audio_duration"] - seconds) <= DURATION_TOLERANCE_S
    if allow_copy and not passes and info["audio_codec"] == "aac" and same_length:
        options = ["-c:a", "copy"]
    else:
        filters = [IN_PLACE, _exactly(seconds)]
        for group in passes:
            known = info if group is passes[0] else {"duration": seconds, "video_duration": seconds}
            start, end = time_window(group, known)
            speed = resolve_speed(group)
            seconds = (end - start) / speed
            filters += [f"atrim=start={start:.6f}:end={end:.6f}", "asetpts=PTS-STARTPTS", atempo_chain(speed), _exactly(seconds)]
        options = ["-af", ",".join(filters), *M4A_AUDIO]

    target = Path(output_path).resolve()
    target.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="audio-", dir=target.parent) as work:
        partial = str(Path(work) / "sound.m4a")
        _ffmpeg("-i", input_path, "-map", "0:a:0", "-map_chapters", "-1", *options, "-movflags", "+faststart", "-f", "ipod", partial)
        result = _check_sound(partial, seconds)
        os.replace(partial, target)
    if progress_cb:
        progress_cb(100)
    return {**result, "output_type": "audio"}
