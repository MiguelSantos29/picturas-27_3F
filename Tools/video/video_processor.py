"""PictuRAS video processing.

Decodes the video once with ffmpeg, applies the effect pipeline to every
frame with the same PIL operations as the image tools, and encodes once to
MP4/H.264 + AAC, or to the format of the conversion, keeping the audio.

Trim (time cut) is resolved before decoding: only the [start, end] window is
read, and the audio is cut on the same window so it stays in sync with the
picture.

Speed changes the playback rate (0.25x to 5x): frame timestamps are rescaled
while decoding and the audio tempo is changed by the same factor, so both stay
in sync. Trim times always refer to the original video.
"""
import json
import os
import subprocess
import tempfile
import time
from pathlib import Path
from fractions import Fraction

from PIL import Image

from effects import SUPPORTED, UnsupportedEffect, apply_frame_effects
from formats import container_options, encoding_of, format_of, picture_options, sound_options

# Preview: only the first seconds
PREVIEW_SECONDS = float(os.getenv("VIDEO_PREVIEW_SECONDS", "3"))

# Allowed playback speed factors
MIN_SPEED = 0.25
MAX_SPEED = 5.0


class InvalidVideo(Exception):
    """File is not a readable video (corrupted, no video stream, ...)."""


class InvalidTrim(Exception):
    """Trim parameters outside the video duration or with end before start."""


class InvalidSpeed(Exception):
    """Speed factor outside the allowed range or not numeric."""


class ProcessingError(Exception):
    """ffmpeg failure while decoding or encoding."""


class OutputCheckFailed(Exception):
    """The produced file is truncated or cannot be opened."""


# Accepted difference between the expected and the real duration of a result
DURATION_TOLERANCE_S = 0.1

# How a video is written. In a pipeline of phase 3 only the last step compresses with
# loss: the others are almost lossless (DA-04).
FINAL = encoding_of("mp4", "medium")
CAPTIONS = {"crf": "23", "audio": ["-c:a", "aac"]}  # without phase 3 tools
INTERMEDIATE = {"crf": "12", "audio": ["-c:a", "pcm_s16le"]}
# ffmpeg starts one thread per processor, and each one holds whole images: in 4K that alone
# went over the memory limit of the worker. The effects set the pace, not the codec.
DECODER_THREADS = ["-threads", "2"]
ENCODER_THREADS = ["-threads", "4"]
# Longest time to burn captions: as before, or up to the deadline of the task (L14)
CAPTIONS_TIMEOUT_S = 1800
LONG_CAPTIONS_TIMEOUT_S = 3 * 3600

# Progress goes out at least this often, even if it did not rise 2%
PROGRESS_INTERVAL_S = 3


def _rotation(stream: dict) -> int:
    """Rotation stored in the file, in degrees (phones record portrait this way)."""
    values = [d["rotation"] for d in stream.get("side_data_list", []) if "rotation" in d]
    values.append((stream.get("tags") or {}).get("rotate", 0))
    return round(float(values[0])) % 360


def _stream_duration(stream):
    """Duration of one stream in seconds, or None if the file does not say it."""
    if not stream:
        return None
    if stream.get("duration"):
        return float(stream["duration"])
    try:  # WebM, which writes the end and not the length: "00:00:10.040000000"
        hours, minutes, seconds = stream["tags"]["DURATION"].split(":")
        return int(hours) * 3600 + int(minutes) * 60 + float(seconds) - float(stream.get("start_time") or 0)
    except (KeyError, ValueError):
        return None


def _timeline(stream, origin):
    """When a stream starts and ends, in seconds after `origin`, the start of the file:
    picture and sound may start at different times. The end is None if the file does not
    say it."""
    start = max(0.0, float((stream or {}).get("start_time") or 0) - origin)
    length = _stream_duration(stream)
    return start, None if length is None else start + length


def probe(path: str, prefer_video_duration: bool = False) -> dict:
    """Reads the video characteristics with ffprobe.

    Width and height are the visible ones: ffmpeg applies the rotation stored in
    the file while decoding, so a 1920x1080 stream with 90 degrees is 1080x1920.
    Times count from the start of the file, so `video_duration` is the end of the picture.
    """
    cmd = [
        "ffprobe", "-v", "error", "-print_format", "json",
        "-show_format", "-show_streams", path,
    ]
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0:
        raise InvalidVideo(f"Unreadable video file: {res.stderr.strip()[:200]}")

    data = json.loads(res.stdout or "{}")
    streams = data.get("streams", [])
    video = next((s for s in streams if s.get("codec_type") == "video"), None)
    audio = next((s for s in streams if s.get("codec_type") == "audio"), None)
    if video is None:
        raise InvalidVideo("The file has no video stream")

    fmt = data.get("format", {})
    origin = float(fmt.get("start_time") or 0)
    video_start, video_end = _timeline(video, origin)
    audio_start, audio_end = _timeline(audio, origin)
    duration = float(
        (video_end if prefer_video_duration else None)
        or fmt.get("duration") or video.get("duration") or 0
    )
    if duration <= 0:
        raise InvalidVideo("Could not determine the video duration")

    fps_str = video.get("avg_frame_rate") or video.get("r_frame_rate") or "0/1"
    try:
        fps = float(Fraction(fps_str))
    except (ZeroDivisionError, ValueError):
        fps = 0.0
    if fps <= 0:
        fps_str, fps = "25/1", 25.0

    width, height = int(video["width"]), int(video["height"])
    rotation = _rotation(video)
    if rotation % 180 == 90:
        width, height = height, width

    return {
        "duration": duration,
        "video_duration": video_end,
        "video_start": video_start,
        "width": width,
        "height": height,
        "rotation": rotation,
        "fps": fps,
        "fps_str": fps_str,
        "video_codec": video.get("codec_name"),
        "pix_fmt": video.get("pix_fmt"),
        "major_brand": (fmt.get("tags") or {}).get("major_brand"),
        "audio_codec": audio.get("codec_name") if audio else None,
        "has_audio": audio is not None,
        "audio_duration": audio_end,
        "audio_start": audio_start,
        "audio_channels": int(audio.get("channels") or 0) if audio else 0,
        "format_name": fmt.get("format_name"),
        "size_bytes": int(fmt.get("size") or os.path.getsize(path)),
    }


def picture_duration(path: str, info: dict) -> float:
    """Where the picture ends, which is the length of a result."""
    if info["video_duration"]:
        return info["video_duration"]
    # The file does not say it: count the images
    result = subprocess.run(
        ["ffprobe", "-v", "error", "-select_streams", "v:0", "-count_packets",
         "-show_entries", "stream=nb_read_packets", "-of", "csv=p=0", path],
        capture_output=True, text=True)
    count = result.stdout.strip().strip(",")
    return info["video_start"] + int(count) / info["fps"] if count.isdigit() and int(count) else info["duration"]


def resolve_trim(tools: list, duration: float) -> tuple:
    """Composes the pipeline trims, in order, into one [start, end] window in seconds.

    Each trim's times are relative to the video as it is at that point of the
    pipeline (after the previous trims).
    """
    start, end = 0.0, float(duration)
    for tool in tools:
        if tool.get("procedure") != "trim":
            continue
        params = tool.get("params") or {}
        try:
            t_start = float(params.get("start", 0))
            t_end = float(params.get("end"))
        except (TypeError, ValueError):
            raise InvalidTrim("Trim requires numeric start and end (seconds)")
        length = end - start
        if t_start < 0 or t_end <= t_start:
            raise InvalidTrim("Trim end must be after its start")
        if t_start >= length or t_end > length + 1e-3:
            raise InvalidTrim(
                f"Trim [{t_start}, {t_end}] s is outside the video duration ({length:.2f} s)"
            )
        start, end = start + t_start, start + min(t_end, length)
    return start, end


def time_window(tools: list, info: dict) -> tuple:
    """The [start, end] seconds of the source that the trims leave.

    The picture sets the length of the result: a longer sound is cut and a shorter one
    gets silence.
    """
    start, end = resolve_trim(tools, info["duration"])
    if info["video_duration"]:
        if start >= info["video_duration"]:
            raise InvalidTrim("The trim starts after the last image of the video")
        end = min(end, info["video_duration"])
    return start, end


def resolve_speed(tools: list) -> float:
    """Combined playback speed of the pipeline (several speed effects multiply)."""
    factor = 1.0
    for tool in tools:
        if tool.get("procedure") != "speed":
            continue
        try:
            f = float((tool.get("params") or {}).get("factor"))
        except (TypeError, ValueError):
            raise InvalidSpeed("Speed requires a numeric factor")
        if not MIN_SPEED <= f <= MAX_SPEED:
            raise InvalidSpeed(f"Speed must be between {MIN_SPEED}x and {MAX_SPEED}x (got {f}x)")
        factor *= f
    return factor


def atempo_chain(factor: float) -> str:
    """ffmpeg atempo filters for `factor` (each atempo stage must be in [0.5, 2])."""
    stages = []
    while factor > 2.0:
        stages.append(2.0)
        factor /= 2.0
    while factor < 0.5:
        stages.append(0.5)
        factor /= 0.5
    stages.append(factor)
    return ",".join(f"atempo={s:.6f}" for s in stages)


# Keeps the sound in its place when it starts late or has gaps
IN_PLACE = "aresample=async=1:first_pts=0"


def exactly(seconds: float) -> str:
    """Filters that fill with silence, or cut, to get this length."""
    return f"apad=whole_dur={seconds:.6f},atrim=end={seconds:.6f}"


def validate_tools(tools: list) -> None:
    extractors = [i for i, tool in enumerate(tools) if tool.get("procedure") == "extract_frames"]
    if extractors:
        from frame_extraction import InvalidExtraction, validate_params
        if extractors != [len(tools) - 1]:
            raise InvalidExtraction("Frame extraction must appear once, at the end of the pipeline")
        validate_params(tools[-1].get("params", {}))
    for tool in tools:
        if tool.get("procedure") not in SUPPORTED | {"subtitles", "extract_frames"}:
            raise UnsupportedEffect(
                f"Effect '{tool.get('procedure')}' is not available for video"
            )


def even(n: int) -> int:
    """H.264/yuv420p requires even dimensions: an odd one gains a pixel."""
    return n + n % 2


def throttled(progress_cb, expected: int):
    """Counts one more frame each time it is called, and reports the percentage now and then."""
    frames, last_pct, last_time = 0, -1, time.monotonic()

    def count():
        nonlocal frames, last_pct, last_time
        frames += 1
        pct = min(99, int(frames * 100 / expected))
        late = time.monotonic() - last_time >= PROGRESS_INTERVAL_S
        if progress_cb and (late or (pct != last_pct and (pct - last_pct >= 2 or pct == 99))):
            last_pct, last_time = pct, time.monotonic()
            progress_cb(pct)

    return count


def check_output(path: str, expected: float, fps: float, tolerance: float = None) -> dict:
    """Opens a produced video and compares its duration with the expected one."""
    try:
        result = probe(path, prefer_video_duration=True)
    except InvalidVideo as error:
        raise OutputCheckFailed(str(error))
    # with very few frames per second, one frame is more than the tolerance
    if tolerance is None:
        tolerance = max(DURATION_TOLERANCE_S, 1 / fps)
    if abs(result["duration"] - expected) > tolerance + 1e-3:
        raise OutputCheckFailed(
            f"The result has {result['duration']:.2f} s and should have {expected:.2f} s"
        )
    return probe(path)


def _process_video(input_path: str, output_path: str, tools: list,
                  progress_cb=None, preview: bool = False, encoding: dict = FINAL) -> dict:
    """Applies `tools` (ordered) to the video at `input_path` and writes `output_path`.

    `progress_cb(percent: int)` is called as frames are processed.
    On failure no partial file is left at `output_path`.
    The original is never modified.
    """
    validate_tools(tools)
    speed = resolve_speed(tools)
    info = probe(input_path)
    start, end = time_window(tools, info)
    if preview:
        # the preview shows PREVIEW_SECONDS of output, i.e. PREVIEW_SECONDS * speed of source
        end = min(end, start + PREVIEW_SECONDS * speed)
    duration = end - start

    w, h = info["width"], info["height"]
    frame_bytes = w * h * 3
    expected_frames = max(1, round(duration / speed * info["fps"]))

    # rescale timestamps by the speed factor, then resample to the original frame rate
    # (frames are dropped when speeding up and duplicated when slowing down). A picture that
    # starts late is filled from 0 with its first image. The last filter cuts the window: -t
    # counts from the first image, so it only saves reading the rest.
    decode_cmd = [
        "ffmpeg", "-v", "error", *DECODER_THREADS, "-ss", f"{start:.3f}", "-t", f"{duration:.3f}",
        "-i", input_path, "-map", "0:v:0", "-an",
        "-vf", f"setpts=PTS/{speed:.6f},fps={info['fps_str']}:start_time=0,trim=end={duration / speed:.6f}",
        "-f", "rawvideo", "-pix_fmt", "rgb24", "-",
    ]

    os.makedirs(os.path.dirname(os.path.abspath(output_path)), exist_ok=True)
    tmp_out = output_path + ".part"
    dec_err = tempfile.TemporaryFile()
    enc_err = tempfile.TemporaryFile()
    decoder = subprocess.Popen(decode_cmd, stdout=subprocess.PIPE, stderr=dec_err)
    encoder = None
    frames = 0
    report = throttled(progress_cb, expected_frames)

    try:
        while True:
            raw = decoder.stdout.read(frame_bytes)
            if len(raw) < frame_bytes:
                break
            frame = Image.frombytes("RGB", (w, h), raw)
            out = apply_frame_effects(frame, tools)

            if encoder is None:
                encoder = _start_encoder(input_path, tmp_out, out.size, info,
                                         start, duration, speed, enc_err, encoding)
            try:
                encoder.stdin.write(out.tobytes())
            except BrokenPipeError:  # it stopped first, and its message says why (a full disk)
                encoder.wait()
                raise ProcessingError(read_errors(enc_err) or "Failed to encode the video") from None
            frames += 1
            report()

        decoder.stdout.close()
        if decoder.wait() != 0:
            raise ProcessingError(read_errors(dec_err) or "Failed to decode the video")
        if encoder is None:
            raise InvalidVideo("The video has no readable frames in the requested window")
        try:
            encoder.stdin.close()
        except BrokenPipeError:
            pass
        if encoder.wait() != 0:
            raise ProcessingError(read_errors(enc_err) or "Failed to encode the video")

        # When the file does not say how long the picture is, the images read do
        expected = duration / speed if info["video_duration"] else frames / info["fps"]
        result = check_output(tmp_out, expected, info["fps"])
        os.replace(tmp_out, output_path)
    except BaseException:
        for p in (decoder, encoder):
            if p and p.poll() is None:
                p.kill()
                p.wait()
        if os.path.exists(tmp_out):
            os.remove(tmp_out)
        raise
    finally:
        dec_err.close()
        enc_err.close()

    if progress_cb:
        progress_cb(100)

    result["frames"] = frames
    return result


def _start_encoder(input_path, out_path, size, info, start, duration, speed, err_file, encoding):
    ow, oh = size
    cmd = [
        "ffmpeg", "-y", "-v", "error",
        "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{ow}x{oh}",
        "-r", info["fps_str"], "-i", "-",
    ]
    if info["has_audio"]:
        # same time window as the video => audio in sync with the picture
        cmd += ["-ss", f"{start:.3f}", "-t", f"{duration:.3f}", "-i", input_path,
                "-map", "0:v:0", "-map", "1:a:0"]
        filters = [IN_PLACE]
        if abs(speed - 1.0) > 1e-6:
            # same speed factor on the audio => still in sync with the picture
            filters.append(atempo_chain(speed))
        # Only the sound is cut to the length of the picture. A limit on the whole result
        # would end the encoder before it gets the last images. Without a known length,
        # there is silence past the end, where -shortest cuts.
        filters.append(exactly(duration / speed) if info["video_duration"]
                       else f"apad=whole_dur={duration / speed + 1:.3f}")
        cmd += sound_options(encoding, *filters)
    else:
        cmd += ["-map", "0:v:0"]
    cmd += [
        # H.264/yuv420p requires even dimensions
        "-vf", "pad=ceil(iw/2)*2:ceil(ih/2)*2",
        *picture_options(encoding, ENCODER_THREADS),
        # -shortest keeps the images waiting in memory, up to 10 s of them: it is only for
        # files that do not say how long their picture is, and with 1 s
        *([] if info["video_duration"] else ["-shortest", "-shortest_buf_duration", "1"]),
        *container_options(encoding), out_path,
    ]
    return subprocess.Popen(cmd, stdin=subprocess.PIPE, stderr=err_file)


def read_errors(f) -> str:
    f.seek(0)
    return f.read().decode(errors="replace").strip()[-500:]


def process_video(input_path: str, output_path: str, tools: list,
                  progress_cb=None, preview: bool = False,
                  intermediate: bool = False, allow_copy: bool = False,
                  target: dict = None) -> dict:
    """The pipeline of one video.

    `intermediate`: another task will read the result, so it is written almost without
    loss. `allow_copy`: what nothing changes is copied. `target`: the encoding of a
    conversion. One of them comes in every pipeline with phase 3 tools; the others give the
    same result as before.
    """
    from conversion import (picture_can_be_copied, sound_can_be_copied, with_original_sound,
                            write_unedited)

    validate_tools(tools)
    if not tools and (target or (allow_copy and picture_can_be_copied(probe(input_path)))):
        return write_unedited(input_path, output_path, target or FINAL, allow_copy, progress_cb)

    def write(path, report):
        result = _apply_tools(input_path, path, tools, report, preview, target or FINAL, intermediate,
                              lossless_steps=intermediate or allow_copy or bool(target))
        result["mode"] = "reencode"
        return result

    # The sound that no tool changes is copied too (REQ-F3-CONVERT-009)
    changes_sound = any(tool.get("procedure") in ("trim", "speed") for tool in tools)
    if not (target and allow_copy) or changes_sound or not sound_can_be_copied(probe(input_path), format_of(target)):
        return write(output_path, progress_cb)
    folder = Path(output_path).resolve().parent
    folder.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="sound-", dir=folder) as work:
        edited = str(Path(work) / "edited")
        frames = write(edited, progress_cb)["frames"]
        return {**with_original_sound(edited, input_path, output_path, target), "frames": frames}


def _apply_tools(input_path, output_path, tools, progress_cb, preview, final, intermediate, lossless_steps):
    """Run caption stages in order, keeping the existing fast path for other tools.

    Captioning is a video-to-video effect. Effects after it act on the captioned
    frames too. Work stays temporary until the entire pipeline succeeds.

    `lossless_steps`: what one stage writes for the next is almost lossless (DA-04).
    """
    last_encoding = INTERMEDIATE if intermediate else final
    if tools and tools[-1].get("procedure") == "extract_frames":
        from frame_extraction import extract_frames
        if len(tools) == 1:
            # With no preceding edits, seek directly in the original. Extracting
            # a few stills must not transcode an entire long video or add a lossy
            # generation before a PNG export. Use video duration when available
            # so a longer audio stream does not create out-of-range sample times.
            return extract_frames(input_path, output_path,
                                  probe(input_path, prefer_video_duration=True),
                                  tools[-1].get("params", {}),
                                  progress_cb or (lambda _: None), preview=preview)
        target = Path(output_path).resolve()
        target.parent.mkdir(parents=True, exist_ok=True)
        with tempfile.TemporaryDirectory(prefix="frame-source-", dir=target.parent) as work:
            edited = str(Path(work) / "edited.mp4")
            # Sampling spans the complete edited timeline, including in preview.
            info = process_video(input_path, edited, tools[:-1],
                                 lambda pct: progress_cb(int(pct * 0.7)) if progress_cb else None,
                                 preview=False)
            return extract_frames(edited, output_path, info, tools[-1].get("params", {}),
                                  lambda pct: progress_cb(70 + int(pct * 0.3)) if progress_cb else None,
                                  preview=preview)
    if not any(t.get("procedure") == "subtitles" for t in tools):
        return _process_video(input_path, output_path, tools, progress_cb, preview, last_encoding)

    from subtitles import caption_video

    stages, pending = [], []
    for tool in tools:
        if tool.get("procedure") == "subtitles":
            # Normalize the first input to MP4/H.264 even when captioning is a no-op.
            if pending or not stages:
                stages.append(pending)
                pending = []
            stages.append(None)
        else:
            pending.append(tool)
    if pending:
        stages.append(pending)

    # A preview is the first seconds of the final timeline. Cutting the initial
    # input before a later trim/speed would discard needed frames or produce the
    # wrong preview length. Keep preceding stages complete until the final
    # temporal stage; ordinary pipelines still limit input before recognition.
    # This deliberately trades more recognition work for correct downstream cuts.
    preview_stage = max(
        (index for index, stage in enumerate(stages)
         if stage is not None and any(
             tool.get("procedure") in {"trim", "speed"} for tool in stage)),
        default=0,
    )

    target = Path(output_path).resolve()
    target.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="captions-", dir=target.parent) as work:
        current = input_path
        for index, stage in enumerate(stages):
            next_path = str(Path(work) / f"stage-{index}.mp4")

            def progress(percent):
                if progress_cb:
                    progress_cb(min(99, int((index + percent / 100) * 100 / len(stages))))

            is_last = index == len(stages) - 1
            encoding = INTERMEDIATE if lossless_steps and not is_last else last_encoding
            progress(0)
            if stage is None:
                source = probe(current, prefer_video_duration=True)
                burned = caption_video(current, next_path, probe(current), progress,
                                       encoding if lossless_steps else CAPTIONS,
                                       LONG_CAPTIONS_TIMEOUT_S if lossless_steps else CAPTIONS_TIMEOUT_S)
                if not burned and is_last and lossless_steps and not intermediate:
                    # Nothing to write: what was copied still has to be compressed
                    _process_video(current, next_path, [], progress, encoding=encoding)
                check_output(next_path, source["duration"], source["fps"])
            else:
                _process_video(current, next_path, stage, progress,
                               preview=preview and index == preview_stage, encoding=encoding)
            current = next_path
        result = probe(current)
        result["frames"] = round(result["duration"] * result["fps"])
        os.replace(current, target)
    if progress_cb:
        progress_cb(100)
    return result
