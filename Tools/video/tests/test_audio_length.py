"""Videos whose sound and picture have different lengths.

The result keeps the whole picture: silence at the end when the sound is shorter,
and the sound is cut when it is longer.
"""
import json
import re
import subprocess

import pytest

import video_processor
from video_processor import InvalidTrim, process_video

BRIGHT = {"procedure": "brightness", "params": {"brightness": 1.2}}


def trim(start, end):
    return {"procedure": "trim", "params": {"start": start, "end": end}}


def speed(factor):
    return {"procedure": "speed", "params": {"factor": factor}}


def make(path, picture, sound, codecs=("libx264", "aac")):
    subprocess.run([
        "ffmpeg", "-y", "-v", "error",
        "-f", "lavfi", "-i", f"testsrc=size=160x120:rate=25:duration={picture}",
        "-f", "lavfi", "-i", f"sine=frequency=440:duration={sound}",
        "-c:v", codecs[0], "-c:a", codecs[1], "-pix_fmt", "yuv420p", str(path),
    ], check=True)
    return str(path)


def lengths(path):
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "stream=codec_type,duration", "-of", "json", path],
        capture_output=True, text=True, check=True).stdout
    return {s["codec_type"]: float(s["duration"]) for s in json.loads(out)["streams"]}


def volume(path, start, end):
    """Mean volume of a part of the sound, in dB."""
    log = subprocess.run(
        ["ffmpeg", "-hide_banner", "-i", path, "-map", "0:a", "-af",
         f"atrim={start}:{end},volumedetect", "-f", "null", "-"], capture_output=True, text=True).stderr
    return float(re.search(r"mean_volume: (-?[\d.]+|-inf)", log)[1])


@pytest.mark.parametrize("picture, sound", [(4, 3.8), (4, 3), (4, 0.5), (20, 2)])
def test_shorter_sound_ends_in_silence(tmp_path, picture, sound):
    source = make(tmp_path / "in.mp4", picture, sound)
    out = str(tmp_path / "out.mp4")
    info = process_video(source, out, [BRIGHT])
    assert info["frames"] == picture * 25
    result = lengths(out)
    assert result["video"] == pytest.approx(picture, abs=0.05)
    assert result["audio"] == pytest.approx(picture, abs=0.1)
    assert volume(out, 0, sound - 0.1) > -40
    if picture - sound > 0.5:
        assert volume(out, sound + 0.2, picture) < -80


@pytest.mark.parametrize("picture, sound", [(3, 3.3), (3, 6), (1, 20)])
def test_longer_sound_is_cut(tmp_path, picture, sound):
    source = make(tmp_path / "in.mp4", picture, sound)
    out = str(tmp_path / "out.mp4")
    info = process_video(source, out, [BRIGHT])
    assert info["frames"] == picture * 25
    result = lengths(out)
    assert result["video"] == pytest.approx(picture, abs=0.05)
    assert result["audio"] == pytest.approx(picture, abs=0.1)
    assert volume(out, 0, picture) > -40


@pytest.mark.parametrize("tools, sound, expected", [
    ([speed(2)], 2, 2), ([speed(0.5)], 2, 8), ([speed(2)], 8, 2),
    ([trim(1, 4)], 2, 3),
    ([trim(3, 4)], 2, 1),      # the window has no sound at all
    ([trim(0, 6)], 6, 4),      # the end of the file, which is the end of the sound
    ([trim(1, 4), speed(2)], 2, 1.5),
])
def test_with_trim_and_speed(tmp_path, tools, sound, expected):
    source = make(tmp_path / "in.mp4", 4, sound)
    out = str(tmp_path / "out.mp4")
    process_video(source, out, tools)
    result = lengths(out)
    assert result["video"] == pytest.approx(expected, abs=0.1)
    assert result["audio"] == pytest.approx(expected, abs=0.1)


def test_a_trim_after_the_last_image_is_invalid(tmp_path):
    source = make(tmp_path / "in.mp4", 2, 6)
    with pytest.raises(InvalidTrim):
        process_video(source, str(tmp_path / "out.mp4"), [trim(3, 5)])


@pytest.mark.parametrize("picture, sound", [(4, 2), (2, 4)])
@pytest.mark.parametrize("name, codecs", [("in.mov", ("libx264", "aac")), ("in.webm", ("libvpx", "libopus")), ("in.mkv", ("libx264", "aac"))])
def test_other_containers(tmp_path, monkeypatch, name, codecs, picture, sound):
    if name == "in.mkv":  # a file that does not say the length of each stream
        monkeypatch.setattr(video_processor, "_stream_duration", lambda _stream: None)
    source = make(tmp_path / name, picture, sound, codecs)
    out = str(tmp_path / "out.mp4")
    process_video(source, out, [BRIGHT])
    assert lengths(out)["video"] == pytest.approx(picture, abs=0.1)
    assert lengths(out)["audio"] == pytest.approx(picture, abs=0.1)


def test_progress_reaches_the_end_with_a_longer_sound(tmp_path):
    source = make(tmp_path / "in.mp4", 2, 8)
    seen = []
    process_video(source, str(tmp_path / "out.mp4"), [BRIGHT], seen.append)
    assert seen[-2] >= 90 and seen[-1] == 100


@pytest.mark.parametrize("picture, sound, seconds", [(6, 1, 3), (2, 6, 2)])
def test_preview(tmp_path, picture, sound, seconds):
    source = make(tmp_path / "in.mp4", picture, sound)
    out = str(tmp_path / "out.mp4")
    process_video(source, out, [BRIGHT], preview=True)
    assert lengths(out)["video"] == pytest.approx(seconds, abs=0.1)


@pytest.mark.parametrize("picture, sound", [(4, 2), (2, 4)])
def test_captions_and_extraction(tmp_path, monkeypatch, picture, sound):
    import subtitles

    class Silence:
        def transcribe(self, _path, **_options):
            return iter([]), None

    monkeypatch.setattr(subtitles, "speech_model", Silence)
    source = make(tmp_path / "in.mp4", picture, sound)
    out = str(tmp_path / "out.mp4")
    process_video(source, out, [{"procedure": "subtitles", "params": {}}, BRIGHT])
    assert lengths(out)["video"] == pytest.approx(picture, abs=0.1)
    assert lengths(out)["audio"] == pytest.approx(picture, abs=0.1)

    result = process_video(source, str(tmp_path / "result.mp4"),
                           [BRIGHT, {"procedure": "extract_frames", "params": {"count": 4, "format": "png"}}])
    step = picture / 4
    assert [f["time"] for f in result["frames"]] == pytest.approx([0, step, 2 * step, 3 * step], abs=0.05)


def test_the_encoder_does_not_hold_images_waiting_for_the_sound(tmp_path, monkeypatch):
    """REQ-F3-MERGE-025: with -shortest, up to 10 s of 4K images stayed in memory."""
    commands = []
    popen = subprocess.Popen
    monkeypatch.setattr(video_processor.subprocess, "Popen",
                        lambda command, *a, **k: commands.append(command) or popen(command, *a, **k))
    source = tmp_path / "in.mp4"
    make(source, 2, 3)
    for tools, length in (([BRIGHT], 2), ([speed(2)], 1)):
        commands.clear()
        info = process_video(str(source), str(tmp_path / "out.mp4"), tools)
        encoder = next(c for c in commands if "libx264" in c)
        assert "-shortest" not in encoder
        assert all("-threads" in c for c in commands if c[0] == "ffmpeg")
        assert abs(info["video_duration"] - length) < 0.001 and info["frames"] == length * 25
        assert abs(info["duration"] - length) < 0.04, "the sound ends with the picture"
