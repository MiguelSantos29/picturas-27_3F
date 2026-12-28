"""Replies of the image tools to the orchestrator."""
import ast
import json
from pathlib import Path

import pytest

from utils import tool_msg

TOOLS = Path(__file__).resolve().parents[2]


@pytest.fixture
def send(monkeypatch):
    sent = []

    class Broker:
        def __init__(self, *_):
            pass

        def send_rabbit_msg(self, msg, queue):
            sent.append((json.loads(msg), queue))

    monkeypatch.setattr(tool_msg, "Rabbit_MQ", Broker)
    client = tool_msg.ToolMSG("tool-ms", "border", "host", 1, "user", "password")

    def call(status, *args, **kwargs):
        client.send_msg("request-1", "border-0-request-1", "now", status, 5, *args, **kwargs)
        return sent.pop()

    return call


@pytest.mark.parametrize("args, message", [
    ((None, 1201, "boom", "/in.png"), "boom"),                       # most tools
    ((None, "text", 1201, "boom", "/in.png"), "boom"),               # with the output type
    ((None, 1201, "Generic text", "boom", "/in.png"), "Generic text: boom"),  # cut
])
def test_error_reply_answers_the_request(send, args, message):
    msg, queue = send("error", *args)
    assert queue == "project_queue"
    assert msg["correlationId"] == "request-1"
    assert msg["messageId"] == "border-0-request-1"
    assert msg["error"] == {"code": 1201, "message": message, "details": {"inputFileURI": "/in.png"}}


def test_success_reply_is_unchanged(send):
    msg, _ = send("success", "/out.txt", type="text")
    assert msg["correlationId"] == "request-1"
    assert msg["output"] == {"type": "text", "imageURI": "/out.txt"}


def _error_calls():
    for source in sorted(TOOLS.glob("*/*.py")):
        for node in ast.walk(ast.parse(source.read_text(encoding="utf-8"))):
            if isinstance(node, ast.Call) and getattr(node.func, "attr", "") == "send_msg" \
                    and len(node.args) > 3 and getattr(node.args[3], "value", "") == "error":
                yield pytest.param(node.args[6:], node.keywords, id=f"{source.parent.name}:{node.lineno}")


@pytest.mark.parametrize("args, keywords", _error_calls())
def test_every_tool_reports_errors_in_a_known_way(args, keywords):
    # codes come from self._codes[...]; every other argument is a text
    values = [1 if ast.unparse(a).startswith("self._codes") else "text" for a in args]
    code, message, path = tool_msg.ToolMSG._error_details(values)
    assert (code, path) == (1, "text") and message
    assert not keywords
