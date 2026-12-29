"""TST-COM-46: a task of 40 min, with the worker and RabbitMQ of the application, in a queue of its own.

Runs inside the container of the worker. It ends 45 min later, with the number of deliveries.
"""
import json
import os
import sys
import tempfile
import time

sys.path.insert(0, "/app")
import video  # noqa: E402

MINUTES = float(os.environ.get("MINUTES", 40))
video.VIDEO_QUEUE = "test_long_task"
video.PROJECT_QUEUE = video.WS_QUEUE = "test_nowhere"
deliveries = []


def slow(_input, output, _tools, progress_cb=None, **_):
    for step in range(80):
        time.sleep(MINUTES * 60 / 80)
        progress_cb(step)
    return {"output_path": output}


class Worker(video.VideoWorker):
    def callback(self, channel, method, properties, body):
        deliveries.append(method.redelivered)
        print(time.strftime("%H:%M:%S"), "delivery", len(deliveries), flush=True)
        super().callback(channel, method, properties, body)
        self._connection.call_later(MINUTES * 60 / 16, channel.stop_consuming)  # time for a second one


video.process_video = slow
folder = tempfile.mkdtemp() + "/runs/r1"
os.makedirs(folder + "/out")
worker = Worker()
worker._channel.basic_publish(exchange="", routing_key=video.VIDEO_QUEUE, body=json.dumps({
    "messageId": "j1", "procedure": "video", "parameters": {
        "mode": "effects", "runId": "r1", "jobId": "j1", "imgId": "i", "input": "x", "tools": [],
        "output": {"format": "mp4", "quality": "medium", "uri": folder + "/out/a.mp4"}}}).encode())
worker.run()
left = worker._channel.queue_declare(queue=video.VIDEO_QUEUE, passive=True).method.message_count
print(time.strftime("%H:%M:%S"), "end:", len(deliveries), "deliveries,", left, "left in the queue", flush=True)
worker._channel.queue_delete(video.VIDEO_QUEUE)
