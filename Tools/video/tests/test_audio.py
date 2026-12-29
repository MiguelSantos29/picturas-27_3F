"""Remove, replace and extract the sound. Identifiers of docs/F3-testes.md; most of the
test videos are smaller versions of the ones described there."""
import hashlib
import subprocess

import numpy as np
import pytest

from .conftest import make_video
from .test_merge import clip, ffmpeg, frames, pitch, sound, stream, volume
from .test_worker import job  # noqa: F401 - fixture

import audio
import subtitles
from audio import NoAudioStream, extract_sound, merge_with_audio, process_audio
from video_processor import InvalidSpeed, InvalidTrim, OutputCheckFailed, UnsupportedEffect, probe

BRIGHT = {"procedure": "brightness", "params": {"brightness": 1.2}}
REMOVE = {"mode": "remove"}
F3 = {"allow_copy": True}


def trim(start, end):
    return {"procedure": "trim", "params": {"start": start, "end": end}}


def speed(factor):
    return {"procedure": "speed", "params": {"factor": factor}}


def tone(path, seconds, pitch=1000, *options):
    return ffmpeg("-f", "lavfi", "-i", f"sine=f={pitch}:r=48000", "-t", seconds, *options, path)


def replace(path):
    return {"mode": "replace", "uri": str(path)}


def run(source, tmp_path, tools, mode, name="out.mp4", **options):
    out = str(tmp_path / name)
    return out, process_audio(str(source), out, tools, mode, **{**F3, **options})


def hashes(path):
    out = subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-map", "0:v:0", "-f", "framemd5", "-"],
                         capture_output=True, text=True, check=True).stdout
    return [line.split(",")[-1].strip() for line in out.splitlines() if not line.startswith("#")]


def kinds(path):
    return stream(path, "v", "codec_name"), stream(path, "a", "codec_name")


# ---------------------------------------------------------------------------- remove

def test_every_sound_track_leaves(tmp_path):
    """TST-AUDIO-04/06 (D10)."""
    source = ffmpeg("-i", clip(tmp_path / "a.mp4"), "-f", "lavfi", "-i", "sine=f=880", "-map", "0:v", "-map", "0:a",
                    "-map", "1:a", "-t", 2, "-c:v", "copy", "-c:a", "aac", tmp_path / "two.mp4")
    assert len(stream(source, "a", "index")) == 2
    before = hashlib.sha256(open(source, "rb").read()).hexdigest()
    out, info = run(source, tmp_path, [], REMOVE)
    assert stream(out, "a", "index") == []
    assert hashes(out) == hashes(source)
    assert (info["width"], info["height"], info["fps"]) == (640, 360, 30)
    assert hashlib.sha256(open(source, "rb").read()).hexdigest() == before, "the original does not change"


def test_ten_bits_are_encoded_to_eight(tmp_path):
    """TST-AUDIO-06 (D15)."""
    source = ffmpeg("-i", clip(tmp_path / "a.mp4"), "-pix_fmt", "yuv420p10le", "-c:v", "libx264", tmp_path / "ten.mp4")
    out, info = run(source, tmp_path, [], REMOVE)
    assert (info["video_codec"], info["pix_fmt"], info["has_audio"]) == ("h264", "yuv420p", False)


def test_a_video_without_sound_is_accepted(tmp_path):
    """TST-AUDIO-07 (D04, D20)."""
    source = clip(tmp_path / "a.mp4", tone=None)
    out, _ = run(source, tmp_path, [], REMOVE)
    assert open(out, "rb").read() == open(source, "rb").read()
    webm = make_video(str(tmp_path / "b.webm"), seconds=2, audio=False, vcodec="libvpx")
    out, info = run(webm, tmp_path, [], REMOVE, "b.mp4")
    assert kinds(out) == (["h264"], [])
    assert info["duration"] == pytest.approx(2, abs=0.1)


@pytest.mark.parametrize("mode", ["remove", "replace"])
def test_effects_come_first(tmp_path, mode):
    """TST-COM-03: the picture has the effects, and a trim and a speed set the length."""
    source = clip(tmp_path / "a.mp4", "gray", seconds=4)
    how = REMOVE if mode == "remove" else replace(tone(tmp_path / "m.mp3", 10))
    seen = []
    out, info = run(source, tmp_path, [BRIGHT, trim(1, 3), speed(2)], how, progress_cb=seen.append)
    assert info["duration"] == pytest.approx(1, abs=0.1)
    assert info["has_audio"] == (mode == "replace")
    assert frames(out, pixel=True)[5].mean() > frames(source, pixel=True)[5].mean() + 15
    assert seen == sorted(seen) and seen[-1] == 100


@pytest.mark.parametrize("mode", ["remove", "replace"])
def test_rotated_video(tmp_path, mode):
    """TST-COM-51, TST-COM-30: copying the picture keeps the rotation of the file (D16)."""
    source = ffmpeg("-display_rotation", 90, "-i", clip(tmp_path / "a.mp4"), "-c", "copy", tmp_path / "r.mp4")
    how = REMOVE if mode == "remove" else replace(tone(tmp_path / "m.mp3", 3))
    out, info = run(source, tmp_path, [], how)
    assert (info["width"], info["height"]) == (360, 640)
    assert np.array_equal(frames(out), frames(source))


# --------------------------------------------------------------------------- replace

@pytest.mark.parametrize("name", ["m.mp3", "m.m4a"])
@pytest.mark.parametrize("silent", [False, True])
def test_only_the_new_sound(tmp_path, name, silent):
    """TST-AUDIO-05/12: same picture, and only the new tone."""
    source = clip(tmp_path / "a.mp4", seconds=4.2, tone=None if silent else 440)
    out, info = run(source, tmp_path, [], replace(tone(tmp_path / name, 5)))
    assert hashes(out) == hashes(source)
    assert info["duration"] == pytest.approx(4.2, abs=0.1)
    assert stream(out, "a", "codec_name", "sample_rate") == ["aac", "48000"]
    samples = sound(out)
    spectrum = np.abs(np.fft.rfft(samples[24000:168000]))
    at = np.fft.rfftfreq(144000, 1 / 48000)
    assert at[np.argmax(spectrum)] == pytest.approx(1000, abs=2)
    assert spectrum[(at > 400) & (at < 480)].max() < spectrum.max() / 1000


def test_shorter_and_longer_sound(tmp_path):
    """TST-AUDIO-13/14."""
    source = clip(tmp_path / "a.mp4", seconds=4)
    out, info = run(source, tmp_path, [], replace(tone(tmp_path / "s.mp3", 2)))
    samples = sound(out)
    assert info["duration"] == pytest.approx(4, abs=0.1)
    assert len(samples) / 48000 == pytest.approx(4, abs=0.1)
    assert volume(samples, 0.1, 1.9) > 1000 and volume(samples, 2.1, 3.9) < 2
    out, info = run(source, tmp_path, [], replace(tone(tmp_path / "l.mp3", 30)), "b.mp4")
    assert info["duration"] == pytest.approx(4, abs=0.1)
    assert len(sound(out)) / 48000 == pytest.approx(4, abs=0.1)


def test_a_song_with_a_cover_and_a_low_rate(tmp_path):
    source = clip(tmp_path / "a.mp4")
    cover = ffmpeg("-f", "lavfi", "-i", "color=red:s=64x64", "-frames:v", 1, tmp_path / "c.png")
    song = ffmpeg("-i", tone(tmp_path / "m.mp3", 2, 1000, "-ar", 22050), "-i", cover, "-map", 0, "-map", 1, "-c", "copy",
                  "-disposition:v", "attached_pic", tmp_path / "cover.mp3")
    out, _ = run(source, tmp_path, [], replace(song))
    assert (len(stream(out, "v", "index")), len(stream(out, "a", "index"))) == (1, 1)
    assert hashes(out) == hashes(source)


@pytest.mark.parametrize("name", ["m.mp3", "m.m4a"])
@pytest.mark.parametrize("late", [0, 0.4])
def test_the_sound_starts_with_the_picture(tmp_path, name, late):
    """TST-AUDIO-27, smaller: the flash and the beep are both at 1 s. When the picture starts
    after its old sound, it keeps its place, and the new sound starts with the file."""
    on = "between(t,1,1.1)"
    source = ffmpeg("-f", "lavfi", "-i", f"color=black:s=320x240:r=25,drawbox=color=white:t=fill:enable='{on}'", "-f", "lavfi",
                    "-i", "sine=r=48000", "-t", 2, "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", tmp_path / "v.mp4")
    if late:
        source = ffmpeg("-itsoffset", late, "-i", source, "-i", source, "-map", "0:v", "-map", "1:a", "-c", "copy", tmp_path / "late.mp4")
        assert probe(source)["video_start"] == pytest.approx(late, abs=0.05)
    beep = ffmpeg("-f", "lavfi", "-i", f"sine=f=1000:r=48000,volume=0:enable='not({on})'", "-t", 2, tmp_path / name)
    out, _ = run(source, tmp_path, [], replace(beep))
    shown = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "frame=pts_time", "-of", "csv=p=0", out],
                           capture_output=True, text=True, check=True).stdout.replace(",", "").split()
    flash = float(shown[int(np.argmax(frames(out, pixel=True).mean(axis=(1, 2, 3)) > 128))])
    heard = int(np.argmax(np.abs(sound(out)) > 500)) / 48000
    assert abs(flash - late - heard) <= 0.1


def test_intermediate_for_the_merge(tmp_path):
    source = clip(tmp_path / "a.mp4")
    out, _ = run(source, tmp_path, [BRIGHT], replace(tone(tmp_path / "m.mp3", 1)), intermediate=True)
    assert stream(out, "a", "codec_name") == ["pcm_s16le"]


def test_preview(tmp_path):
    """TST-COM-20: the first seconds of the video, with its audio."""
    source = clip(tmp_path / "a.mp4", seconds=5)
    out, info = run(source, tmp_path, [], replace(tone(tmp_path / "m.mp3", 10)), preview=True, allow_copy=False)
    assert info["duration"] == pytest.approx(3, abs=0.1)
    assert pitch(sound(out), 0.5, 2.5) == pytest.approx(1000, abs=2)


def test_the_result_is_checked(tmp_path, monkeypatch):
    """TST-AUDIO-05: a truncated result is thrown away."""
    source, song = clip(tmp_path / "a.mp4", seconds=3), tone(tmp_path / "m.mp3", 3)
    real = audio._ffmpeg
    monkeypatch.setattr(audio, "_ffmpeg", lambda *args: real(*args[:-1], "-t", "2", args[-1]))
    with pytest.raises(OutputCheckFailed):
        run(source, tmp_path, [], replace(song))
    with pytest.raises(OutputCheckFailed):
        run(source, tmp_path, [], {"mode": "extract"}, "o.m4a")
    assert {p.name for p in tmp_path.iterdir()} == {"a.mp4", "m.mp3"}


# ----------------------------------------------------------------------- final video

def test_one_song_for_all_the_videos(tmp_path):
    """TST-AUDIO-15, smaller: the tone goes on at each cut."""
    videos = [{"imgId": f"v{i}", "uri": clip(tmp_path / f"{i}.mp4", seconds=2)} for i in range(3)]
    out = str(tmp_path / "final.mp4")
    seen = []
    info = merge_with_audio(videos, out, replace(tone(tmp_path / "m.mp3", 6)), progress_cb=seen.append)
    assert info["duration"] == pytest.approx(6, abs=0.2)
    assert seen == sorted(seen) and seen[-1] == 100
    assert stream(out, "a", "channels", "sample_rate") == ["48000", "2"], "TST-MERGE-29"
    samples = sound(out)
    for cut in (2, 4):
        parts = [volume(samples, cut + i / 100, cut + (i + 1) / 100) for i in range(-20, 20)]
        assert min(parts) > 0.9 * max(parts)
        assert pitch(samples, cut - 0.5, cut + 0.5) == pytest.approx(1000, abs=2)


def test_final_video_without_sound(tmp_path):
    videos = [{"imgId": "a", "uri": clip(tmp_path / "a.mp4")}, {"imgId": "b", "uri": clip(tmp_path / "b.mp4", tone=None)}]
    out = str(tmp_path / "final.mp4")
    assert merge_with_audio(videos, out, REMOVE)["has_audio"] is False
    assert merge_with_audio(videos[1:] * 2, out, REMOVE)["has_audio"] is False


# --------------------------------------------------------------------------- extract

def test_extract_copies_aac(tmp_path):
    """TST-AUDIO-17."""
    source = clip(tmp_path / "a.mp4", seconds=4)
    out, info = run(source, tmp_path, [BRIGHT], {"mode": "extract"}, "a.m4a")
    assert (info["output_type"], info["duration"]) == ("audio", pytest.approx(4, abs=0.1))
    assert kinds(out) == ([], ["aac"])

    def packets(path):
        return subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-map", "0:a:0", "-c", "copy", "-f", "md5", "-"],
                              capture_output=True, text=True, check=True).stdout
    assert packets(out) == packets(source)


def test_extract_from_other_codecs_and_the_first_track(tmp_path):
    webm = ffmpeg("-i", clip(tmp_path / "a.mp4"), "-f", "lavfi", "-i", "sine=f=880", "-map", "0", "-map", "1", "-t", 2,
                  "-c:v", "libvpx", "-c:a", "libopus", tmp_path / "two.webm")
    out, info = run(webm, tmp_path, [], {"mode": "extract"}, "a.m4a")
    assert (info["audio_codec"], info["duration"]) == ("aac", pytest.approx(2, abs=0.1))
    assert pitch(sound(out), 0.2, 1.8) == pytest.approx(440, abs=2)


@pytest.mark.parametrize("tools, expected", [
    ([trim(1, 5)], 4), ([speed(2)], 3), ([speed(0.25)], 24), ([trim(1, 5), speed(2)], 2),
    ([speed(2), trim(1, 5)], 2),                               # one pass: the trim comes first
    ([speed(2), {"procedure": "subtitles"}, trim(1, 3)], 2),   # the captions start another one
    ([trim(1, 5), trim(1, 3)], 2), ([speed(5), speed(2)], 0.6),
])
def test_extract_with_trim_and_speed(tmp_path, tools, expected):
    """TST-AUDIO-18."""
    source = clip(tmp_path / "a.mp4", size="160x120", seconds=6)
    out, info = run(source, tmp_path, tools, {"mode": "extract"}, "a.m4a")
    assert info["duration"] == pytest.approx(expected, abs=0.1)
    assert pitch(sound(out), 0.1, expected - 0.1) == pytest.approx(440, abs=8)


@pytest.mark.parametrize("seconds", [1, 5])
def test_extracted_sound_lasts_as_long_as_the_picture(tmp_path, seconds):
    source = ffmpeg("-i", clip(tmp_path / "a.mp4", seconds=3, tone=None), "-f", "lavfi", "-i", f"sine=f=440:r=48000:d={seconds}",
                    "-map", 0, "-map", 1, "-c:v", "copy", "-c:a", "aac", tmp_path / "b.mp4")
    out, info = run(source, tmp_path, [], {"mode": "extract"}, "b.m4a")
    assert info["duration"] == pytest.approx(3, abs=0.1)
    if seconds == 1:
        assert volume(sound(out), 1.2, 2.9) < 2


def test_extract_errors(tmp_path):
    """TST-AUDIO-19."""
    with pytest.raises(NoAudioStream):
        run(clip(tmp_path / "s.mp4", tone=None), tmp_path, [], {"mode": "extract"}, "s.m4a")
    source = clip(tmp_path / "a.mp4")
    for tools, error in (([trim(5, 6)], InvalidTrim), ([speed(9)], InvalidSpeed), ([{"procedure": "obj_ai"}], UnsupportedEffect)):
        with pytest.raises(error):
            run(source, tmp_path, tools, {"mode": "extract"}, "s.m4a")
    assert not (tmp_path / "s.m4a").exists()


# ---------------------------------------------------------------------------- worker

def test_worker_answers(job):
    """TST-AUDIO-19/20, TST-COM-16."""
    output = {"format": "m4a", "allowCopy": True, "uri": str(job.output.with_suffix(".m4a"))}
    reply = job.deliver([], audio={"mode": "extract"}, output=output).reply
    assert reply["output"] == {"type": "audio", "imageURI": output["uri"]}
    reply = job.deliver([], jobId="job2", audio=REMOVE, output={"format": "mp4", "allowCopy": True, "uri": str(job.output)}).reply
    assert reply["output"]["type"] == "video"
    assert stream(str(job.output), "a", "index") == []
    error = job.deliver([], jobId="job3", input=str(job.output), audio={"mode": "extract"}, output=output).reply["error"]
    assert (error["code"], error["imgId"]) == (2007, "v1")


def test_worker_merges_with_audio(job, tmp_path):
    song = tone(tmp_path / "m.mp3", 10)
    inputs = [{"imgId": i, "uri": str(job.source)} for i in ("v1", "v2")]
    reply = job.deliver(mode="merge", input=None, inputs=inputs, audio=replace(song)).reply
    assert reply["status"] == "success"
    assert pitch(sound(str(job.output)), 3.5, 4.5) == pytest.approx(1000, abs=2)
    job.source.write_bytes(b"no longer a video")
    error = job.deliver(mode="merge", jobId="job2", input=None, inputs=inputs, audio=replace(song)).reply["error"]
    assert (error["code"], error["imgId"]) == (2004, "v1")


def test_cancelled_while_the_sound_changes(job, monkeypatch, tmp_path):
    """TST-COM-26: nothing is left behind."""
    real = audio._ffmpeg

    def slow(*args):
        (job.folder / "cancel").touch()
        real("-re", *args)
    monkeypatch.setattr(audio, "_ffmpeg", slow)
    reply = job.deliver([], audio=replace(tone(tmp_path / "m.mp3", 10)), output={"format": "mp4", "allowCopy": True, "uri": str(job.output)}).reply
    assert reply["status"] == "cancelled"
    assert list(job.output.parent.iterdir()) == []


def test_captions_use_the_original_sound(tmp_path, monkeypatch):
    """TST-COM-03: they are written before the sound leaves."""
    heard = []

    def caption(source, target, info, *_):
        heard.append(info["has_audio"])
        ffmpeg("-i", source, "-c", "copy", target)
        return True
    monkeypatch.setattr(subtitles, "caption_video", caption)
    _, info = run(clip(tmp_path / "a.mp4"), tmp_path, [{"procedure": "subtitles"}], REMOVE)
    assert (heard, info["has_audio"]) == ([True], False)
