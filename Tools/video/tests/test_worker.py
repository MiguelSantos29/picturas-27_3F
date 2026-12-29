"""The worker around the processing: messages, attempts, cancellation and signals."""
import importlib.util
import json
import shutil
import subprocess
import sys
import threading
import time
from pathlib import Path
from types import SimpleNamespace

import pytest

from .conftest import make_video  # first: it puts the worker modules on the path

import cancellation
import heartbeat

# On the host `utils` is one folder up; in the container it is next to the worker
sys.path.append(str(Path(__file__).resolve().parents[2]))
# By path, because `video` is also the name of the folder
spec = importlib.util.spec_from_file_location("video_worker", Path(__file__).parents[1] / "video.py")
video = importlib.util.module_from_spec(spec)
spec.loader.exec_module(video)

BRIGHTNESS = [{"procedure": "brightness", "params": {"brightness": 1.2}}]


class Channel:
    def __init__(self):
        self.sent, self.acks = [], 0

    def basic_publish(self, exchange, routing_key, body, properties=None):
        self.sent.append((routing_key, json.loads(body)))

    def basic_ack(self, delivery_tag):
        self.acks += 1


@pytest.fixture
def job(tmp_path, sample_video):
    """A run folder with one video, and `deliver` to hand its task to the worker."""
    folder = tmp_path / "runs" / "run1"
    source = folder / "src" / "v1" / "clip.mp4"
    source.parent.mkdir(parents=True)
    shutil.copy(sample_video, source)
    worker = video.VideoWorker.__new__(video.VideoWorker)
    worker._channel = channel = Channel()
    output = folder / "out" / "v1" / "0" / "clip.mp4"
    output.parent.mkdir(parents=True)

    def deliver(tools=BRIGHTNESS, **changes):
        parameters = {
            "mode": "effects", "runId": "run1", "jobId": "job1", "imgId": "v1", "input": str(source),
            "tools": tools, "output": {"format": "mp4", "uri": str(output)},
            "progress": {"user": "u1", "projectId": "p1", "imgId": "v1"}, **changes,
        }
        body = json.dumps({"messageId": "job1", "procedure": "video", "parameters": parameters}).encode()
        before = len(channel.sent)
        worker.callback(channel, SimpleNamespace(delivery_tag=1), None, body)
        sent = channel.sent[before:]
        [reply] = [m for queue, m in sent if queue == "project_queue" and m.get("type") != "activity"]
        return SimpleNamespace(
            reply=reply,
            activity=[m for _, m in sent if m.get("type") == "activity"],
            progress=[m for queue, m in sent if queue == "ws_queue"],
        )

    return SimpleNamespace(deliver=deliver, folder=folder, source=source, output=output, channel=channel)


def test_success_answers_the_run_and_signals_activity(job):
    result = job.deliver()
    assert result.reply["status"] == "success"
    assert (result.reply["correlationId"], result.reply["runId"], result.reply["jobId"]) == ("job1", "run1", "job1")
    assert result.reply["output"] == {"type": "video", "imageURI": str(job.output)}
    assert result.activity == [{"type": "activity", "runId": "run1", "jobId": "job1",
                                "attempt": 1, "stage": "effects", "percent": 0}]
    assert {(m["runId"], m["stage"]) for m in result.progress} == {("run1", "effects")}
    assert job.channel.acks == 1


def test_activity_at_most_once_a_minute(job, monkeypatch):
    monkeypatch.setattr(video, "ACTIVITY_INTERVAL_S", 0)
    assert len(job.deliver().activity) > 2


def test_preview_does_not_signal_activity(job):
    assert job.deliver(preview=True, runId=None).activity == []


# TST-COM-16/28: each cause has its own code
@pytest.mark.parametrize("tools, code", [
    ([{"procedure": "obj_ai"}], 2002),
    ([{"procedure": "trim", "params": {"start": 50, "end": 60}}], 2003),
    ([{"procedure": "speed", "params": {"factor": 5.01}}], 2005),
    ([{"procedure": "extract_frames", "params": {"mode": "count", "count": 101}}], 2006),
    ([{"procedure": "cut", "params": {}}], 2001),
])
def test_error_codes(job, tools, code):
    error = job.deliver(tools).reply["error"]
    assert (error["code"], error["imgId"]) == (code, "v1")


def test_corrupted_video(job):
    job.source.write_bytes(b"not a video")
    assert job.deliver().reply["error"]["code"] == 2004


def test_full_disk(job, monkeypatch):
    def full(*_, **__):
        raise OSError(28, "No space left on device")
    monkeypatch.setattr(video, "process_video", full)
    assert job.deliver().reply["error"]["code"] == 2009
    monkeypatch.setattr(video, "process_video",
                        lambda *_, **__: (_ for _ in ()).throw(RuntimeError("out.mp4: No space left on device")))
    (job.folder / "attempts" / "job1").unlink()
    assert job.deliver().reply["error"]["code"] == 2009


# TST-COM-27 (L12): 1 interruption ends in the second attempt, 2 fail
def test_attempts(job, monkeypatch):
    class Killed(BaseException):
        """The process of the worker dies midway."""

    def die(*_, **__):
        raise Killed()

    monkeypatch.setattr(video, "process_video", die)
    with pytest.raises(Killed):
        job.deliver()
    monkeypatch.undo()
    second = job.deliver()
    assert second.reply["status"] == "success"
    assert second.activity[0]["attempt"] == 2
    monkeypatch.setattr(video, "process_video", lambda *_, **__: pytest.fail("third attempt"))
    third = job.deliver()
    assert third.reply["error"]["code"] == 2010
    assert third.activity == []


# TST-COM-26: tasks still in the queue are discarded, with an answer
@pytest.mark.parametrize("prepare", [
    lambda folder: (folder / "cancel").touch(),
    lambda folder: shutil.rmtree(folder),
])
def test_cancelled_before_starting(job, monkeypatch, prepare):
    monkeypatch.setattr(video, "process_video", lambda *_, **__: pytest.fail("cancelled"))
    prepare(job.folder)
    reply = job.deliver().reply
    assert reply["status"] == "cancelled"
    assert "error" not in reply
    assert job.channel.acks == 1


def cancel_after(folder, seconds):
    timer = threading.Timer(seconds, (folder / "cancel").touch)
    timer.start()
    return time.monotonic() + seconds


# TST-COM-12/26: the video being processed stops, with no temporary files left
def test_cancelled_while_processing(job):
    make_video(str(job.source), seconds=60, size="1280x720", fps=30)
    cancelled_at = cancel_after(job.folder, 1)
    reply = job.deliver().reply
    assert reply["status"] == "cancelled"
    assert time.monotonic() - cancelled_at < 5
    assert list(job.output.parent.iterdir()) == []


# The captions run ffmpeg through subprocess.run, which has no handle to kill
def test_cancelled_while_subprocess_run_waits(tmp_path):
    cancelled_at = time.monotonic() + 0.5
    with cancellation.CancelWatch(lambda: time.monotonic() > cancelled_at, interval=0.1) as watch:
        result = subprocess.run(["sleep", "30"])
        with pytest.raises(cancellation.Cancelled):
            subprocess.run(["true"])
        with pytest.raises(cancellation.Cancelled):
            watch.check()
    assert result.returncode != 0
    assert time.monotonic() - cancelled_at < 2
    assert subprocess.run(["true"]).returncode == 0


# TST-COM-50: the health check
def test_heartbeat(tmp_path):
    path = str(tmp_path / "alive")
    assert not heartbeat.is_alive(path)
    heartbeat.beat(path)
    assert heartbeat.is_alive(path)
    assert heartbeat.is_alive(path, now=time.time() + 29)
    assert not heartbeat.is_alive(path, now=time.time() + 31)


def test_an_encoder_that_stops_says_why(sample_video, tmp_path, monkeypatch):
    """TST-COM-28: a full disk was reported as an unknown failure (broken pipe)."""
    import video_processor

    def full_disk(*args):
        errors = args[-2]
        return subprocess.Popen(["sh", "-c", "echo 'av_interleaved_write_frame(): No space left on device' >&2; exit 1"],
                                stdin=subprocess.PIPE, stderr=errors)

    monkeypatch.setattr(video_processor, "_start_encoder", full_disk)
    with pytest.raises(video_processor.ProcessingError) as failure:
        video_processor.process_video(sample_video, str(tmp_path / "out.mp4"), [{"procedure": "brightness", "params": {"brightness": 1.3}}])
    assert video.error_code(failure.value) == "insufficient_storage"
