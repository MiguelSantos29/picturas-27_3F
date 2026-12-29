import test from "node:test";
import assert from "node:assert/strict";
import { pdfImageKind } from "../lib/pdf-image";

test("the content of an image says if a PDF takes it as it is", () => {
  const kind = (...bytes: number[]) => pdfImageKind(new Uint8Array(bytes));
  assert.equal(kind(0xff, 0xd8, 0xff, 0xe0), "jpeg");
  assert.equal(kind(0x89, 0x50, 0x4e, 0x47, 0x0d), "png");
  assert.equal(kind(...Buffer.from("RIFF0000WEBPVP8 ")), "other");
  assert.equal(kind(), "other");
});
