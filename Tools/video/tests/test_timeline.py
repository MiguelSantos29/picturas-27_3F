"""Picture and sound that do not start together: one timeline for both. The picture is
filled from 0 and goes on to its last image, and the sound stays in its place, with
silence before it. Identifiers of docs/F3-testes.md."""
import math
import subprocess

import numpy as np
import pytest

from .test_merge import clip, ffmpeg, frames, join, sound, stream

import subtitles
import video_processor
from audio import extract_sound, process_audio
from video_processor import probe, process_video

FPS, LENGTH, MARK = 25, 3, 1.4  # the flash and the beep, from the start of the file
BRIGHT = {"procedure": "brightness", "params": {"brightness": 1.0}}
LATE = [(0, 0), (0.04, 0), (0.2, 0), (0.4, 0), (0, 0.04), (0, 0.2), (0, 0.4)]


def source(tmp_path, picture=0, heard=0, name="in.mp4", sound_length=LENGTH, codecs=("libx264", "aac")):
    """A white flash and a beep at MARK; the last image is green."""
    count = LENGTH * FPS
    boxes = (f"drawbox=color=white:t=fill:enable='between(t,{MARK - picture - .001},{MARK - picture + .099})',"
             f"drawbox=color=lime:t=fill:enable='gte(n,{count - 1})'")
    beep = f"sine=f=1000:r=48000,volume=0:enable='not(between(t,{MARK - heard},{MARK - heard + .1}))'"
    path = ffmpeg("-itsoffset", picture, "-f", "lavfi", "-t", LENGTH, "-i", f"color=black:s=160x120:r={FPS},{boxes}",
                  "-itsoffset", heard, "-f", "lavfi", "-t", sound_length, "-i", beep,
                  "-c:v", codecs[0], "-pix_fmt", "yuv420p", "-c:a", codecs[1], "-ac", 2, tmp_path / name)
    if name.endswith(".mp4"):
        assert probe(path)["video_start"] == pytest.approx(picture, abs=0.03)
    return path


def colors(path):
    """The mean color of every image."""
    return frames(path, pixel=True).reshape(-1, 3)


def flash(path):
    shown = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "frame=pts_time", "-of", "csv=p=0", path],
                           capture_output=True, text=True, check=True).stdout.replace(",", "").split()
    white = colors(path).min(axis=1) > 128
    return float(shown[int(np.argmax(white))])


def beep(path):
    """From the start of the file, whatever the start of the sound."""
    samples = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-map", "0:a:0", "-af", "aresample=48000:async=1:first_pts=0",
                              "-ac", "1", "-f", "s16le", "-"], capture_output=True, check=True).stdout
    return int(np.argmax(np.abs(np.frombuffer(samples, np.int16).astype(int)) > 1000)) / 48000


def last_is_green(path):
    red, green, blue = colors(path)[-1].astype(int)
    return green > 150 and red < 80 and blue < 80


def check(path, mark, length, last=True):
    assert abs(flash(path) - beep(path)) <= 0.1
    assert flash(path) == pytest.approx(mark, abs=0.06) and beep(path) == pytest.approx(mark, abs=0.06)
    assert len(frames(path)) == math.ceil(round(length * FPS, 3))
    assert probe(path)["duration"] == pytest.approx(length, abs=0.05)
    if last:
        assert last_is_green(path)


@pytest.mark.parametrize("picture, heard", LATE)
@pytest.mark.parametrize("tools, mark, length", [
    ([], lambda end: MARK, lambda end: end),
    ([{"procedure": "trim", "params": {"start": 1, "end": 2.6}}], lambda end: 0.4, lambda end: 1.6),
    ([{"procedure": "trim", "params": {"start": 0.1, "end": 2}}], lambda end: MARK - 0.1, lambda end: 1.9),
    ([{"procedure": "speed", "params": {"factor": 2}}], lambda end: MARK / 2, lambda end: end / 2),
], ids=["whole", "trim", "early-trim", "2x"])
def test_effects(tmp_path, picture, heard, tools, mark, length):
    """TST-MERGE-27 and TST-AUDIO-27, for one video: with brightness, a trim and 2x."""
    end = picture + LENGTH
    out = str(tmp_path / "out.mp4")
    process_video(source(tmp_path, picture, heard), out, [BRIGHT, *tools])
    check(out, mark(end), length(end), last=not tools)


@pytest.mark.parametrize("picture, heard", [(0.2, 0), (0, 0.4)])
def test_other_containers(tmp_path, picture, heard):
    for name, codecs in (("in.webm", ("libvpx", "libopus")), ("in.mov", ("libx264", "aac"))):
        out = str(tmp_path / "out.mp4")
        process_video(source(tmp_path, picture, heard, name, codecs=codecs), out, [BRIGHT])
        check(out, MARK, picture + LENGTH)


def test_a_file_that_does_not_say_its_lengths(tmp_path, monkeypatch):
    """The images read give the length."""
    path = source(tmp_path, 0.4, 0)
    monkeypatch.setattr(video_processor, "_stream_duration", lambda _stream: None)
    out = str(tmp_path / "out.mp4")
    process_video(path, out, [BRIGHT])
    check(out, MARK, LENGTH + 0.4)
    out, _ = join(tmp_path, path, path)
    assert len(frames(out)) == 2 * (LENGTH + 0.4) * FPS and last_is_green(out)


def test_a_trim_before_the_picture_or_the_sound(tmp_path):
    """The first image fills the time before it, and there is silence before the sound."""
    for picture, heard in ((0.4, 0), (0, 0.4)):
        out = str(tmp_path / "out.mp4")
        process_video(source(tmp_path, picture, heard), out, [{"procedure": "trim", "params": {"start": 0, "end": 0.2}}, BRIGHT])
        assert len(frames(out)) == 5 and len(sound(out)) / 48000 == pytest.approx(0.2, abs=0.03)


@pytest.mark.parametrize("sound_length", [0.5, 3.2, 8])
def test_the_end_of_the_picture_with_other_sound_lengths(tmp_path, sound_length):
    """The encoder used to end first: images were lost, or the pipe broke."""
    out = str(tmp_path / "out.mp4")
    for picture in (0, 0.2):
        process_video(source(tmp_path, picture, sound_length=sound_length), out, [BRIGHT])
        assert len(frames(out)) == round((LENGTH + picture) * FPS) and last_is_green(out)
        assert len(sound(out)) / 48000 == pytest.approx(LENGTH + picture, abs=0.03)


@pytest.mark.parametrize("picture, heard", LATE)
def test_merge(tmp_path, picture, heard):
    """TST-MERGE-27: the sound was right, but the end of the picture was lost."""
    late, plain = source(tmp_path, picture, heard), clip(tmp_path / "b.mp4", "blue", size="160x120", fps=FPS)
    out, _ = join(tmp_path, late, plain)
    assert abs(flash(out) - beep(out)) <= 0.1 and flash(out) == pytest.approx(MARK, abs=0.05)
    first = round((picture + LENGTH) * FPS)
    shown = colors(out)
    assert len(shown) == first + 2 * FPS
    assert shown[first - 1].argmax() == 1 and shown[first].argmax() == 2


@pytest.mark.parametrize("picture, heard", [(0.4, 0), (0, 0.4)])
def test_captions(tmp_path, monkeypatch, picture, heard):
    def recognize(_path, captions, _duration, _progress):
        captions.write_text("1\n00:00:00,000 --> 00:00:00,200\nA\n\n")
        return 1
    monkeypatch.setattr(subtitles, "recognize", recognize)
    monkeypatch.setattr(subtitles, "release_speech_model", lambda: None)
    out = str(tmp_path / "out.mp4")
    process_video(source(tmp_path, picture, heard), out, [{"procedure": "subtitles"}])
    check(out, MARK, picture + LENGTH)


@pytest.mark.parametrize("picture, heard", [(0.4, 0), (0, 0.4)])
def test_preview(tmp_path, picture, heard):
    out = str(tmp_path / "out.mp4")
    process_video(source(tmp_path, picture, heard), out, [BRIGHT], preview=True)
    check(out, MARK, 3, last=not picture)


@pytest.mark.parametrize("picture, heard", [(0.4, 0), (0, 0.4)])
def test_audio_tools(tmp_path, picture, heard):
    """TST-AUDIO-27: the new sound starts with the file, and the extracted one keeps its place."""
    path = source(tmp_path, picture, heard)
    song = ffmpeg("-f", "lavfi", "-i", f"sine=f=1000:r=48000,volume=0:enable='not(between(t,{MARK},{MARK + .1}))'", "-t", 9, tmp_path / "s.mp3")
    out = str(tmp_path / "out.mp4")
    for tools in ([], [BRIGHT]):  # the picture is copied, and encoded
        process_audio(path, out, tools, {"mode": "replace", "uri": song}, allow_copy=True)
        assert abs(flash(out) - beep(out)) <= 0.1 and last_is_green(out)
        assert probe(out)["video_duration"] == pytest.approx(picture + LENGTH, abs=0.05)
    info = process_audio(path, out, [], {"mode": "remove"}, allow_copy=True)
    assert not info["has_audio"] and last_is_green(out)
    m4a = str(tmp_path / "out.m4a")
    info = extract_sound(path, m4a, [], allow_copy=True)
    assert info["duration"] == pytest.approx(picture + LENGTH, abs=0.1) and beep(m4a) == pytest.approx(MARK, abs=0.05)


# --------------------------------------------------------------------- color range

def grey(path, level, full):
    """An exact level of light, in a file with the full range (0-255) or the usual one (16-235)."""
    pixels, spread, value = ("yuvj420p", "pc", level) if full else ("yuv420p", "tv", round(16 + level * 219 / 255))
    ffmpeg("-f", "lavfi", "-i", f"color=black:s=160x120:r=25,format={pixels},geq=lum={value}:cb=128:cr=128,setparams=range={spread}",
           "-t", 1, "-c:v", "libx264", "-qp", 0, "-pix_fmt", pixels, "-color_range", spread, path)
    assert light(path, 0) == value
    return str(path)


def light(path, frame):
    """The level written in the middle of one image, as it is in the file."""
    info = probe(path)
    width, height = info["width"], info["height"]
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-map", "0:v:0", "-f", "rawvideo", "-"], capture_output=True, check=True).stdout
    image = np.frombuffer(raw, np.uint8).reshape(-1, height * 3 // 2, width)[frame, :height]
    return image[height // 2 - 10:height // 2 + 10, width // 2 - 20:width // 2 + 20].mean()


@pytest.mark.parametrize("full_first", [True, False])
@pytest.mark.parametrize("size", ["160x120", "320x120"])
def test_full_range_next_to_the_usual_one(tmp_path, full_first, size):
    """White and grey are the same in both, whichever comes first (review of stage 2)."""
    videos = [grey(tmp_path / f"{level}{full}.mp4", level, full)
              for level in (255, 128) for full in (full_first, not full_first)]
    if size != "160x120":  # the others are fitted
        videos.append(videos.pop(0))
        videos.insert(0, clip(tmp_path / "wide.mp4", "blue", size=size, fps=25, seconds=1))
        levels = [None, 235, 126, 126, 235]
    else:
        levels = [235, 235, 126, 126]
    out, _ = join(tmp_path, *videos)
    assert stream(out, "v", "pix_fmt", "color_range") in (["yuv420p", "tv"], ["yuv420p", "unknown"])  # the usual one, if not said
    for index, level in enumerate(levels):
        if level:
            assert light(out, 12 + 25 * index) == pytest.approx(level, abs=1)
