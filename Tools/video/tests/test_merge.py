"""Merge of videos and the files it reads. Identifiers of docs/F3-testes.md; most of the
test videos are smaller versions of the ones described there."""
import re
import subprocess
import time
from pathlib import Path

import numpy as np
import pytest

from .conftest import make_video
from .test_worker import job  # noqa: F401 - fixture

import merge
import subtitles
import video_processor
from merge import check_merge, merge_videos
from video_processor import InvalidVideo, OutputCheckFailed, ProcessingError, probe, process_video

X264 = ["-c:v", "libx264", "-pix_fmt", "yuv420p"]


def ffmpeg(*args):
    subprocess.run(["ffmpeg", "-y", "-v", "error", *map(str, args)], check=True)
    return str(args[-1])


def clip(path, color="testsrc2", size="640x360", fps=30, seconds=2, tone=440, channels=2, rate=48000):
    source = "testsrc2" if color == "testsrc2" else f"color={color}"
    args = ["-f", "lavfi", "-i", f"{source}{':' if '=' in source else '='}s={size}:r={fps}"]
    if tone:
        args += ["-f", "lavfi", "-i", f"sine=f={tone}:r={rate}"]
    return ffmpeg(*args, "-t", seconds, *X264, "-c:a", "aac", "-ac", channels, path)


def join(tmp_path, *paths, **options):
    out = str(tmp_path / "final.mp4")
    info = merge_videos([{"imgId": f"v{i}", "uri": str(p)} for i, p in enumerate(paths)], out, **options)
    return out, info


def frames(path, pixel=False):
    """Every frame, in RGB; with `pixel`, only its mean color."""
    info = probe(path)
    scale = ["-vf", "scale=1:1:flags=area"] if pixel else []
    w, h = (1, 1) if pixel else (info["width"], info["height"])
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, *scale, "-f", "rawvideo", "-pix_fmt", "rgb24", "-"],
                         capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.uint8).reshape(-1, h, w, 3)


def sound(path):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-map", "0:a:0", "-ac", "1", "-ar", "48000",
                          "-f", "s16le", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.int16).astype(float)


def volume(samples, start, end):
    return float(np.sqrt(np.mean(samples[int(start * 48000):int(end * 48000)] ** 2)))


def pitch(samples, start, end):
    part = samples[int(start * 48000):int(end * 48000)]
    return float(np.fft.rfftfreq(len(part), 1 / 48000)[np.argmax(np.abs(np.fft.rfft(part)))])


def stream(path, kind, *fields):
    out = subprocess.run(["ffprobe", "-v", "error", "-select_streams", kind, "-show_entries",
                          f"stream={','.join(fields)}", "-of", "default=nw=1:nk=1", path], capture_output=True, text=True)
    return out.stdout.split()


def test_first_video_rules(tmp_path):
    """TST-MERGE-07/08/09: size and fps of the first video, black bars, centered."""
    first = clip(tmp_path / "a.mp4", size="640x360", fps=30)
    portrait = clip(tmp_path / "b.mp4", "white", size="180x320", fps=25, tone=None)
    out, info = join(tmp_path, first, portrait)
    assert (info["width"], info["height"], info["fps_str"]) == (640, 360, "30/1")
    assert stream(out, "v", "r_frame_rate", "avg_frame_rate") == ["30/1", "30/1"]
    picture = frames(out)[-5]
    bright = np.where(picture[180, :, 0] > 128)[0]
    left, right = bright[0], 639 - bright[-1]
    assert abs(left - right) <= 2 and abs(len(bright) - 202) <= 4
    assert picture[:, : left - 4].max() < 20 and picture[:, 640 - right + 4:].max() < 20
    assert picture[5, 320].min() > 235 and picture[354, 320].min() > 235, "no bars above or below"


def test_rotated_first_video(tmp_path):
    """TST-MERGE-08: a phone video in portrait gives a portrait result."""
    flat = clip(tmp_path / "flat.mp4", size="640x360")
    rotated = ffmpeg("-display_rotation", 90, "-i", flat, "-c", "copy", tmp_path / "rotated.mp4")
    out, info = join(tmp_path, rotated, flat)
    assert (info["width"], info["height"]) == (360, 640)
    assert stream(out, "v", "width", "height") == ["360", "640"]
    # the first video fills the picture; the second one has bars
    assert frames(out)[10][:20].max() > 100
    assert frames(out)[-10][:20].max() < 20


def test_variable_fps(tmp_path):
    """TST-MERGE-07 with D21: constant fps, the average of the first video."""
    first = ffmpeg("-f", "lavfi", "-i", "testsrc2=s=640x360:r=30", "-t", 10, "-vf",
                   "select='lt(t,5)+not(mod(n,2))'", "-fps_mode", "vfr", *X264, tmp_path / "vfr.mp4")
    out, _ = join(tmp_path, first, clip(tmp_path / "b.mp4"))
    real, average = (eval(v) for v in stream(out, "v", "r_frame_rate", "avg_frame_rate"))
    assert abs(average - 22.7) <= 0.1 and abs(real - average) < 0.01
    times = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v", "-show_entries", "packet=pts_time",
                            "-of", "csv=p=0", out], capture_output=True, text=True).stdout.replace(",", "").split()
    steps = np.diff(sorted(map(float, times)))
    assert steps.max() - steps.min() < 0.002


def test_silence(tmp_path):
    """TST-MERGE-10: silence only where there was no sound; no stream when nobody has it."""
    with_sound, mute = clip(tmp_path / "a.mp4"), clip(tmp_path / "b.mp4", tone=None)
    out, info = join(tmp_path, with_sound, mute, with_sound)
    heard = sound(out)
    assert info["has_audio"]
    assert volume(heard, 0.2, 1.8) > 500 and volume(heard, 4.2, 5.8) > 500
    assert volume(heard, 2.1, 3.9) < 5
    out, info = join(tmp_path, mute, mute)
    assert not info["has_audio"] and stream(out, "a", "codec_name") == []


def test_order_and_straight_cuts(tmp_path):
    """TST-MERGE-11/12: the order of the list, without a single mixed frame."""
    red, green, blue = (clip(tmp_path / f"{c}.mp4", c, seconds=s, tone=None) for c, s in
                        (("red", 1), ("lime", 2), ("blue", 0.5)))
    out, _ = join(tmp_path, red, green, blue)
    colors = frames(out, pixel=True)[:, 0, 0]
    names = "".join("rgb"[int(np.argmax(c))] for c in colors)
    assert re.fullmatch("r{30}g{60}b{15}", names)
    assert all(sorted(c)[1] < 30 for c in colors.astype(int)), "a mixed color"


def test_sound_formats(tmp_path):
    """TST-MERGE-29: stereo at 48 kHz, and only the first sound of each video."""
    mono = clip(tmp_path / "mono.mp4", channels=1, rate=44100)
    normal = clip(tmp_path / "normal.mp4")
    out, _ = join(tmp_path, mono, normal)
    assert stream(out, "a", "sample_rate", "channels") == ["48000", "2"]
    assert abs(volume(sound(out), 0.2, 1.8) / volume(sound(mono), 0.2, 1.8) - 1) < 0.1, "same volume as before"
    two = ffmpeg("-i", normal, "-f", "lavfi", "-i", "sine=f=880", "-map", "0:v", "-map", "0:a", "-map", "1:a", "-t", 2,
                 "-c:v", "copy", "-c:a", "aac", tmp_path / "two.mp4")
    out, _ = join(tmp_path, two, normal)
    assert stream(out, "a", "codec_name") == ["aac"]
    assert abs(pitch(sound(out), 0.2, 1.8) - 440) < 5


def flash(path, fps, codec=X264, audio="aac", seconds=2):
    """A flash and a beep at the same time, halfway (D09)."""
    at = seconds / 2
    return ffmpeg("-f", "lavfi", "-i", f"color=black:s=320x180:r={fps},drawbox=color=white:t=fill:enable='between(t,{at},{at + .1})'",
                  "-f", "lavfi", "-i", f"sine=f=1000:r=48000,volume=0:enable='not(between(t,{at},{at + .1}))'",
                  "-t", seconds, *codec, "-c:a", audio, "-ac", 2, path)


def test_sound_stays_with_the_picture(tmp_path):
    """TST-MERGE-27: at most 100 ms apart, whatever the fps and the number of videos."""
    clips = [flash(tmp_path / "25.mp4", 25), flash(tmp_path / "30.mp4", 30),
             flash(tmp_path / "ntsc.mp4", "30000/1001", seconds=2),
             flash(tmp_path / "vp9.webm", 25, ["-c:v", "libvpx-vp9", "-pix_fmt", "yuv420p"], "libopus")]
    out, info = join(tmp_path, *(clips * 3))
    bright = frames(out, pixel=True)[:, 0, 0, 0] > 128
    seen = np.where(np.diff(bright.astype(int)) == 1)[0] + 1
    loud = np.abs(sound(out)) > 1000
    beeps = [i / 48000 for i in np.where(loud)[0]]
    starts = [b for k, b in enumerate(beeps) if k == 0 or b - beeps[k - 1] > 0.5]
    assert len(seen) == len(starts) == 12
    for picture, beep in zip(seen / info["fps"], starts):
        assert abs(picture - beep) < 0.1


def test_sound_longer_or_shorter_than_the_picture(tmp_path):
    """Each video adds the duration of its picture, so the next one starts in its place."""
    short = ffmpeg("-f", "lavfi", "-i", "testsrc2=s=320x180:r=30:d=2", "-f", "lavfi", "-i", "sine=f=440:r=48000:d=1",
                   *X264, "-c:a", "aac", tmp_path / "short.mp4")
    long = ffmpeg("-f", "lavfi", "-i", "testsrc2=s=320x180:r=30:d=2", "-f", "lavfi", "-i", "sine=f=440:r=48000:d=3",
                  *X264, "-c:a", "aac", tmp_path / "long.mp4")
    tone = clip(tmp_path / "tone.mp4", size="320x180", tone=880)
    out, info = join(tmp_path, short, long, tone)
    assert abs(info["video_duration"] - 6) < 0.05
    heard = sound(out)
    assert volume(heard, 1.2, 1.9) < 5
    assert abs(pitch(heard, 2.1, 3.9) - 440) < 5 and abs(pitch(heard, 4.1, 5.9) - 880) < 5


def test_many_short_videos(tmp_path):
    """TST-MERGE-25, small: the cuts do not add up their rounding."""
    clips = [clip(tmp_path / f"{i}.mp4", size="320x180", fps=30 if i % 2 else 25, seconds=0.5) for i in range(2)]
    _, info = join(tmp_path, *(clips * 15))
    total = 15 * sum(probe(c)["video_duration"] for c in clips)
    assert abs(info["video_duration"] - total) <= 1 / info["fps"]


@pytest.mark.parametrize("seconds, accepted", [(20, False), (29.8, False), (29.9, True), (30, True), (30.2, False)])
def test_final_check(monkeypatch, seconds, accepted):
    """TST-MERGE-22: 30 s expected, from 2 videos at 30 fps."""
    monkeypatch.setattr(video_processor, "probe", lambda *_, **__: {"duration": seconds})
    if accepted:
        check_merge("final.mp4", 30, 30, 2)
    else:
        with pytest.raises(OutputCheckFailed):
            check_merge("final.mp4", 30, 30, 2)


def test_truncated_result_is_discarded(tmp_path, monkeypatch):
    a = clip(tmp_path / "a.mp4")
    monkeypatch.setattr(merge, "check_merge", lambda *_: (_ for _ in ()).throw(OutputCheckFailed("short")))
    with pytest.raises(OutputCheckFailed):
        join(tmp_path, a, a)
    assert sorted(p.name for p in tmp_path.iterdir()) == ["a.mp4"]


def test_the_video_to_blame(tmp_path):
    """TST-MERGE-19: an unreadable video is named, and nothing is left behind."""
    good = clip(tmp_path / "a.mp4")
    (tmp_path / "bad.mp4").write_bytes(b"not a video")
    with pytest.raises(InvalidVideo) as error:
        join(tmp_path, good, tmp_path / "bad.mp4")
    assert error.value.img_id == "v1"

    # It opens, but half of it is missing
    fast = ffmpeg("-i", good, "-c", "copy", "-movflags", "+faststart", tmp_path / "fast.mp4")
    data = Path(fast).read_bytes()
    Path(fast).write_bytes(data[: len(data) // 2])
    with pytest.raises((ProcessingError, OutputCheckFailed)) as error:
        join(tmp_path, good, fast, good)
    assert error.value.img_id == "v1"
    assert not (tmp_path / "final.mp4").exists() and not list(tmp_path.glob("merge-*"))


def test_encoder_failure_blames_nobody(tmp_path, monkeypatch):
    a = clip(tmp_path / "a.mp4")
    monkeypatch.setattr(merge, "FINAL", {"crf": "nonsense", "audio": ["-c:a", "aac"]})
    with pytest.raises(ProcessingError) as error:
        join(tmp_path, a, a)
    assert not hasattr(error.value, "img_id")


# ------------------------------------------------------------------- what the merge reads

def test_intermediate_is_almost_lossless(tmp_path):
    """DA-04: the effects before a merge do not compress with loss."""
    source = clip(tmp_path / "a.mp4")
    tools = [{"procedure": "brightness", "params": {"brightness": 1.0}}]
    kept, normal = str(tmp_path / "kept.mp4"), str(tmp_path / "normal.mp4")
    process_video(source, kept, tools, intermediate=True, allow_copy=True)
    process_video(source, normal, tools)
    assert stream(kept, "a", "codec_name") == ["pcm_s16le"] and stream(normal, "a", "codec_name") == ["aac"]
    original = frames(source).astype(int)
    error = lambda path: np.mean((frames(path).astype(int) - original) ** 2)  # noqa: E731
    assert error(kept) < error(normal) / 2
    _, info = join(tmp_path, kept, source)
    assert abs(info["video_duration"] - 4) < 0.05


def test_copy_of_a_separate_video(tmp_path):
    """A separate video that nothing changes: equal, repackaged or encoded."""
    out = str(tmp_path / "out.mp4")
    mp4 = clip(tmp_path / "a.mp4")
    process_video(mp4, out, [], allow_copy=True)
    assert Path(out).read_bytes() == Path(mp4).read_bytes()

    packets = lambda p: subprocess.run(["ffmpeg", "-v", "error", "-i", p, "-map", "0:v", "-c", "copy", "-f", "h264", "-"],  # noqa: E731
                                       capture_output=True, check=True).stdout
    mov = ffmpeg("-i", mp4, "-c:v", "copy", "-c:a", "pcm_s16le", tmp_path / "a.mov")
    process_video(mov, out, [], allow_copy=True)
    assert packets(out) == packets(mov), "the picture is copied"
    assert stream(out, "a", "codec_name") == ["aac"]
    assert probe(out)["major_brand"].strip() != "qt"

    ten_bits = ffmpeg("-i", mp4, "-c:v", "libx264", "-pix_fmt", "yuv420p10le", "-c:a", "copy", tmp_path / "ten.mp4")
    process_video(ten_bits, out, [], allow_copy=True)
    assert probe(out)["pix_fmt"] == "yuv420p"
    process_video(mp4, out, [])
    assert Path(out).read_bytes() != Path(mp4).read_bytes(), "without phase 3 tools it is always encoded"


@pytest.mark.parametrize("spoken", [True, False])
def test_captions_next_to_phase_3_tools(tmp_path, monkeypatch, spoken):
    """The steps before the last are almost lossless; the result is compressed once."""
    calls = []

    def captions(source, target, _info, progress, encoding, timeout):
        calls.append((encoding["crf"], timeout))
        ffmpeg("-i", source, "-c", "copy", target)
        return spoken

    monkeypatch.setattr(subtitles, "caption_video", captions)
    source = clip(tmp_path / "a.mp4")
    subtitled = [{"procedure": "brightness", "params": {"brightness": 1.1}}, {"procedure": "subtitles", "params": {}}]
    out = str(tmp_path / "out.mp4")
    process_video(source, out, subtitled, intermediate=True, allow_copy=True)
    process_video(source, out, subtitled, allow_copy=True)
    if not spoken:
        assert stream(out, "a", "codec_name") == ["aac"], "the last step is still compressed"
    process_video(source, out, subtitled)
    assert calls == [("12", 10800), ("23", 10800), ("23", 1800)]


# --------------------------------------------------------------------------- the worker

def merge_task(job, *names, **changes):  # noqa: F811
    inputs = []
    for name in names:
        path = job.folder / "src" / name / "clip.mp4"
        path.parent.mkdir(parents=True, exist_ok=True)
        if not path.exists():
            make_video(str(path), seconds=1)
        inputs.append({"imgId": name, "uri": str(path)})
    output = job.folder / "out" / "final" / "Test-final.mp4"
    return dict(mode="merge", imgId=None, input=None, inputs=inputs, output={"format": "mp4", "uri": str(output)},
                progress={"user": "u1", "projectId": "p1", "imgId": None}, **changes)


def test_worker_merges(job):  # noqa: F811
    result = job.deliver([], **merge_task(job, "v1", "v2"))
    assert result.reply["status"] == "success"
    assert result.reply["output"]["imageURI"].endswith("Test-final.mp4")
    assert [m["stage"] for m in result.activity] == ["merge"]
    assert {(m["stage"], m["imgId"], m["runId"]) for m in result.progress} == {("merge", None, "run1")}
    percentages = [m["percent"] for m in result.progress]
    assert percentages == sorted(percentages) and percentages[-1] == 100


def test_worker_names_the_video_to_blame(job):  # noqa: F811
    task = merge_task(job, "v1", "v2")
    Path(task["inputs"][1]["uri"]).write_bytes(b"not a video")
    error = job.deliver([], **task).reply["error"]
    assert (error["code"], error["imgId"]) == (2004, "v2")


def test_cancel_during_the_merge(job, monkeypatch):  # noqa: F811
    """TST-COM-12: the merge stops, answers cancelled and leaves nothing behind."""
    write = merge._write_frames

    def cancel_first(*args):
        (job.folder / "cancel").touch()
        time.sleep(1.5)
        return write(*args)

    monkeypatch.setattr(merge, "_write_frames", cancel_first)
    assert job.deliver([], **merge_task(job, "v1", "v2")).reply["status"] == "cancelled"
    assert list((job.folder / "out" / "final").iterdir()) == []
