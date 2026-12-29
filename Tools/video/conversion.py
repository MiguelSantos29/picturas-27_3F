"""Converts a video to another format or quality (UC-F3-03).

The formats are in formats.py. Here is what a conversion does to a video that no effect
changed: the file stays the same, or the picture and the sound are copied or compressed,
each one for itself. An edited video is written in its final format by the effects, the
merge or the audio, so that it is compressed only once (DA-04).

What happens to the picture is decided with the same criteria as
projects/utils/conversion.js, which tells it to the user before the run.
"""
import os
import shutil
import subprocess
import tempfile

from formats import MP4, container_of, container_options, format_of, picture_options, sound_options
from video_processor import (DECODER_THREADS, DURATION_TOLERANCE_S, ENCODER_THREADS, IN_PLACE, ProcessingError,
                             check_output, exactly, picture_duration, probe, read_errors)


def picture_can_be_copied(info: dict, form=MP4) -> bool:
    """The codec of the format with 8 bits, which every browser shows, in a picture that does
    not start late: that one has to be filled from 0. WebM players ignore a stored rotation."""
    return (info["video_codec"] == form.picture and info["pix_fmt"] in form.pixels
            and info["video_start"] <= DURATION_TOLERANCE_S
            and (form.picture != "vp9" or container_of(info) == "webm" or not info["rotation"]))


def sound_can_be_copied(info, form=MP4):
    return info["audio_codec"] == form.sound


def ffmpeg(*args):
    result = subprocess.run(["ffmpeg", "-y", "-v", "error", *args], capture_output=True, text=True)
    if result.returncode:
        raise ProcessingError(result.stderr.strip()[-500:] or "ffmpeg failed")


def _finish(partial, output_path, result, mode, progress_cb):
    os.replace(partial, output_path)
    result["frames"] = round(result["duration"] * result["fps"])
    result["mode"] = mode
    if progress_cb:
        progress_cb(100)
    return result


def _run_with_progress(command, seconds, progress_cb):
    """Runs ffmpeg and reports the percentage of the result that is written, once a second."""
    with tempfile.TemporaryFile() as errors:
        process = subprocess.Popen(["ffmpeg", "-y", "-v", "error", "-progress", "pipe:1", "-stats_period", "1", *command],
                                   stdout=subprocess.PIPE, stderr=errors, text=True)
        try:
            for line in process.stdout:
                name, _, value = line.strip().partition("=")
                if name == "out_time_us" and value.lstrip("-").isdigit() and progress_cb:
                    progress_cb(max(0, min(99, int(int(value) / 1e4 / seconds))))
            if process.wait() != 0:
                raise ProcessingError(read_errors(errors) or "Failed to convert the video")
        finally:
            if process.poll() is None:
                process.kill()
            process.wait()


def write_unedited(input_path, output_path, encoding, allow_copy, progress_cb=None):
    """The result of a video that no other tool changed, in the format of `encoding`."""
    info = probe(input_path)
    form = format_of(encoding)
    copy_picture = allow_copy and picture_can_be_copied(info, form)
    copy_sound = allow_copy and sound_can_be_copied(info, form)
    partial = output_path + ".part"
    os.makedirs(os.path.dirname(os.path.abspath(output_path)), exist_ok=True)
    try:
        same_container = container_of(info) == encoding.get("format", "mp4")
        if copy_picture and same_container and (copy_sound or not info["has_audio"]):
            shutil.copyfile(input_path, partial)
            return _finish(partial, output_path, probe(partial), "unchanged", progress_cb)

        seconds = picture_duration(input_path, info)
        sound = []
        if info["has_audio"]:
            # A copied sound keeps its length; the other ones get the one of the picture
            sound = ["-map", "0:a:0", *(["-c:a", "copy"] if copy_sound else
                                        sound_options(encoding, IN_PLACE, exactly(seconds)))]
        if copy_picture:
            ffmpeg("-i", input_path, "-map", "0:v:0", "-c:v", "copy", *sound, *container_options(encoding), partial)
        else:
            # The same timeline and size as in the effects: constant fps, filled from 0, and an
            # odd size gains one pixel. Straight from the decoder, the colors are not converted.
            picture = (f"fps={info['fps_str']}:start_time=0,trim=end={seconds:.6f},"
                       "scale=out_range=tv,pad=ceil(iw/2)*2:ceil(ih/2)*2")
            _run_with_progress([*DECODER_THREADS, "-i", input_path, "-map", "0:v:0", "-vf", picture,
                                *picture_options(encoding, ENCODER_THREADS), *sound,
                                *container_options(encoding), partial], seconds, progress_cb)
        result = check_output(partial, seconds, info["fps"])
        return _finish(partial, output_path, result, "copy" if copy_picture else "reencode", progress_cb)
    finally:
        if os.path.exists(partial):
            os.remove(partial)


def with_original_sound(edited, original, output_path, encoding):
    """Gives an edited picture the sound of the original, as it was: no tool changed it."""
    partial = output_path + ".part"
    try:
        ffmpeg("-i", edited, "-i", original, "-map", "0:v:0", "-map", "1:a:0", "-c", "copy", *container_options(encoding), partial)
        info = probe(edited, prefer_video_duration=True)
        result = check_output(partial, info["duration"], info["fps"])
        return _finish(partial, output_path, result, "reencode", None)
    finally:
        if os.path.exists(partial):
            os.remove(partial)


def write_player_copy(video):
    """Some browsers do not play MOV: next to it goes a MP4 with the same picture and sound,
    which is only for the player (REQ-F3-CONVERT-010)."""
    target = f"{os.path.splitext(video)[0]}.player.mp4"
    info = probe(video, prefer_video_duration=True)
    ffmpeg("-i", video, "-map", "0:v:0", "-map", "0:a:0?", "-c", "copy", *MP4.container, target)
    check_output(target, info["duration"], info["fps"])
    return target
