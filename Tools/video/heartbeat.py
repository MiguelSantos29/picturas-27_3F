"""Sign of life of the worker process, read by the Docker health check (DA-07).

It works while a video is being processed and no messages are read. It shows
that the process is alive, not that ffmpeg advances: the expiry of the run
covers that. Run as a script, it is the health check itself.
"""
import os
import sys
import tempfile
import threading
import time

ALIVE_FILE = os.path.join(tempfile.gettempdir(), "video-worker-alive")
INTERVAL_S = 10
MAX_AGE_S = 30


def beat(path=ALIVE_FILE):
    with open(path + ".tmp", "w") as f:
        f.write(str(time.time()))
    os.replace(path + ".tmp", path)


def is_alive(path=ALIVE_FILE, now=None):
    try:
        with open(path) as f:
            return (now or time.time()) - float(f.read()) <= MAX_AGE_S
    except (OSError, ValueError):
        return False


def start():
    beat()

    def loop():
        while True:
            time.sleep(INTERVAL_S)
            beat()

    threading.Thread(target=loop, daemon=True).start()


if __name__ == "__main__":
    sys.exit(0 if is_alive() else 1)
