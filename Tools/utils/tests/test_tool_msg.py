"""Replies of the image tools to the orchestrator."""
import ast
import json
from pathlib import Path

import pika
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


# A request that a tool cannot even read: it answers with an error and stays alive.

class Queue:
    """Delivers the bodies one after another, as RabbitMQ does."""

    def __init__(self, bodies):
        self.bodies, self.sent = bodies, []

    def __call__(self, *_):
        return self

    def read_rabbit_msg(self, _queue, callback):
        for body in self.bodies:
            callback(None, None, None, body)

    def send_rabbit_msg(self, msg, queue):
        self.sent.append((json.loads(msg), queue))


def request(msg_id="request-1", **parameters):
    return json.dumps({
        "messageId": msg_id, "timestamp": "2026-12-28T10:00:00.000+00:00", "procedure": "border",
        "parameters": {"inputImageURI": "/in.png", "outputImageURI": "/out.png", **parameters},
    }).encode()


def deliver(monkeypatch, callback, *bodies):
    queue = Queue(bodies)
    monkeypatch.setattr(tool_msg, "Rabbit_MQ", queue)
    client = tool_msg.ToolMSG("tool-ms", "border", "host", 1, "user", "password")
    client.read_msg(lambda *args: callback(client, *args))
    return queue.sent


def border(client, _ch, _method, _properties, body):
    info = json.loads(body.decode())
    width = info["parameters"]["borderWidth"]
    client.send_msg(info["messageId"], "ok", "now", "success", 5, f"/out-{width}.png")


def test_request_without_a_parameter_gets_an_error_and_the_next_one_is_done(monkeypatch):
    sent = deliver(monkeypatch, border, request("first"), request("second", borderWidth=3))
    assert [(m["correlationId"], m["status"], queue) for m, queue in sent] == [
        ("first", "error", "project_queue"), ("second", "success", "project_queue")]
    error = sent[0][0]["error"]
    assert error["details"] == {"inputFileURI": "/in.png"}
    assert "borderWidth" in error["message"]
    assert isinstance(error["code"], int)
    assert sent[0][0]["messageId"] and sent[0][0]["timestamp"]


@pytest.mark.parametrize("body", [
    b"not json", b"\xff\xfe", b"[]", b"null", b"3", b"{}", b'{"messageId": null}',
])
def test_message_that_nobody_can_answer_is_discarded(monkeypatch, body):
    sent = deliver(monkeypatch, border, body, request("second", borderWidth=3))
    assert [m["correlationId"] for m, _ in sent] == ["second"]


@pytest.mark.parametrize("parameters", [None, [], "text"])
def test_request_with_unreadable_parameters_gets_an_error(monkeypatch, parameters):
    body = json.dumps({"messageId": "first", "parameters": parameters}).encode()
    sent = deliver(monkeypatch, border, body)
    assert [(m["correlationId"], m["status"]) for m, _ in sent] == [("first", "error")]


def test_lost_connection_still_restarts_the_tool(monkeypatch):
    def lost(*_):
        raise pika.exceptions.StreamLostError("closed")
    with pytest.raises(pika.exceptions.StreamLostError):
        deliver(monkeypatch, lost, request(borderWidth=3))
