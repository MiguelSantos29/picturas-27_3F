"""Orientation (REQ-F3-COM-051), check of the output and limits of the base."""
import subprocess

import pytest
from PIL import Image

from .conftest import make_video

import video_processor
from frame_extraction import InvalidExtraction, validate_params
from video_processor import (InvalidSpeed, OutputCheckFailed, check_output, probe, process_video,
                             resolve_speed)

BRIGHTNESS = [{"procedure": "brightness", "params": {"brightness": 1.0}}]


def frame(path, target):
    """A frame as a player shows it, with the rotation of the file applied."""
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-ss", "0.5", "-i", str(path),
                    "-frames:v", "1", str(target)], check=True)
    return Image.open(target).convert("RGB")


# TST-COM-51 (D16, smaller)
@pytest.mark.parametrize("rotation", [90, -90, 180])
def test_rotated_video_keeps_its_orientation(sample_video, tmp_path, rotation):
    source = str(tmp_path / "rotated.mp4")
    subprocess.run(["ffmpeg", "-v", "error", "-display_rotation", str(rotation), "-i", sample_video,
                    "-c", "copy", source], check=True)
    size = (320, 240) if rotation == 180 else (240, 320)
    info = probe(source)
    assert (info["width"], info["height"]) == size
    out = str(tmp_path / "out.mp4")
    process_video(source, out, BRIGHTNESS)
    before, after = frame(source, tmp_path / "a.png"), frame(out, tmp_path / "b.png")
    assert before.size == after.size == size
    values = list(zip(before.tobytes(), after.tobytes()))
    assert sum(abs(a - b) > 60 for a, b in values) / len(values) < 0.02


def test_truncated_output_is_rejected(sample_video, tmp_path):
    assert check_output(sample_video, 4, 25)["duration"] == pytest.approx(4, abs=0.1)
    with pytest.raises(OutputCheckFailed):
        check_output(sample_video, 4.2, 25)
    broken = tmp_path / "broken.mp4"
    broken.write_bytes(b"nothing")
    with pytest.raises(OutputCheckFailed):
        check_output(str(broken), 4, 25)


def test_failed_check_leaves_nothing(sample_video, tmp_path, monkeypatch):
    def reject(*_):
        raise OutputCheckFailed("truncated")
    monkeypatch.setattr(video_processor, "check_output", reject)
    out = tmp_path / "result" / "out.mp4"
    with pytest.raises(OutputCheckFailed):
        process_video(sample_video, str(out), BRIGHTNESS)
    assert list(out.parent.iterdir()) == []


# The check accepts what the base accepted. It already failed (broken pipe) when the
# sound ends 0.2 s or more before the picture, so that case is not here.
@pytest.mark.parametrize("video_s, audio_s", [(3, 2.95), (2, 3)])
def test_sound_shorter_or_longer_than_the_picture(tmp_path, video_s, audio_s):
    source = str(tmp_path / "uneven.mp4")
    subprocess.run(["ffmpeg", "-v", "error", "-f", "lavfi", "-i", f"testsrc=size=320x240:rate=25:duration={video_s}",
                    "-f", "lavfi", "-i", f"sine=duration={audio_s}", "-pix_fmt", "yuv420p", source], check=True)
    for tools in (BRIGHTNESS, [{"procedure": "speed", "params": {"factor": 2}}],
                  [{"procedure": "trim", "params": {"start": 0.5, "end": 1.5}}]):
        process_video(source, str(tmp_path / "out.mp4"), tools)


@pytest.mark.parametrize("fps", [1, 5, 60])
def test_unusual_frame_rates(tmp_path, fps):
    source = make_video(str(tmp_path / "s.mp4"), seconds=3, fps=fps)
    process_video(source, str(tmp_path / "out.mp4"),
                  [{"procedure": "trim", "params": {"start": 0.3, "end": 2.6}},
                   {"procedure": "speed", "params": {"factor": 1.7}}])


def test_progress_goes_out_even_when_it_does_not_rise(sample_video, tmp_path, monkeypatch):
    monkeypatch.setattr(video_processor, "PROGRESS_INTERVAL_S", 0)
    seen = []
    process_video(sample_video, str(tmp_path / "out.mp4"), BRIGHTNESS, seen.append)
    assert len(seen) == 101
    assert seen == sorted(seen)


# TST-COM-30, limit L18
@pytest.mark.parametrize("factor, accepted", [
    (0.24, False), (0.25, True), (0.26, True), (4.99, True), (5, True), (5.01, False)])
def test_speed_limits(factor, accepted):
    tools = [{"procedure": "speed", "params": {"factor": factor}}]
    if accepted:
        assert resolve_speed(tools) == factor
    else:
        with pytest.raises(InvalidSpeed):
            resolve_speed(tools)


# TST-COM-30, limit L19
@pytest.mark.parametrize("count, accepted", [
    (0, False), (1, True), (2, True), (99, True), (100, True), (101, False)])
def test_frame_limits(count, accepted):
    params = {"mode": "count", "count": count, "format": "png"}
    if accepted:
        assert validate_params(params) == ("count", count, "png")
    else:
        with pytest.raises(InvalidExtraction):
            validate_params(params)
