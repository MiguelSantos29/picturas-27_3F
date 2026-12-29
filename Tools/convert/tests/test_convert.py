"""Conversion of images. Identifiers of docs/F3-testes.md."""
import json
import sys
from pathlib import Path

import numpy as np
import pytest
from PIL import Image

TOOLS = Path(__file__).resolve().parents[2]
sys.path[:0] = [str(TOOLS), str(TOOLS / "convert"), str(TOOLS / "video")]

import convert  # noqa: E402
from convert import convert_image  # noqa: E402

SIZE = (80, 60)


def picture(path, mode="RGB", **options):
    x = np.linspace(0, 255, SIZE[0], dtype=np.uint8)
    pixels = np.stack([np.tile(x, (SIZE[1], 1)), np.full(SIZE[::-1], 90, np.uint8), np.tile(x[::-1], (SIZE[1], 1))], axis=-1)
    Image.fromarray(pixels).convert(mode).save(path, **options)
    return str(path)


def seen(path):
    """What a viewer shows, in RGB."""
    from PIL import ImageOps
    return np.asarray(ImageOps.exif_transpose(Image.open(path)).convert("RGB")).astype(int)


@pytest.mark.parametrize("target", ["png", "jpeg", "webp"])
@pytest.mark.parametrize("source", ["png", "jpeg", "webp", "bmp", "gif"])
def test_every_format(tmp_path, source, target):
    """TST-CONVERT-19."""
    original, out = picture(tmp_path / f"in.{source}"), str(tmp_path / "out")
    convert_image(original, out, target)
    with Image.open(out) as img:
        assert (img.format, img.size) == (target.upper(), SIZE)
    assert abs(seen(out) - seen(original)).mean() < 6
    assert (Path(out).read_bytes() == Path(original).read_bytes()) == (source == target)
    assert sorted(f.name for f in tmp_path.iterdir()) == [f"in.{source}", "out"]


@pytest.mark.parametrize("mode", ["RGBA", "LA", "P"])
def test_transparency(tmp_path, mode):
    """TST-CONVERT-20 (I2): white in a JPEG, and kept in the others."""
    img = Image.new("RGBA", SIZE, (200, 30, 30, 255))
    img.paste((0, 0, 0, 0), (0, 0, 20, 20))
    original, out = str(tmp_path / "in.png"), str(tmp_path / "out")
    img.convert(mode).save(original, **({"transparency": img.convert("P").getpixel((0, 0))} if mode == "P" else {}))
    convert_image(original, out, "jpeg")
    assert Image.open(out).mode == "RGB"
    assert min(Image.open(out).getpixel((2, 2))) >= 250
    assert min(Image.open(out).getpixel((60, 40))) < 150
    convert_image(original, out, "webp")
    assert Image.open(out).convert("RGBA").getpixel((2, 2))[3] == 0


def test_half_transparent_over_white(tmp_path):
    original, out = str(tmp_path / "in.png"), str(tmp_path / "out")
    Image.new("RGBA", SIZE, (0, 0, 0, 128)).save(original)
    convert_image(original, out, "jpeg")
    assert Image.open(out).getpixel((40, 30)) == pytest.approx((127, 127, 127), abs=3)


@pytest.mark.parametrize("target", ["png", "webp"])
def test_orientation(tmp_path, target):
    exif = Image.Exif()
    exif[0x0112] = 6  # a phone held upright
    original = picture(tmp_path / "in.jpg", exif=exif)
    out = str(tmp_path / "out")
    convert_image(original, out, target)
    with Image.open(out) as img:
        assert img.size == SIZE[::-1]
        assert img.getexif().get(0x0112, 1) == 1, "it is not turned twice"
    assert abs(seen(out) - seen(original)).mean() < 6


def test_other_color_modes(tmp_path):
    out = str(tmp_path / "out")
    deep = str(tmp_path / "deep.png")
    Image.fromarray(np.full(SIZE[::-1], 32768, np.uint16)).save(deep)
    for target in ("jpeg", "webp"):
        convert_image(deep, out, target)
        assert Image.open(out).convert("L").getpixel((40, 30)) == pytest.approx(128, abs=2)
    for target in ("png", "webp"):
        convert_image(picture(tmp_path / "cmyk.jpg", "CMYK"), out, target)
        assert Image.open(out).mode == "RGB"
    profile = b"a color profile"
    convert_image(picture(tmp_path / "p.png", icc_profile=profile), out, "webp")
    assert Image.open(out).info["icc_profile"] == profile


@pytest.mark.parametrize("target", ["png", "webp"])
def test_corrupted_image(tmp_path, target):
    """TST-COM-42 (I3): also when it already has the format."""
    broken = tmp_path / "in.png"
    noise = np.random.default_rng(1).integers(0, 255, (60, 80, 3), np.uint8)
    Image.fromarray(noise).save(broken)
    broken.write_bytes(broken.read_bytes()[:5000])
    with pytest.raises(Exception):
        convert_image(str(broken), str(tmp_path / "out"), target)
    assert [f.name for f in tmp_path.iterdir()] == ["in.png"]


# --------------------------------------------------------------------------- the service

@pytest.fixture
def deliver(monkeypatch, tmp_path):
    from utils import tool_msg
    sent = []

    class Broker:
        def __init__(self, *_):
            pass

        def send_rabbit_msg(self, msg, queue):
            assert queue == "project_queue"
            sent.append(json.loads(msg))

        def read_rabbit_msg(self, queue, callback):
            assert queue == "convert_queue"
            callback(None, None, None, self.body)

    monkeypatch.setattr(tool_msg, "Rabbit_MQ", Broker)
    folder = tmp_path / "runs" / "run1"
    (folder / "out").mkdir(parents=True)
    original = picture(folder / "in.png")

    def send(procedure="convert", **changes):
        tool = convert.Convert()
        parameters = {"inputImageURI": original, "outputImageURI": str(folder / "out" / "in.webp"), "format": "webp", **changes}
        Broker.body = json.dumps({"messageId": "job1", "timestamp": "2026-12-29T10:00:00.000+00:00", "procedure": procedure,
                                  "parameters": parameters}).encode()
        tool._tool_msg.read_msg(tool.convert_callback)
        return sent.pop()

    send.folder = folder
    return send


def test_answers(deliver):
    answer = deliver()
    assert (answer["status"], answer["correlationId"]) == ("success", "job1")
    assert answer["output"] == {"type": "image", "imageURI": str(deliver.folder / "out" / "in.webp")}
    for changes in ({"inputImageURI": "/missing.png"}, {"format": "gif"}, {"procedure": "border"}):
        answer = deliver(**changes)
        assert (answer["status"], answer["correlationId"]) == ("error", "job1")


def test_cancelled_before_starting(deliver):
    """TST-COM-12: a request of a run that ended is only answered."""
    (deliver.folder / "cancel").touch()
    assert deliver()["status"] == "cancelled"
    assert list((deliver.folder / "out").iterdir()) == []
