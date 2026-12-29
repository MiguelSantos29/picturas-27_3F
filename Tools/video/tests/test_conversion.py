"""Conversion to MP4, MOV and WebM (UC-F3-03). Identifiers of docs/F3-testes.md; most of the
test videos are smaller versions of the ones described there."""
import json
import subprocess
from pathlib import Path

import pytest

from .conftest import make_video
from .test_audio import BRIGHT, replace, speed, tone, trim
from .test_merge import clip, ffmpeg, frames, pitch, sound, stream
from .test_timeline import FPS, LENGTH, MARK, beep, colors, flash, last_is_green, source
from .test_worker import job  # noqa: F401 - fixture

import conversion
import subtitles
import video_processor
from audio import merge_with_audio, process_audio
from formats import FORMATS, container_of, encoding_of
from merge import merge_videos
from video_processor import FINAL, OutputCheckFailed, ProcessingError, probe, process_video

VP9 = ["-c:v", "libvpx-vp9", "-cpu-used", "8", "-pix_fmt", "yuv420p"]
CAPTIONS = {"procedure": "subtitles", "params": {}}
REMOVE = {"mode": "remove"}


def convert(path, tmp_path, form, quality="high", tools=(), audio=None, name="out", **options):
    """As the worker does. Returns the file and what `process_video` says."""
    out = str(tmp_path / f"{name}.{form}")
    options = {"allow_copy": quality == "high", "target": encoding_of(form, quality), **options}
    work = process_audio if audio else process_video
    args = [str(path), out, list(tools), *([audio] if audio else [])]
    return out, work(*args, **options)


def packets(path, kind="v"):
    """Hash of the data of a stream, as it is in the file."""
    return subprocess.run(["ffmpeg", "-v", "error", "-i", str(path), "-map", f"0:{kind}:0", "-c", "copy", "-f", "streamhash",
                           "-hash", "md5", "-"], capture_output=True, text=True, check=True).stdout.split("=")[-1]


def decodes(path):
    result = subprocess.run(["ffmpeg", "-v", "error", "-xerror", "-i", str(path), "-f", "null", "-"], capture_output=True, text=True)
    return result.returncode == 0 and result.stderr == ""


def codecs(path):
    info = probe(str(path))
    return container_of(info), info["video_codec"], info["audio_codec"]


@pytest.fixture(scope="module")
def clips(tmp_path_factory):
    """One video in each format, with and without sound: 2 s at 25 fps."""
    folder = tmp_path_factory.mktemp("clips")
    mp4 = clip(folder / "in.mp4", fps=25)
    made = {"mp4": mp4, "mov": ffmpeg("-i", mp4, "-c", "copy", folder / "in.mov"),
            "webm": ffmpeg("-i", mp4, *VP9, "-c:a", "libopus", folder / "in.webm")}
    silent = {name: ffmpeg("-i", path, "-c", "copy", "-an", folder / f"silent.{name}") for name, path in made.items()}
    return {**made, **{f"silent {name}": path for name, path in silent.items()}}


# ------------------------------------------------------------- formats and qualities

CODECS = {"mp4": ("h264", "aac"), "mov": ("h264", "aac"), "webm": ("vp9", "opus")}


@pytest.mark.parametrize("form", FORMATS)
@pytest.mark.parametrize("name", ["mp4", "mov", "webm"])
@pytest.mark.parametrize("silent", ["", "silent "])
def test_every_conversion(clips, tmp_path, name, form, silent):
    """TST-CONVERT-07/08/09/17/25."""
    original = clips[silent + name]
    out, info = convert(original, tmp_path, form)
    before, after = probe(original), probe(out)
    assert codecs(out) == (form, CODECS[form][0], None if silent else CODECS[form][1])
    assert decodes(out)
    assert after["duration"] == pytest.approx(2, abs=0.1)
    assert [after[k] for k in ("width", "height", "fps")] == [before[k] for k in ("width", "height", "fps")]
    assert len(frames(out)) == 50

    same_codecs = CODECS[name] == CODECS[form]
    assert info["mode"] == ("unchanged" if name == form else "copy" if same_codecs else "reencode")
    if name == form:
        assert Path(out).read_bytes() == Path(original).read_bytes()
    elif same_codecs:
        assert packets(out) == packets(original)
        assert silent or packets(out, "a") == packets(original, "a")
    if not silent:
        assert pitch(sound(out), 0.5, 1.5) == pytest.approx(440, abs=2)
    assert [f.name for f in tmp_path.iterdir()] == [Path(out).name], "nothing else is left"


@pytest.mark.parametrize("form", FORMATS)
@pytest.mark.parametrize("tools", [[], [BRIGHT]])
def test_lower_qualities_are_smaller(tmp_path, form, tools):
    """TST-CONVERT-03/09: the medium and the low ones always compress."""
    original = clip(tmp_path / "a.mp4")
    results = [convert(original, tmp_path, form, quality, tools, name=quality) for quality in ("high", "medium", "low")]
    sizes = [Path(out).stat().st_size for out, _ in results]
    assert (sizes[1] > sizes[2]) and (sizes[0] > sizes[1] or not tools and form != "webm")
    assert [info["mode"] for _, info in results[1:]] == ["reencode"] * 2
    assert all(decodes(out) and codecs(out)[0] == form for out, _ in results)


@pytest.mark.parametrize("options", [{}, {"size": "1920x1080", "seconds": 30}], ids=["short", "D02 with 30 s"])
def test_medium_is_the_compression_of_the_base(tmp_path, options):
    """TST-CONVERT-27: the same file, not only the same size."""
    original = clip(tmp_path / "a.mp4", **options)
    assert encoding_of("mp4", "medium") == FINAL
    base = str(tmp_path / "base.mp4")
    process_video(original, base, [BRIGHT])
    out, _ = convert(original, tmp_path, "mp4", "medium", [BRIGHT])
    assert abs(Path(out).stat().st_size / Path(base).stat().st_size - 1) <= 0.01
    assert packets(out) == packets(base)


# ------------------------------------------------------------------- copy or compress

MODES = json.loads((Path(__file__).parent / "conversion_modes.json").read_text())


@pytest.mark.parametrize("case", [c for c in MODES if not any(c["changed"].values())], ids=lambda c: c["name"])
def test_the_mode_is_the_one_of_the_estimate(tmp_path, monkeypatch, case):
    """TST-CONVERT-05: projects/tests/convert-rules.test.js reads the same cases."""
    video = case["video"]
    info = {**video, "video_start": video["start"], "has_audio": bool(video["audio_codec"]), "video_duration": 2, "duration": 2,
            "fps": 25, "fps_str": "25/1"}
    did = []
    monkeypatch.setattr(conversion, "probe", lambda *_a, **_k: dict(info))
    monkeypatch.setattr(conversion, "check_output", lambda *_a: dict(info))
    monkeypatch.setattr(conversion.shutil, "copyfile", lambda _s, target: (did.append("same file"), Path(target).touch()))

    def command(*args):
        args = [str(a) for a in args]
        did.append(("copy" if ("-c:v", "copy") in zip(args, args[1:]) else "reencode", ("-c:a", "copy") in zip(args, args[1:])))
        Path(args[-1]).touch()
    monkeypatch.setattr(conversion, "ffmpeg", command)
    monkeypatch.setattr(conversion, "_run_with_progress", lambda args, *_: command(*args))

    _, result = convert(tmp_path / "in", tmp_path, case["format"], case["quality"])
    assert result["mode"] == case["mode"]
    assert did == ["same file"] if case["mode"] == "unchanged" else [(case["mode"], case["copiesSound"])]


def test_modes_with_real_files(clips, tmp_path):
    """TST-CONVERT-09: each stream for itself (D15 and other codecs)."""
    mp4 = clips["mp4"]
    ten = ffmpeg("-i", mp4, "-c:v", "libx264", "-pix_fmt", "yuv420p10le", "-c:a", "copy", tmp_path / "ten.mp4")
    out, info = convert(ten, tmp_path, "mp4", name="a")
    assert (info["mode"], probe(out)["pix_fmt"]) == ("reencode", "yuv420p")
    assert packets(out, "a") == packets(ten, "a"), "the sound did not have to change"

    opus = ffmpeg("-i", mp4, "-c:v", "copy", "-c:a", "libopus", tmp_path / "opus.mp4")
    out, info = convert(opus, tmp_path, "mp4", name="b")
    assert (info["mode"], codecs(out), packets(out)) == ("copy", ("mp4", "h264", "aac"), packets(opus))
    out, info = convert(opus, tmp_path, "webm", name="c")
    assert (info["mode"], packets(out, "a")) == ("reencode", packets(opus, "a"))

    vp9 = ffmpeg("-i", clips["webm"], "-c:v", "copy", "-c:a", "aac", tmp_path / "vp9.mp4")
    out, info = convert(vp9, tmp_path, "webm", name="d")
    assert (info["mode"], codecs(out), packets(out)) == ("copy", ("webm", "vp9", "opus"), packets(vp9))


def test_only_the_first_sound_track(tmp_path):
    """TST-CONVERT-07 (D10): all of them only stay in the original file."""
    two = ffmpeg("-i", clip(tmp_path / "a.mp4"), "-f", "lavfi", "-i", "sine=f=880", "-map", "0:v", "-map", "0:a", "-map", "1:a",
                 "-t", 2, "-c:v", "copy", "-c:a", "aac", tmp_path / "two.mp4")
    for form, tracks in (("webm", 1), ("mov", 1), ("mp4", 2)):
        out, _ = convert(two, tmp_path, form)
        assert len(stream(out, "a", "index")) == tracks
        assert pitch(sound(out), 0.5, 1.5) == pytest.approx(440, abs=2)


def test_sound_with_side_speakers(tmp_path):
    """The Opus encoder does not accept them as they come."""
    five = ffmpeg("-i", clip(tmp_path / "a.mp4"), "-c:v", "copy", "-af", "aformat=channel_layouts=5.1(side)", "-c:a", "ac3", tmp_path / "5.mp4")
    out, _ = convert(five, tmp_path, "webm")
    assert stream(out, "a", "codec_name", "channels") == ["opus", "6"]


# --------------------------------------------------------------------------- the picture

@pytest.mark.parametrize("form", FORMATS)
def test_odd_size(tmp_path, form):
    """TST-CONVERT-08 (D14)."""
    odd = ffmpeg("-f", "lavfi", "-i", "testsrc2=s=320x240:r=30", "-vf", "crop=319:239:exact=1", "-t", 1, *VP9, tmp_path / "odd.webm")
    out, info = convert(odd, tmp_path, form)
    size = (319, 239) if form == "webm" else (320, 240)
    assert (info["width"], info["height"]) == size and decodes(out)


@pytest.mark.parametrize("form, quality", [("mp4", "medium"), ("webm", "high"), ("mov", "high")])
def test_rotated_video(tmp_path, form, quality):
    """TST-COM-51 (D16): what the viewer sees, whether the picture is copied or not."""
    upright = clip(tmp_path / "a.mp4")
    turned = ffmpeg("-display_rotation", 90, "-i", upright, "-c", "copy", tmp_path / "turned.mp4")
    out, info = convert(turned, tmp_path, form, quality)
    assert (info["width"], info["height"]) == (360, 640)
    seen, expected = frames(out)[10].astype(int), frames(turned)[10].astype(int)
    assert abs(seen - expected).mean() < 8


def test_variable_fps(tmp_path):
    """D21: the average, as in the base."""
    variable = ffmpeg("-f", "lavfi", "-i", "testsrc2=s=320x240:r=30", "-t", 4, "-vf", "select='lt(t,2)+not(mod(n,2))'",
                      "-fps_mode", "vfr", "-c:v", "libx264", "-pix_fmt", "yuv420p", tmp_path / "v.mp4")
    before = probe(variable)
    out, info = convert(variable, tmp_path, "webm")
    assert info["fps"] == pytest.approx(before["fps"], abs=0.1) and 22 < info["fps"] < 24
    assert info["duration"] == pytest.approx(before["duration"], abs=0.05)


@pytest.mark.parametrize("picture, heard", [(0.05, 0), (0.4, 0), (0, 0.4)])
@pytest.mark.parametrize("form, quality", [("mp4", "medium"), ("webm", "high"), ("mov", "high")])
def test_picture_and_sound_that_start_apart(tmp_path, picture, heard, form, quality):
    """One timeline, as in the other tools. A late picture cannot be copied."""
    out, info = convert(source(tmp_path, picture, heard), tmp_path, form, quality)
    assert info["mode"] == ("copy" if form == "mov" and picture < 0.1 else "reencode")
    assert flash(out) == pytest.approx(MARK, abs=0.06) and beep(out) == pytest.approx(MARK, abs=0.06)
    # A copied sound keeps its own length, even when it ends after the picture
    assert probe(out)["video_duration"] == pytest.approx(LENGTH + picture, abs=0.1)
    assert last_is_green(out)
    if info["mode"] == "reencode":
        assert len(colors(out)) == pytest.approx((LENGTH + picture) * FPS, abs=1)


@pytest.mark.parametrize("seconds", [2, 5])
def test_the_sound_that_is_compressed_lasts_as_long_as_the_picture(tmp_path, seconds):
    path = source(tmp_path, sound_length=seconds)
    out, _ = convert(path, tmp_path, "webm")
    assert probe(out)["audio_duration"] == pytest.approx(LENGTH, abs=0.05)
    assert len(colors(out)) == LENGTH * FPS


@pytest.mark.parametrize("seconds", [2, 5])
def test_the_same_length_without_a_conversion(tmp_path, seconds):
    """As when another video of the project has a phase 3 tool: here the picture is copied."""
    path = ffmpeg("-i", source(tmp_path, sound_length=seconds), "-c:v", "copy", "-c:a", "libopus", tmp_path / "opus.mp4")
    out = str(tmp_path / "out.mp4")
    assert process_video(path, out, [], allow_copy=True)["mode"] == "copy"
    assert codecs(out) == ("mp4", "h264", "aac") and packets(out) == packets(path)
    assert probe(out)["audio_duration"] == pytest.approx(LENGTH, abs=0.05)


def test_a_file_that_does_not_say_its_lengths(tmp_path, monkeypatch):
    """Only the images say how long the picture is, even with a longer sound."""
    path = source(tmp_path, sound_length=LENGTH + 1)
    known = video_processor._stream_duration
    monkeypatch.setattr(video_processor, "_stream_duration", lambda stream: None)
    monkeypatch.setattr(conversion, "check_output",
                        lambda *args: monkeypatch.setattr(video_processor, "_stream_duration", known) or video_processor.check_output(*args))
    out, _ = convert(path, tmp_path, "webm")
    assert len(colors(out)) == LENGTH * FPS and probe(out)["audio_duration"] == pytest.approx(LENGTH, abs=0.05)


def test_colors_are_kept(tmp_path):
    """Full range becomes the usual one, and the color matrix of the original stays."""
    full = ffmpeg("-f", "lavfi", "-i", "color=0x20C040:s=320x240:r=25", "-t", 1, "-vf", "scale=out_color_matrix=bt709:out_range=pc",
                  "-c:v", "libx264", "-pix_fmt", "yuvj420p", "-colorspace", "bt709", "-color_primaries", "bt709",
                  "-color_trc", "bt709", tmp_path / "full.mp4")
    for form in ("mp4", "webm"):
        out, _ = convert(full, tmp_path, form, "medium")
        assert stream(out, "v", "color_space") == ["bt709"]
        red, green, blue = colors(out)[10]
        assert abs(int(red) - 0x20) < 8 and abs(int(green) - 0xC0) < 8 and abs(int(blue) - 0x40) < 8


# -------------------------------------------------------------------- with other tools

@pytest.mark.parametrize("form", FORMATS)
def test_an_edited_video_keeps_the_sound_that_nothing_changed(tmp_path, form):
    """TST-CONVERT-09, REQ-F3-CONVERT-009."""
    original = clip(tmp_path / "a.mp4")
    out, info = convert(original, tmp_path, form, tools=[BRIGHT])
    assert codecs(out) == (form, *CODECS[form]) and decodes(out)
    assert (packets(out, "a") == packets(original, "a")) == (form != "webm")
    assert (info["mode"], info["frames"]) == ("reencode", 60)
    out, _ = convert(original, tmp_path, form, tools=[trim(0.5, 1.5), speed(2)])
    assert probe(out)["duration"] == pytest.approx(0.5, abs=0.1) and codecs(out) == (form, *CODECS[form])


@pytest.mark.parametrize("form", FORMATS)
@pytest.mark.parametrize("spoken", [True, False])
@pytest.mark.parametrize("quality", ["high", "medium"])
def test_captions(tmp_path, monkeypatch, form, spoken, quality):
    """The steps before the last are almost lossless, whatever the quality. A video without
    speech is written too: it counts as edited (E20)."""
    calls = []

    def captions(path, target, _info, _progress, encoding, timeout):
        calls.append((encoding["crf"], timeout))
        if spoken:  # as the real one, without the captions filter
            options = [*subtitles.picture_options(encoding, []), *subtitles.sound_options(encoding), *subtitles.container_options(encoding)]
        else:
            options = ["-c", "copy", "-f", "mp4"]
        ffmpeg("-i", path, *options, target)
        return spoken

    monkeypatch.setattr(subtitles, "caption_video", captions)
    out, info = convert(clip(tmp_path / "a.mp4"), tmp_path, form, quality, [CAPTIONS])
    assert codecs(out) == (form, *CODECS[form]) and info["mode"] == "reencode" and decodes(out)
    convert(tmp_path / "a.mp4", tmp_path, form, quality, [CAPTIONS, BRIGHT])
    assert calls == [(FORMATS[form].crf[quality], 10800), ("12", 10800)]


@pytest.mark.parametrize("form", FORMATS)
@pytest.mark.parametrize("quality", ["high", "low"])
def test_removed_and_replaced_sound(tmp_path, form, quality):
    original = clip(tmp_path / "a.mp4")
    out, info = convert(original, tmp_path, form, quality, audio=REMOVE)
    assert codecs(out) == (form, CODECS[form][0], None)
    copied = quality == "high" and form != "webm"
    assert info["mode"] == ("copy" if copied else "reencode")
    assert (packets(out) == packets(original)) == copied
    song = replace(tone(tmp_path / "s.mp3", 1))
    out, info = convert(original, tmp_path, form, quality, [BRIGHT], audio=song)
    assert codecs(out) == (form, *CODECS[form]) and decodes(out) and info["mode"] == "reencode"
    assert pitch(sound(out), 0.2, 0.8) == pytest.approx(1000, abs=3)
    assert probe(out)["audio_duration"] == pytest.approx(2, abs=0.05)


def test_removing_what_is_not_there(clips, tmp_path):
    out, info = convert(clips["silent mp4"], tmp_path, "mp4", audio=REMOVE)
    assert info["mode"] == "unchanged" and Path(out).read_bytes() == Path(clips["silent mp4"]).read_bytes()


@pytest.mark.parametrize("form", FORMATS)
def test_final_video(clips, tmp_path, form):
    """TST-CONVERT-12, TST-MERGE-29: written once, in the format of the conversion."""
    inputs = [{"imgId": str(i), "uri": path} for i, path in enumerate((clips["mp4"], clips["silent mp4"], clips["webm"]))]
    target = encoding_of(form, "high")
    out = str(tmp_path / f"final.{form}")
    info = merge_videos(inputs, out, target=target)
    assert codecs(out) == (form, *CODECS[form]) and decodes(out)
    assert info["frames"] == len(frames(out)) == 150
    song = replace(tone(tmp_path / "s.mp3", 10))
    merge_with_audio(inputs, out, song, target=target)
    assert codecs(out) == (form, *CODECS[form]) and stream(out, "a", "sample_rate", "channels") == ["48000", "2"]
    assert pitch(sound(out), 1.5, 4.5) == pytest.approx(1000, abs=2)
    merge_with_audio(inputs, out, REMOVE, target=target)
    assert codecs(out) == (form, CODECS[form][0], None)


# -------------------------------------------------------------------- failures and worker

def test_truncated_result_is_discarded(tmp_path, monkeypatch):
    """TST-CONVERT-16."""
    check = video_processor.check_output
    for form, quality in (("mov", "high"), ("webm", "medium")):
        monkeypatch.setattr(conversion, "check_output", lambda path, _seconds, fps: check(path, 30, fps))
        with pytest.raises(OutputCheckFailed):
            convert(clip(tmp_path / "a.mp4"), tmp_path, form, quality)
    assert [f.name for f in tmp_path.iterdir()] == ["a.mp4"]


def test_a_failed_conversion_leaves_nothing(tmp_path):
    original = clip(tmp_path / "a.mp4")
    with pytest.raises(ProcessingError):
        convert(original, tmp_path, "mp4", target={**encoding_of("mp4", "medium"), "crf": "nonsense"}, allow_copy=False)
    assert [f.name for f in tmp_path.iterdir()] == ["a.mp4"]


def output(job, form, quality="high"):  # noqa: F811
    uri = str(job.output.with_suffix(f".{form}"))
    return {"format": form, "quality": quality, "allowCopy": quality == "high", "convert": True, "uri": uri}


def test_worker_writes_the_copy_for_the_player(job):  # noqa: F811
    """TST-CONVERT-10: only a MOV has it."""
    for i, form in enumerate(FORMATS):
        wanted = output(job, form)
        reply = job.deliver([], jobId=f"job{i}", output=wanted).reply
        assert reply["status"] == "success"
        assert reply["output"]["imageURI"] == wanted["uri"]
        assert reply["metadata"]["video"]["mode"] == {"mp4": "unchanged", "mov": "copy", "webm": "reencode"}[form]
        assert ("playerURI" in reply["output"]) == (form == "mov")
        if form == "mov":
            player = reply["output"]["playerURI"]
            assert codecs(player) == ("mp4", "h264", "aac") and decodes(player)
            assert (packets(player), packets(player, "a")) == (packets(wanted["uri"]), packets(wanted["uri"], "a"))


def test_worker_converts_the_final_video(job):  # noqa: F811
    inputs = [{"imgId": i, "uri": str(job.source)} for i in ("v1", "v2")]
    reply = job.deliver(mode="merge", input=None, inputs=inputs, output={**output(job, "mov", "low"), "allowCopy": False}).reply
    assert codecs(reply["output"]["imageURI"]) == ("mov", "h264", "aac")
    assert probe(reply["output"]["playerURI"])["duration"] == pytest.approx(8, abs=0.2)


def test_progress_and_cancel(job, monkeypatch):  # noqa: F811
    """TST-COM-12/17/26: the percentage never goes down, and a cancelled conversion stops."""
    make_video(str(job.source), seconds=20, size="640x360")
    sent = job.deliver([], output=output(job, "webm", "medium"))
    percents = [m["percent"] for m in sent.progress]
    assert percents == sorted(percents) and percents[-1] == 100 and len(percents) > 2

    job.output.with_suffix(".webm").unlink()
    run = conversion._run_with_progress

    def cancel_first(command, *args):
        (job.folder / "cancel").touch()
        return run(["-re", *command], *args)
    monkeypatch.setattr(conversion, "_run_with_progress", cancel_first)
    assert job.deliver([], jobId="job2", output=output(job, "webm", "medium")).reply["status"] == "cancelled"
    assert list(job.output.parent.iterdir()) == []
