"""Converts an image to PNG, JPEG or WebP (UC-F3-03, DA-06)."""
import datetime
import json
import os
import shutil

import pytz
from PIL import Image, ImageOps

import heartbeat
import utils.env as env
from cancellation import is_cancelled, job_folder
from utils.tool_msg import ToolMSG

# Values of docs/F3-contratos.md, section 1.1
OPTIONS = {"png": {}, "jpeg": {"quality": 90}, "webp": {"quality": 90}}
# Some phones write a JPEG with more than one picture
NAMES = {"PNG": "png", "JPEG": "jpeg", "MPO": "jpeg", "WEBP": "webp"}


def prepare(img, target):
    """The image as it is seen, in a color mode that the format accepts."""
    img = ImageOps.exif_transpose(img)
    if img.mode.startswith("I"):  # 16 bits, which would be cut and not scaled
        img = img.point(lambda value: value * (1 / 256)).convert("L")
    if target == "png":
        return img if img.mode in ("1", "L", "LA", "P", "RGB", "RGBA") else img.convert("RGB")
    if not img.has_transparency_data:
        return img.convert("RGB")
    img = img.convert("RGBA")
    if target == "jpeg":  # it has no transparency: white (REQ-F3-CONVERT-020)
        white = Image.new("RGBA", img.size, "white")
        return Image.alpha_composite(white, img).convert("RGB")
    return img


def convert_image(input_path, output_path, target):
    """Writes the image in another format. One that already has it stays the same file.

    On failure no partial file is left.
    """
    options = OPTIONS[target]
    partial = output_path + ".part"
    try:
        with Image.open(input_path) as img:
            img.load()  # a truncated file fails here, also when it is only copied
            if NAMES.get(img.format) == target:
                shutil.copyfile(input_path, partial)
            else:
                # The color profile only fits the colors it came with
                profile = img.info.get("icc_profile") if img.mode in ("RGB", "RGBA", "P") else None
                prepare(img, target).save(partial, format=target.upper(), icc_profile=profile, **options)
        os.replace(partial, output_path)
    finally:
        if os.path.exists(partial):
            os.remove(partial)


class Convert:
    def __init__(self):
        self._tool_msg = ToolMSG('picturas-convert-tool-ms', 'convert', env.RABBITMQ_HOST, env.RABBITMQ_PORT, env.RABBITMQ_USERNAME, env.RABBITMQ_PASSWORD)
        self._codes = {
            'wrong_procedure': 2300,
            'error_processing': 2301
        }

    def convert_callback(self, ch, method, properties, body):
        info = json.loads(body.decode())
        msg_id = info['messageId']
        started = datetime.datetime.fromisoformat(info['timestamp'])
        parameters = info['parameters']
        img_path, output_path = parameters['inputImageURI'], parameters['outputImageURI']

        def reply(status, *content):
            now = datetime.datetime.now(pytz.utc)
            self._tool_msg.send_msg(msg_id, f'convert-{msg_id}', now.isoformat(), status,
                                    (now - started).total_seconds() * 1000, *content)

        if info['procedure'] != 'convert':
            reply('error', None, self._codes['wrong_procedure'], "The procedure received does not fit into this tool", img_path)
            return
        if is_cancelled(job_folder(output_path)):
            reply('cancelled', None)
            return
        try:
            convert_image(img_path, output_path, parameters['format'])
        except Exception as error:  # noqa: BLE001 - every failure is reported
            print(f"[convert] {msg_id} failed: {type(error).__name__}: {error}", flush=True)
            reply('error', None, self._codes['error_processing'], str(error), img_path)
            return
        reply('success', output_path)

    def exec(self):
        while True:
            self._tool_msg.read_msg(self.convert_callback)


if __name__ == "__main__":
    heartbeat.start()
    Convert().exec()
