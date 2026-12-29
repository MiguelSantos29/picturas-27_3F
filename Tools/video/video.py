"""PictuRAS video microservice (RabbitMQ worker).

Receives the video and the whole effect pipeline in a single message,
processes it with video_processor and replies to the projects orchestrator on
project_queue. Progress is sent straight to the WebSocket gateway (ws_queue),
as a percentage.

Unlike the image tools, the message is only acknowledged after the job ends:
if the worker dies midway, RabbitMQ redelivers it. The folder of the run carries
the cancellation signal and the number of attempts of each job.
"""
import datetime
import errno
import json
import os
import time
import uuid
from pathlib import Path

import pika
import pytz
from pika.exchange_type import ExchangeType

import heartbeat
import utils.env as env
from audio import NoAudioStream, merge_with_audio, process_audio
from cancellation import CancelWatch
from conversion import write_player_copy
from effects import UnsupportedEffect
from formats import encoding_of
from frame_extraction import InvalidExtraction
from merge import merge_videos
from video_processor import (InvalidSpeed, InvalidTrim, InvalidVideo, OutputCheckFailed,
                             process_video)

EXCHANGE = "picturas"
VIDEO_QUEUE = "video_queue"
PROJECT_QUEUE = "project_queue"
WS_QUEUE = "ws_queue"
MICROSERVICE = "picturas-video-tool-ms"

CODES = {
    "wrong_procedure": 2000,
    "error_processing": 2001,
    "unsupported_effect": 2002,
    "invalid_trim": 2003,
    "invalid_video": 2004,
    "invalid_speed": 2005,
    "invalid_extraction": 2006,
    "no_audio_stream": 2007,
    "output_check_failed": 2008,
    "insufficient_storage": 2009,
    "interrupted": 2010,
}
ERRORS = {
    UnsupportedEffect: "unsupported_effect",
    InvalidTrim: "invalid_trim",
    InvalidVideo: "invalid_video",
    InvalidSpeed: "invalid_speed",
    InvalidExtraction: "invalid_extraction",
    NoAudioStream: "no_audio_stream",
    OutputCheckFailed: "output_check_failed",
}

# Times a job may start, counting the first
MAX_ATTEMPTS = int(os.getenv("VIDEO_MAX_ATTEMPTS", "2"))
ACTIVITY_INTERVAL_S = 60


def error_code(error):
    # ffmpeg reports a full disk as text
    if getattr(error, "errno", None) == errno.ENOSPC or "no space left on device" in str(error).lower():
        return "insufficient_storage"
    return ERRORS.get(type(error), "error_processing")


def job_folder(output_uri):
    """Folder of the run (.../runs/<runId>) or of the preview (.../preview/<previewId>)."""
    for folder in Path(output_uri).parents:
        if folder.parent.name in ("runs", "preview"):
            return folder
    raise ValueError(f"The output is outside a run: {output_uri}")


def is_cancelled(folder):
    # the orchestrator only deletes the folder of a run that no longer matters
    return not folder.is_dir() or (folder / "cancel").exists()


def count_attempt(folder, job_id):
    """Counts this attempt. RabbitMQ does not say how many times it delivered a job."""
    counter = folder / "attempts" / Path(job_id).name
    counter.parent.mkdir(exist_ok=True)
    with open(counter, "a+") as f:
        f.write("x")
        f.flush()
        return f.tell()


def now():
    return datetime.datetime.now(pytz.utc)


class VideoWorker:
    def __init__(self):
        self._connection = self._connect()
        self._channel = self._connection.channel()
        self._channel.exchange_declare(exchange=EXCHANGE,
                                       exchange_type=ExchangeType.direct, durable=True)
        self._channel.queue_declare(queue=VIDEO_QUEUE, durable=True)
        self._channel.queue_bind(queue=VIDEO_QUEUE, exchange=EXCHANGE, routing_key=VIDEO_QUEUE)
        # one video at a time per replica; parallelism comes from replicas
        self._channel.basic_qos(prefetch_count=1)

    @staticmethod
    def _connect():
        credentials = pika.PlainCredentials(env.RABBITMQ_USERNAME, env.RABBITMQ_PASSWORD)
        params = pika.ConnectionParameters(
            env.RABBITMQ_HOST, int(env.RABBITMQ_PORT), "/", credentials,
            # processing a video blocks this thread for minutes; without a
            # heartbeat the broker does not drop the connection midway
            heartbeat=0,
        )
        for attempt in range(30):
            try:
                return pika.BlockingConnection(params)
            except pika.exceptions.AMQPConnectionError:
                time.sleep(2)
        raise RuntimeError("Could not connect to RabbitMQ")

    def _publish(self, queue, msg):
        self._channel.basic_publish(
            exchange=EXCHANGE, routing_key=queue, body=json.dumps(msg),
            # an answer must survive a restart of RabbitMQ
            properties=pika.BasicProperties(delivery_mode=2) if queue == PROJECT_QUEUE else None,
        )

    def _reply(self, job, started, status, **content):
        self._publish(PROJECT_QUEUE, {
            "messageId": f"video-{uuid.uuid4()}",
            "correlationId": job["msg_id"],
            "timestamp": now().isoformat(),
            "status": status,
            "runId": job["runId"],
            "jobId": job["jobId"],
            **content,
            "metadata": {
                "processingTime": (now() - started).total_seconds() * 1000,
                "microservice": MICROSERVICE,
                **({"video": content["output"].pop("video")} if status == "success" else {}),
            },
        })

    def _reply_success(self, job, started, video_info):
        output = {"type": video_info.get("output_type", "video"),
                  "imageURI": video_info.get("output_path", job["output"]),
                  "video": video_info}
        if "player_copy" in video_info:
            output["playerURI"] = video_info.pop("player_copy")
        if output["type"] == "frames":
            output["frames"] = video_info["frames"]
        self._reply(job, started, "success", output=output)

    def _reply_error(self, job, started, code, message, img_id=None):
        img_id = img_id or job["imgId"]
        print(f"[video] run={job['runId']} job={job['jobId']} video={img_id} "
              f"code={code} cause={message}", flush=True)
        self._reply(job, started, "error", error={
            "code": CODES[code],
            "message": message,
            "imgId": img_id,  # null when the merge fails and no video is to blame
            "details": {"inputFileURI": job["input"]},
        })

    def _progress(self, job, percent):
        progress = job["progress"]
        if progress.get("user"):
            self._publish(WS_QUEUE, {
                "messageId": f"update-client-video-progress-{uuid.uuid4()}",
                "timestamp": now().isoformat(),
                "status": "success",
                "user": progress["user"],
                "projectId": progress.get("projectId"),
                "imgId": progress.get("imgId"),
                "runId": job["runId"],
                "stage": job["stage"],
                "preview": job["preview"],
                "percent": percent,
            })
        self._activity(job, percent)

    def _activity(self, job, percent):
        """Tells the orchestrator that the run is alive, at most once a minute."""
        if job["preview"] or time.monotonic() - job["last_activity"] < ACTIVITY_INTERVAL_S:
            return
        job["last_activity"] = time.monotonic()
        self._publish(PROJECT_QUEUE, {
            "type": "activity", "runId": job["runId"], "jobId": job["jobId"],
            "attempt": job["attempt"], "stage": job["stage"], "percent": percent,
        })

    @staticmethod
    def _read_job(body):
        info = json.loads(body.decode())
        params = info["parameters"]
        merging = params.get("mode") == "merge"
        output = params["output"]
        return {
            "msg_id": info["messageId"],
            "procedure": info.get("procedure"),
            "runId": params.get("runId"),
            "jobId": params.get("jobId"),
            "imgId": params.get("imgId"),
            "stage": "merge" if merging else "effects",
            "input": None if merging else params["input"],
            "inputs": params["inputs"] if merging else None,
            "output": output["uri"],
            "intermediate": bool(output.get("intermediate")),
            "allow_copy": bool(output.get("allowCopy")),
            # Only when the user converts: otherwise the result is as it was in the base
            "target": encoding_of(output["format"], output["quality"]) if output.get("convert") else None,
            "tools": params.get("tools") or [],
            "audio": params.get("audio"),
            "preview": bool(params.get("preview")),
            "progress": params.get("progress") or {},
            "folder": job_folder(output["uri"]),
            "attempt": 0,
            "last_activity": float("-inf"),
        }

    def callback(self, ch, method, properties, body):
        started = now()
        try:
            job = self._read_job(body)
        except (ValueError, KeyError, TypeError) as e:
            print(f"[video] invalid message discarded: {e}", flush=True)
            ch.basic_ack(delivery_tag=method.delivery_tag)
            return

        print(f"[video] run={job['runId']} job={job['jobId']} stage={job['stage']} preview={job['preview']} "
              f"tools={[t.get('procedure') for t in job['tools']]}", flush=True)
        try:
            self._process(job, started)
        except Exception as e:  # noqa: BLE001 - every failure is reported
            self._reply_error(job, started, error_code(e), str(e), getattr(e, "img_id", None))

        # manual ack only at the end
        ch.basic_ack(delivery_tag=method.delivery_tag)

    def _process(self, job, started):
        if job["procedure"] != "video":
            self._reply_error(job, started, "wrong_procedure",
                              "The procedure received does not fit into this tool")
            return
        if is_cancelled(job["folder"]):
            self._reply(job, started, "cancelled")
            return
        job["attempt"] = count_attempt(job["folder"], job["jobId"] or job["msg_id"])
        if job["attempt"] > MAX_ATTEMPTS:
            self._reply_error(job, started, "interrupted",
                              f"The worker stopped in the {MAX_ATTEMPTS} attempts")
            return

        self._activity(job, 0)

        def progress(percent):
            watch.check()  # speech recognition has no process to kill
            self._progress(job, percent)

        options = {"progress_cb": progress}
        if job["target"]:
            options["target"] = job["target"]
        if job["audio"]:
            options["audio"] = job["audio"]
        with CancelWatch(lambda: is_cancelled(job["folder"])) as watch:
            try:
                if job["stage"] == "merge":
                    merge = merge_with_audio if job["audio"] else merge_videos
                    result = merge(job["inputs"], job["output"], **options)
                else:
                    process = process_audio if job["audio"] else process_video
                    result = process(job["input"], job["output"], job["tools"], preview=job["preview"],
                                     intermediate=job["intermediate"], allow_copy=job["allow_copy"], **options)
                if job["target"] and job["target"]["format"] == "mov":
                    result["player_copy"] = write_player_copy(job["output"])
            except Exception:
                if not watch.cancelled:
                    raise
        if watch.cancelled:
            self._reply(job, started, "cancelled")
            print(f"[video] run={job['runId']} job={job['jobId']} cancelled", flush=True)
            return
        self._reply_success(job, started, result)
        print(f"[video] run={job['runId']} job={job['jobId']} ok "
              f"t={(now() - started).total_seconds():.1f}s", flush=True)

    def run(self):
        self._channel.basic_consume(queue=VIDEO_QUEUE, on_message_callback=self.callback,
                                    auto_ack=False)
        print("[video] waiting for jobs on video_queue", flush=True)
        self._channel.start_consuming()


if __name__ == "__main__":
    heartbeat.start()
    VideoWorker().run()
