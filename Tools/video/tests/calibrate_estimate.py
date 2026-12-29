"""Measures the factors of the estimated size (REQ-F3-CONVERT-026, docs/F3-contratos.md, 1.2).

Not a test: it is run by hand, with videos that are not in the repository.

    python tests/calibrate_estimate.py a.mp4 b.mp4            # factors, to put in PICTURE_FACTORS
    python tests/calibrate_estimate.py --check c.mp4 d.mp4    # estimated and real size, WebM medium

The factors are in projects/utils/conversion.js. `--check` reads them from there (needs node).
Do not check with the videos used to calibrate.
"""
import argparse
import json
import statistics
import subprocess
import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from conversion import write_unedited  # noqa: E402
from formats import encoding_of  # noqa: E402
from video_processor import probe  # noqa: E402

FACTORS_JS = Path(__file__).resolve().parents[3] / "projects/utils/conversion.js"
QUALITIES = ("high", "medium", "low")
MAX_ERROR = 0.30


def picture_bytes(path):
    sizes = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "packet=size", "-of", "csv=p=0", path],
                           capture_output=True, text=True, check=True).stdout.replace(",", "").split()
    return sum(map(int, sizes))


def convert(path, form, quality, folder):
    out = str(Path(folder) / f"out.{form}")
    write_unedited(path, out, encoding_of(form, quality), allow_copy=False)
    return out


def calibrate(paths, folder):
    measured = {form: {quality: [] for quality in QUALITIES} for form in ("mp4", "webm")}
    for path in paths:
        info = probe(path, prefer_video_duration=True)
        for form, levels in measured.items():
            for quality in QUALITIES:
                out = convert(path, form, quality, folder)
                seconds = probe(out, prefer_video_duration=True)["duration"]
                factor = (picture_bytes(out) / seconds) / (info["size_bytes"] / info["duration"])
                levels[quality].append(factor)
                print(f"{Path(path).name}: {form} {quality} {factor:.2f}", flush=True)
    print("\nMedian of each factor (mov is the same as mp4):")
    for form, levels in measured.items():
        print(f"  {form}: {{ " + ", ".join(f"{q}: {statistics.median(f):.2f}" for q, f in levels.items()) + " },")


def estimated(info, form, quality):
    video = {key: info[key] for key in ("duration", "width", "height", "fps", "size_bytes")}
    script = (f"const c = require({json.dumps(str(FACTORS_JS))}); const v = {json.dumps(video)};"
              f"const q = {json.dumps({'format': form, 'quality': quality})};"
              f"console.log(c.pictureBytes(q, v, v) + ({json.dumps(info['has_audio'])} ? c.soundBytes(q, v.duration) : 0))")
    return float(subprocess.run(["node", "-e", script], capture_output=True, text=True, check=True).stdout)


def check(paths, folder):
    within = 0
    for path in paths:
        expected = estimated(probe(path, prefer_video_duration=True), "webm", "medium")
        real = Path(convert(path, "webm", "medium", folder)).stat().st_size
        error = abs(expected - real) / real
        within += error <= MAX_ERROR
        print(f"{Path(path).name}: estimated {expected / 2**20:.1f} MB, real {real / 2**20:.1f} MB, error {error:.0%}", flush=True)
    print(f"\n{within} of {len(paths)} within {MAX_ERROR:.0%}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("videos", nargs="+")
    parser.add_argument("--check", action="store_true")
    options = parser.parse_args()
    with tempfile.TemporaryDirectory() as work:
        (check if options.check else calibrate)(options.videos, work)
