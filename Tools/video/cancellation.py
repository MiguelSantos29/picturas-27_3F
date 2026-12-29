"""Stops the job in progress when its cancellation signal appears (DA-07).

While a job runs, a thread looks for the signal twice per second and kills the
ffmpeg processes that the job started, whoever started them. The code that was
waiting for them then fails by itself, and the worker sees `cancelled`.
"""
import subprocess
import threading
from pathlib import Path


def job_folder(output_uri):
    """Folder of the run (.../runs/<runId>) or of the preview (.../preview/<previewId>)."""
    for folder in Path(output_uri).parents:
        if folder.parent.name in ("runs", "preview"):
            return folder
    raise ValueError(f"The output is outside a run: {output_uri}")


def is_cancelled(folder):
    # the orchestrator only deletes the folder of a run that no longer matters
    return not folder.is_dir() or (folder / "cancel").exists()


class Cancelled(Exception):
    """The run of this job was cancelled or expired."""


class CancelWatch:
    def __init__(self, is_cancelled, interval=0.5):
        self._is_cancelled = is_cancelled
        self._interval = interval
        self._lock = threading.Lock()
        self._processes = []
        self._done = threading.Event()
        self.cancelled = False

    def check(self):
        if self.cancelled:
            raise Cancelled()

    def __enter__(self):
        watch, popen = self, subprocess.Popen

        class TrackedPopen(popen):  # also used by subprocess.run
            def __init__(self, *args, **kwargs):
                with watch._lock:
                    watch.check()
                    super().__init__(*args, **kwargs)
                    watch._processes.append(self)

        self._popen, subprocess.Popen = popen, TrackedPopen
        self._thread = threading.Thread(target=self._watch, daemon=True)
        self._thread.start()
        return self

    def __exit__(self, *_):
        self._done.set()
        self._thread.join()
        subprocess.Popen = self._popen

    def _watch(self):
        while not self._done.wait(self._interval):
            if not self._is_cancelled():
                continue
            with self._lock:
                self.cancelled = True
                for process in self._processes:
                    process.kill()  # does nothing if it has already ended
            return
