import test from "node:test";
import assert from "node:assert/strict";
import { addRunProgress, addVideoProgress, knownPercent, NO_PROGRESS } from "../lib/run-progress";

test("TST-COM-17: the progress never goes down, not even in a second attempt", () => {
  let progress = NO_PROGRESS;
  const shown: number[] = [];
  for (const percent of [0, 30, 60, 5, 40, 80]) {
    progress = addVideoProgress(progress, "v1", percent, 1);
    shown.push(progress.shown);
  }
  assert.deepEqual(shown, [0, 30, 60, 60, 60, 80]);
});

test("TST-COM-17: 100% only comes with the end of the run", () => {
  assert.equal(addVideoProgress(NO_PROGRESS, "v1", 100, 1).shown, 99);
  assert.equal(addRunProgress(NO_PROGRESS, 100, 1).shown, 99);
});

test("TST-COM-17: every file counts the same", () => {
  let progress = addVideoProgress(NO_PROGRESS, "v1", 100, 2);
  assert.equal(progress.shown, 50);
  progress = addVideoProgress(progress, "v2", 50, 2);
  assert.equal(progress.shown, 75);
});

test("TST-COM-17: a video keeps moving the bar after the images end", () => {
  // 3 images ready and 1 video that the server still sees at 0%
  let progress = addRunProgress(NO_PROGRESS, 75, 4);
  assert.equal(progress.shown, 75);
  progress = addVideoProgress(progress, "v1", 40, 4);
  assert.equal(progress.shown, 85);
});

test("TST-COM-17: the videos known by the server are not counted twice", () => {
  let progress = addVideoProgress(NO_PROGRESS, "v1", 60, 2);
  progress = addRunProgress(progress, 25, 2);
  assert.equal(progress.shown, 30);
});

test("TST-COM-17: after a reload there is no number until a percentage is known", () => {
  // The server hears from the worker once a minute: its 0 may be an old one
  let progress = addRunProgress(NO_PROGRESS, 0, 2);
  assert.equal(knownPercent(progress), null);
  progress = addVideoProgress(progress, "v1", 1, 2);
  assert.equal(knownPercent(progress), null, "half of 1% is still shown as 0");
  progress = addVideoProgress(progress, "v1", 62, 2);
  assert.equal(knownPercent(progress), 31);
  assert.equal(knownPercent(addRunProgress(progress, 0, 2)), 31);
  assert.equal(knownPercent(addRunProgress(NO_PROGRESS, 40, 2)), 40);
});
