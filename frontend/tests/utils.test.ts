import test from "node:test";
import assert from "node:assert/strict";
import { resultFileName } from "../lib/utils";

test("a downloaded result keeps its extension, only once", () => {
  for (const [name, expected] of [
    ["a.mp4", "a_edited.mp4"], ["a.mov", "a_edited.mov"], ["a.webm", "a_edited.webm"], // videos
    ["a.png", "a_edited.png"], ["a.jpg", "a_edited.jpg"], ["a.webp", "a_edited.webp"], // images
    ["a.m4a", "a_edited.m4a"], // extracted sound
    ["a.mov.mp4", "a_edited.mp4"], ["a.mp4.mp4", "a_edited.mp4"], ["A.PNG", "A_edited.PNG"], // more than one
    ["férias-2.mov", "férias-2_edited.mov"],
    ["a", "a_edited"], ["v1.2", "v1_edited"], // none: the browser chooses it
  ]) assert.equal(resultFileName(name), expected);
});
