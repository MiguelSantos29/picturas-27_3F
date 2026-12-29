"""The output formats of the videos (UC-F3-03), one piece for each (DA-05).

The values of the qualities are in docs/F3-contratos.md, section 1.1. An encoding is what
the rest of the worker uses to write a video: a format and one level of quality.
"""
from dataclasses import dataclass, replace
from typing import Callable


def _h264(crf, threads):
    return ["-c:v", "libx264", *threads, "-preset", "veryfast", "-crf", crf, "-pix_fmt", "yuv420p"]


# VP9 divides each image among its threads, which do not hold whole images as in H.264. The
# speed 4 took half the time of 5 with the same size: 5 leaves most of the threads waiting.
VP9_THREADS = ["-threads", "8", "-row-mt", "1", "-tile-columns", "2"]


def _vp9(crf, _threads):
    return ["-c:v", "libvpx-vp9", *VP9_THREADS, "-deadline", "good", "-cpu-used", "4",
            "-crf", crf, "-b:v", "0", "-pix_fmt", "yuv420p"]


@dataclass(frozen=True)
class Format:
    picture: str     # codecs, with the names of ffprobe
    pixels: tuple    # what the browsers show: 8 bits
    sound: str
    write_picture: Callable
    write_sound: list
    crf: dict
    sound_rate: dict
    container: list
    sound_filters: tuple = ()


MP4 = Format(
    picture="h264", pixels=("yuv420p", "yuvj420p"), sound="aac",
    write_picture=_h264, write_sound=["-c:a", "aac"],
    crf={"high": "18", "medium": "23", "low": "28"},
    sound_rate={"high": "192k", "medium": "128k", "low": "96k"},
    container=["-movflags", "+faststart", "-f", "mp4"],
)
MOV = replace(MP4, container=["-movflags", "+faststart", "-f", "mov"])
WEBM = Format(
    picture="vp9", pixels=("yuv420p",), sound="opus",
    write_picture=_vp9, write_sound=["-c:a", "libopus"],
    crf={"high": "24", "medium": "31", "low": "37"},
    sound_rate={"high": "160k", "medium": "128k", "low": "96k"},
    container=["-f", "webm"],
    # libopus refuses the side speakers that many files with 5.1 have
    sound_filters=("aformat=channel_layouts=mono|stereo|3.0|quad|5.0|5.1|6.1|7.1",),
)
FORMATS = {"mp4": MP4, "mov": MOV, "webm": WEBM}


def encoding_of(name, quality):
    form = FORMATS[name]
    return {"format": name, "crf": form.crf[quality], "audio": [*form.write_sound, "-b:a", form.sound_rate[quality]]}


def format_of(encoding):
    return FORMATS[encoding.get("format", "mp4")]


def picture_options(encoding, threads):
    return format_of(encoding).write_picture(encoding["crf"], threads)


def sound_options(encoding, *filters):
    filters = [*filters, *format_of(encoding).sound_filters]
    return [*(["-af", ",".join(filters)] if filters else []), *encoding["audio"]]


def container_options(encoding):
    return format_of(encoding).container


def container_of(info):
    """ffprobe gives MP4 and MOV the same name; without a brand, it is a MOV."""
    name = info["format_name"] or ""
    if "webm" in name:
        return "webm"
    if "mp4" not in name:
        return None
    return "mov" if (info["major_brand"] or "qt").strip() == "qt" else "mp4"
