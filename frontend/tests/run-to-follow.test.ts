import test from "node:test";
import assert from "node:assert/strict";
import { isRunToFollow, type ProjectRun } from "../lib/projects";

const run = (changes: Partial<ProjectRun>): ProjectRun => ({
  runId: "r2", status: "processing", stage: null, percent: 0, refunded: 0, failed: [], startedByMe: true, ...changes,
});

test("TST-COM-21: a tab refused by PROJECT_BUSY follows the run of the same account", () => {
  assert.equal(isRunToFollow(run({}), "r1"), true);
  assert.equal(isRunToFollow(run({ status: "completed" }), "r1"), true, "it ended before it was read");
  assert.equal(isRunToFollow(run({ status: "starting" }), undefined), true);
});

test("TST-COM-21: it does not follow the run of someone else, nor an older one", () => {
  assert.equal(isRunToFollow(run({ startedByMe: false }), "r1"), false);
  assert.equal(isRunToFollow(run({ status: "completed" }), "r2"), false);
  assert.equal(isRunToFollow(null, undefined), false);
});
