"""Joins several videos into one, with straight cuts (UC-F3-01).

The first video gives the size and the frame rate. The others are fitted with black
bars, and what has no sound gets silence. The images go one video at a time through a
pipe into a single encoder, the only lossy step (DA-04), so the memory does not depend
on the number of videos. The sound is prepared first, in the same way, without
compression.
"""
import os
import subprocess
import tempfile
from fractions import Fraction
from pathlib import Path

from video_processor import (DECODER_THREADS, DURATION_TOLERANCE_S, FINAL, InvalidVideo,
                             OutputCheckFailed, ProcessingError, check_output, even, probe, read_errors, throttled)

SAMPLE_RATE = 48000
SAMPLE_BYTES = 4  # stereo, 16 bits
CHUNK = 1 << 20
# Here the encoder sets the pace. More threads only take memory: 8 are as fast in 4K
ENCODER_THREADS = ["-threads", "8"]


def _picture_duration(path, info):
    """Where the picture ends, which is what a video adds to the final one."""
    if info["video_duration"]:
        return info["video_duration"]
    # The file does not say it: count the images
    result = subprocess.run(
        ["ffprobe", "-v", "error", "-select_streams", "v:0", "-count_packets",
         "-show_entries", "stream=nb_read_packets", "-of", "csv=p=0", path],
        capture_output=True, text=True)
    count = result.stdout.strip().strip(",")
    return info["video_start"] + int(count) / info["fps"] if count.isdigit() and int(count) else info["duration"]


def _fit(info, width, height):
    # Some phones record light from 0 to 255. Here all the videos get the usual 16 to 235,
    # or the whites and greys of one would change next to another (REQ-F3-MERGE-008).
    if (even(info["width"]), even(info["height"])) == (width, height):
        return f"scale=out_range=tv,pad={width}:{height}"  # an odd size gains one pixel, as in the effects
    return (f"scale={width}:{height}:force_original_aspect_ratio=decrease:force_divisible_by=2:out_range=tv,"
            f"pad={width}:{height}:(ow-iw)/2:(oh-ih)/2:black")


def _run(command):
    """Starts an ffmpeg that writes to a pipe. Its errors go to a file: a full pipe would stop it."""
    errors = tempfile.TemporaryFile()
    return subprocess.Popen(command, stdout=subprocess.PIPE, stderr=errors), errors


def _stop(process):
    if process.poll() is None:
        process.kill()
    process.wait()


def _write_frames(video, count, fps, size, encoder, on_frame):
    """Sends exactly `count` images of one video to the encoder."""
    width, height = size
    frame_bytes = width * height * 3 // 2
    decoder, errors = _run([
        "ffmpeg", "-v", "error", *DECODER_THREADS, "-i", video["uri"], "-map", "0:v:0", "-an",
        # from 0, so that a picture that starts late does not get ahead of its sound
        "-vf", f"fps={fps}:start_time=0,{_fit(video['info'], width, height)},setsar=1,format=yuv420p",
        "-frames:v", str(count), "-f", "rawvideo", "-",
    ])
    try:
        frame, written = None, 0
        while written < count:
            data = decoder.stdout.read(frame_bytes)
            if len(data) < frame_bytes:
                break
            frame = data
            encoder.stdin.write(frame)
            written += 1
            on_frame()
        decoder.stdout.close()
        if decoder.wait() != 0:
            raise ProcessingError(read_errors(errors) or "Failed to decode the video")
        if frame is None:
            raise InvalidVideo("The video has no readable frames")
        if count - written > DURATION_TOLERANCE_S * fps + 1:
            raise OutputCheckFailed(f"Only {written} of {count} images could be read")
        for _ in range(count - written):  # rounding: the last image stays a little longer
            encoder.stdin.write(frame)
            on_frame()
    finally:
        _stop(decoder)
        errors.close()


def _write_sound(video, count, target):
    """Writes exactly `count` samples of one video, with silence where there is no sound."""
    left = count * SAMPLE_BYTES
    if video["info"]["has_audio"]:
        # -ac 2 alone would lower a mono sound by 3 dB
        stereo = "pan=stereo|c0=c0|c1=c0," if video["info"]["audio_channels"] == 1 else ""
        decoder, errors = _run([
            "ffmpeg", "-v", "error", "-i", video["uri"], "-map", "0:a:0", "-vn",
            # keeps the sound in its place when it starts late or has gaps
            "-af", f"{stereo}aresample={SAMPLE_RATE}:async=1:first_pts=0",
            "-ac", "2", "-ar", str(SAMPLE_RATE), "-t", f"{count / SAMPLE_RATE + 1:.3f}", "-f", "s16le", "-",
        ])
        try:
            while data := decoder.stdout.read(CHUNK):
                target.write(data[:left])
                left -= min(left, len(data))
            decoder.stdout.close()
            if decoder.wait() != 0:
                raise ProcessingError(read_errors(errors) or "Failed to decode the sound")
        finally:
            _stop(decoder)
            errors.close()
    while left > 0:
        target.write(bytes(min(left, CHUNK)))
        left -= min(left, CHUNK)


def _start_encoder(sound, fps, size, output, errors):
    command = ["ffmpeg", "-y", "-v", "error", "-f", "rawvideo", "-pix_fmt", "yuv420p",
               "-s", f"{size[0]}x{size[1]}", "-r", str(fps), "-i", "-"]
    if sound:
        command += ["-f", "s16le", "-ar", str(SAMPLE_RATE), "-ac", "2", "-i", sound,
                    "-map", "0:v:0", "-map", "1:a:0", *FINAL["audio"]]
    command += ["-c:v", "libx264", *ENCODER_THREADS, "-preset", "veryfast", "-crf", FINAL["crf"],
                "-pix_fmt", "yuv420p", "-movflags", "+faststart", "-f", "mp4", output]
    return subprocess.Popen(command, stdin=subprocess.PIPE, stderr=errors)


def check_merge(path, expected, fps, videos):
    """The final video may be off by one image per video, besides the usual tolerance."""
    return check_output(path, expected, fps, tolerance=DURATION_TOLERANCE_S + videos / fps)


def merge_videos(inputs, output_path, progress_cb=None):
    """Joins `inputs` ({imgId, uri}, in order) into one MP4 at `output_path`.

    An error that comes from one of the videos carries its identifier in `img_id`.
    """
    def blame(video, work, *args):
        try:
            return work(*args)
        except Exception as error:
            error.img_id = video["imgId"]
            raise

    videos = [{**video, "info": blame(video, probe, video["uri"])} for video in inputs]
    first = videos[0]["info"]
    size = (even(first["width"]), even(first["height"]))
    fps = Fraction(first["fps_str"])

    # Each cut falls on an image of the final video. Counting from the start keeps the
    # rounding of one video from adding to the next, and the sound follows the images.
    end, cut = 0.0, 0
    for video in videos:
        end += blame(video, _picture_duration, video["uri"], video["info"])
        next_cut = max(cut + 1, round(end * fps))
        video["frames"] = next_cut - cut
        video["samples"] = round(next_cut / fps * SAMPLE_RATE) - round(cut / fps * SAMPLE_RATE)
        cut = next_cut

    target = Path(output_path).resolve()
    target.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="merge-", dir=target.parent) as work, \
            tempfile.TemporaryFile() as errors:
        sound = None
        if any(video["info"]["has_audio"] for video in videos):
            sound = str(Path(work) / "sound.pcm")
            with open(sound, "wb") as pcm:
                for video in videos:
                    blame(video, _write_sound, video, video["samples"], pcm)

        partial = str(Path(work) / "final.mp4")
        encoder = _start_encoder(sound, fps, size, partial, errors)
        report = throttled(progress_cb, cut)
        try:
            for video in videos:
                try:
                    _write_frames(video, video["frames"], fps, size, encoder, report)
                except BrokenPipeError:  # the encoder stopped: no video is to blame
                    raise ProcessingError(_ended(encoder, errors)) from None
                except Exception as error:
                    error.img_id = video["imgId"]
                    raise
            try:
                encoder.stdin.close()
            except BrokenPipeError:
                pass
            if encoder.wait() != 0:
                raise ProcessingError(_ended(encoder, errors))
        finally:
            _stop(encoder)

        result = check_merge(partial, end, float(fps), len(videos))
        os.replace(partial, target)
    if progress_cb:
        progress_cb(100)
    result["frames"] = cut
    return result


def _ended(encoder, errors):
    encoder.wait()
    return read_errors(errors) or "Failed to encode the video"
