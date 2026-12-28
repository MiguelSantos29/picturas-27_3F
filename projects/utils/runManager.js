// Life of a run: start, answers of the tasks, saving, cancellation, expiry and
// restart. States T1 to T18 are in docs/F3-modelos.md, section 4. The `runs`
// collection is the authority; this module only decides what comes next. The other
// services are injected, so that the rules can be tested without them.
const path = require("path");
const { isVideoMedia, imageTools, videoPipeline, videoOutputName } = require("./video");
const { dispatchProcessBatch } = require("./processBatch");
const { RunError, START_STATUS, isDiskFull, toolErrorCode } = require("./runErrors");
const { uniqueNames } = require("./uniqueNames");

const MINUTE = 60 * 1000;
const CANCELLABLE = ["starting", "processing", "merging"];
const WORKING = ["processing", "merging"];

const sorted = (tools) =>
  [...(tools || [])]
    .sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
    .map((t) => ({ _id: t._id, position: t.position, procedure: t.procedure, params: t.params }));

const fail = (status, body, version) => ({ status, body, version });

// Runs `work(signal)` until it ends, the signal is aborted or the time is over
async function withDeadline(work, ms, controller = new AbortController()) {
  const { signal } = controller;
  const timer = setTimeout(() => controller.abort(new RunError("PROCESSING_TIMEOUT", `Stopped after ${ms} ms`)), ms);
  try {
    return await Promise.race([
      work(signal),
      new Promise((_, reject) => signal.addEventListener("abort", () => reject(signal.reason), { once: true })),
    ]);
  } finally {
    clearTimeout(timer);
  }
}

function createRunManager({
  runs, projects, quota, storage, files, notify, sendTask,
  now = () => new Date(),
  startTimeoutMs = 10 * MINUTE,
  videoTimeoutMs = 360 * MINUTE,
  imageTimeoutMs = 30 * MINUTE,
  saveAttempts = 3,
  saveTimeoutMs = 10 * MINUTE,
  saveRetryMs = 5000,
}) {
  const starting = new Map(); // runId -> AbortController of the request being started
  const saving = new Set();   // runs being saved by this process
  const pending = new Set();  // work that no request or message waits for

  function background(promise) {
    const task = promise
      .catch((error) => console.error("[RUN] background work failed:", error))
      .finally(() => pending.delete(task));
    pending.add(task);
  }

  // The technical cause, with the run identifier (REQ-F3-COM-022)
  function log(run, code, cause, file) {
    console.error(`[RUN] run=${run._id} project=${run.projectId} file=${file?.name ?? "-"} code=${code} cause=${cause}`);
  }

  // ---------------------------------------------------------------- end of a run

  // users ignores a refund it already made, so it can always be repeated
  async function deliverRefund(run) {
    if (!run.refundPending) return run;
    try {
      const refunded = await quota.refund(run.startedBy, run.refundOps, String(run._id));
      return (await runs.set(run._id, { refundPending: false, refunded })) || run;
    } catch (error) {
      console.error(`[RUN] run=${run._id} refund will be repeated:`, error.message);
      return run;
    }
  }

  // With the last answer. Read again: another change may have come in between.
  async function removeFolder({ _id }) {
    const run = await runs.get(_id);
    if (!run || run.open || !run.hasFolder || run.files.some((file) => file.waiting)) return;
    files.remove(run);
    await runs.set(run._id, { hasFolder: false });
  }

  // Moves the run to a final state. Null if someone else did it first.
  async function close(runId, from, status, { refundAll = false, error = null } = {}) {
    for (;;) {
      const run = await runs.get(runId);
      if (!run || !from.includes(run.status)) return null;
      // A failed image keeps its charge: repeating an AI tool is free (RC8). While
      // the charge is on its way nobody knows if it was made, so all is asked back.
      const lost = refundAll
        ? run.needed
        : run.files.filter((f) => f.state === "failed" && f.mediaType === "video").reduce((sum, f) => sum + f.ops, 0);
      const refundOps = run.charged === null ? run.needed : Math.min(lost, run.charged);
      const change = {
        status, error, open: false, endedAt: now(), stage: null,
        refundOps, refundPending: refundOps > 0, refunded: run.charged === null ? 0 : refundOps,
      };
      if (status.startsWith("completed")) change.percent = 100;
      const closed = await runs.updateIfCharge(runId, run.status, run.charged, { $set: change });
      if (closed) return closed;
    }
  }

  async function afterClose(run, { announce = true } = {}) {
    if (run.status === "failed" || run.status === "cancelled") files.signalCancel(run);
    const settled = await deliverRefund(run);
    await removeFolder(settled);
    if (announce) notify.finished(settled.startedBy, summary(settled));
    return settled;
  }

  function summary(run) {
    const failed = run.status === "cancelled" ? [] : run.files
      .filter((file) => file.state === "failed")
      .map((file) => ({ imgId: String(file.imgId), name: file.name, code: file.code }));
    if (run.error) failed.unshift({ imgId: null, name: null, code: run.error });
    return {
      projectId: String(run.projectId), runId: String(run._id),
      status: run.status, stage: run.stage, percent: run.percent, refunded: run.refunded, failed,
    };
  }

  // The AI tools of this run stay paid (REQ-F3-COM-043). A cancelled run, or one that
  // failed to start or to save, never gets here, so its tools are paid again.
  async function settleAdvancedTools(runId) {
    const { projectId, chargedAdvancedTools } = await runs.get(runId);
    await projects.setChargedAdvancedTools(projectId, chargedAdvancedTools);
  }

  // The project was cleared: its AI tools have to be paid again
  async function forgetAdvancedTools(projectId) {
    await runs.update(await openId(projectId), ["finalizing"], { $set: { chargedAdvancedTools: 0 } });
    await projects.setChargedAdvancedTools(projectId, 0);
  }
  const openId = async (projectId) => (await runs.getOpen(projectId))?._id ?? null;

  // ------------------------------------------------------------------- saving

  const readyFiles = (run) => run.files.filter((file) => file.state === "ready");

  async function save(run, signal) {
    await storage.discardResults(run); // left by an earlier attempt
    const outputs = readyFiles(run).flatMap((file) => file.outputs.map((output) => ({ file, output })));
    // Extracted frames already have unique names, with the identifier of the video
    const names = uniqueNames(outputs.map(({ file, output }) => path.basename(output.type === "frames" ? String(file.imgId) : output.imageURI)));
    for (const [i, { file, output }] of outputs.entries()) {
      signal.throwIfAborted();
      await storage.saveResult(run, file, output, names[i], signal);
    }
    signal.throwIfAborted();
    // From here the new results replace the previous ones, in one update
    await projects.publishRun(run.ownerId, run.projectId, run.token, run.tools);
  }

  async function finish(run) {
    const key = String(run._id);
    if (saving.has(key)) return;
    saving.add(key);
    try {
      // Saving again would first delete what is already being shown
      const published = () => projects.isPublished(run.ownerId, run.projectId, run.token);
      let saved = await published();
      for (let attempt = 1; attempt <= saveAttempts && !saved; attempt++) {
        if (!(await projects.exists(run.ownerId, run.projectId))) break;
        if (attempt > 1) await new Promise((resolve) => setTimeout(resolve, saveRetryMs));
        try {
          await withDeadline((signal) => save(run, signal), saveTimeoutMs);
          saved = true;
        } catch (error) {
          log(run, "PROCESSING_INTERRUPTED", `saving results, attempt ${attempt}: ${error.message}`);
          saved = await published();
        }
      }

      // If the project was deleted meanwhile, the run ends normally, without results
      const failed = !saved && (await projects.exists(run.ownerId, run.projectId));
      if (!failed) await settleAdvancedTools(run._id);
      const partial = run.files.some((file) => file.state === "failed");
      const closed = failed
        ? await close(run._id, ["finalizing"], "failed", { refundAll: true, error: "PROCESSING_INTERRUPTED" })
        : await close(run._id, ["finalizing"], partial ? "completed_with_failures" : "completed");

      // The run is closed and will not come back here: the notice goes first
      if (closed) await afterClose(closed);
      if (failed || !(await projects.exists(run.ownerId, run.projectId)))
        await storage.discardResults(run).catch((error) => log(run, "PROCESSING_INTERRUPTED", `discarding results: ${error.message}`));
    } finally {
      saving.delete(key);
    }
  }

  // When no file is missing, the run is saved or fails
  async function advance(run) {
    if (!run || !WORKING.includes(run.status) || run.files.some((file) => file.state === "missing")) return;
    // The merge (T5) will start here, before anything is saved
    if (readyFiles(run).length > 0) {
      const finalizing = await runs.update(run._id, WORKING, { $set: { status: "finalizing", stage: null } });
      if (finalizing) background(finish(finalizing));
      return;
    }
    // Before closing: if it fails, the run is still open and this is repeated
    const before = await projects.getOne(run.ownerId, run.projectId);
    await settleAdvancedTools(run._id);
    const closed = await close(run._id, WORKING, "failed");
    if (closed) await afterClose(closed);
    // Cancelled in the same instant: nothing stays paid
    else if (before && (await runs.get(run._id))?.status === "cancelled")
      await projects.setChargedAdvancedTools(run.projectId, before.chargedAdvancedTools);
  }

  // -------------------------------------------------------------------- start

  function describeFiles(project, tools, aiOpsPerImage) {
    const imageChain = imageTools({ tools });
    return project.imgs.map((img) => {
      const video = isVideoMedia(img);
      return {
        imgId: img._id,
        name: path.basename(img.og_uri),
        mediaType: video ? "video" : "image",
        ops: video ? videoPipeline({ tools }, img._id).length : aiOpsPerImage,
        // As before, an image is left out when the pipeline only has video effects
        state: video || imageChain.length > 0 ? "missing" : "skipped",
      };
    });
  }

  const jobIdOf = (run, file, step) => `${run._id}-${file.imgId}-${step}`;

  function firstTask(run, file) {
    const jobId = jobIdOf(run, file, 0);
    const input = files.makeParent(files.inputUri(run, file));
    return { ...task(run, { ...file.toObject(), jobId, input }, 0), imgId: file.imgId };
  }

  // The message of one task: a video goes with its whole pipeline, an image with one tool
  function task(run, file, step) {
    if (file.mediaType === "video") {
      const output = files.makeParent(files.outputUri(run, file, 0, videoOutputName(file.name)));
      return {
        jobId: file.jobId, input: file.input, output, tool: "video",
        video: { run, file, tools: videoPipeline({ tools: run.tools }, file.imgId) },
      };
    }
    const tool = imageTools({ tools: run.tools })[step];
    const output = files.makeParent(files.outputUri(run, file, step, file.name));
    return { jobId: file.jobId, input: file.input, output, tool: tool.procedure, params: tool.params };
  }

  async function launch(registered, project, signal) {
    // Only an accepted request takes the next number of the project: the results of
    // the open run are published by that number, so a refused one must not move it
    const token = await projects.nextToken(registered.ownerId, registered.projectId);
    const run = await runs.update(registered._id, ["starting"], { $set: { token } });
    if (!run) throw new RunError("RUN_CANCELLED");

    if (run.needed > 0) {
      const { charged, day } = await quota.charge(run.startedBy, run.needed, String(run._id), signal);
      const updated = await runs.update(run._id, ["starting"], { $set: { charged, chargeDay: day } });
      if (!updated) throw new RunError("RUN_CANCELLED");
    } else {
      await runs.update(run._id, ["starting"], { $set: { charged: 0 } });
    }

    const jobs = [];
    for (const file of run.files.filter((f) => f.state === "missing")) {
      signal.throwIfAborted();
      const job = firstTask(run, file);
      const img = project.imgs.find((i) => String(i._id) === String(file.imgId));
      try {
        await storage.download(project, img, job.input, signal);
      } catch (error) {
        signal.throwIfAborted();
        throw isDiskFull(error) ? error : new RunError("SOURCE_UNAVAILABLE", `${file.name}: ${error.message}`);
      }
      jobs.push({ ...job, process: job });
    }

    // Every task is registered before the first one is sent: a fast worker must not
    // find an incomplete run
    const unsent = new Set(jobs.map((job) => job.jobId));
    try {
      await dispatchProcessBatch(jobs, {
        create: async (job) => {
          signal.throwIfAborted();
          if (!(await runs.registerJob(run._id, job))) throw new RunError("RUN_CANCELLED");
        },
        remove: async () => {},
        send: async (job) => {
          signal.throwIfAborted();
          await sendTask(job).catch((error) => {
            throw new RunError("PROCESSING_INTERRUPTED", `queue: ${error.message}`);
          });
          unsent.delete(job.jobId);
        },
      });
    } catch (error) {
      const left = await runs.markUnsent(run._id, [...unsent]);
      if (left) await removeFolder(left);
      throw error;
    }

    const processing = await runs.update(run._id, ["starting"], { $set: { status: "processing", lastActivityAt: now() } });
    if (!processing) throw new RunError("RUN_CANCELLED");
    return processing;
  }

  // The start failed: nothing stays charged, and the request itself gets the error
  async function abortStart(run, error) {
    const code = isDiskFull(error) ? "INSUFFICIENT_STORAGE" : START_STATUS[error.code] ? error.code : "PROCESSING_INTERRUPTED";
    if (code !== "RUN_CANCELLED") {
      log(run, code, error.message);
      const closed = await close(run._id, ["starting"], "failed", { refundAll: true, error: code });
      if (closed) await afterClose(closed, { announce: false });
      // Cancelled in the same instant: that is the answer
      else return fail(409, { code: "RUN_CANCELLED" });
    } else {
      // Tasks may have been written after the signal of the cancellation
      const cancelled = await runs.get(run._id);
      if (cancelled) {
        files.signalCancel(cancelled);
        await removeFolder(cancelled);
      }
    }
    return fail(START_STATUS[code], { code, ...(error.details && { details: error.details }) });
  }

  // Returns { status, body, version } for the HTTP answer
  const versionConflict = (project) =>
    fail(409, { message: "Project version conflict", serverVersion: project.version });

  async function start({ ownerId, projectId, startedBy, expectedVersion, aiOpsPerImage, chargedAdvancedTools, project }) {
    const tools = sorted(project.tools);
    const described = describeFiles(project, tools, aiOpsPerImage);
    if (!described.some((file) => file.state === "missing")) return fail(400, "The project has no files to process");

    // Known to be late: registering it, even for an instant, would refuse a valid request
    if (project.version !== expectedVersion) return versionConflict(project);

    const run = await runs.create({
      projectId, ownerId, startedBy, tools, files: described, chargedAdvancedTools,
      status: "starting", open: true, startedAt: now(), lastActivityAt: now(),
      needed: described.reduce((sum, file) => sum + file.ops, 0),
    });
    if (!run) return fail(409, { code: "PROJECT_BUSY" });

    const controller = new AbortController();
    starting.set(String(run._id), controller);
    try {
      return await startRegistered(run, project, expectedVersion, controller);
    } finally {
      starting.delete(String(run._id));
    }
  }

  async function startRegistered(run, project, expectedVersion, controller) {
    // Compared again, with the run already registered: a later change finds the run
    // and cancels it (RC6)
    const current = await projects.getOne(run.ownerId, run.projectId);
    if (current?.version !== expectedVersion) {
      await runs.discard(run._id);
      if (!current) return fail(404, "Project not found");
      return versionConflict(current);
    }

    try {
      const processing = await withDeadline((signal) => launch(run, project, signal), startTimeoutMs, controller);
      // Everything may have been answered while the last tasks were being sent. The run
      // has started: if this fails, maintain() repeats it.
      await advance(processing).catch((error) => log(run, "-", `could not advance: ${error.message}`));
      return { status: 201, body: { runId: String(run._id) }, version: current.version };
    } catch (error) {
      return { ...(await abortStart(run, error)), version: current.version };
    }
  }

  // ------------------------------------------------------------------- answers

  // Percentage of the run: every task has the same weight and 100 is only for the end
  async function updatePercent(run) {
    const parts = run.files.filter((file) => file.jobId);
    const total = parts.reduce((sum, file) => sum + (file.state === "missing" ? file.percent : 100), 0);
    const percent = Math.min(99, Math.floor(total / Math.max(1, parts.length)));
    return (await runs.update(run._id, CANCELLABLE, { $max: { percent } })) || run;
  }

  async function failFile(run, file, code, cause) {
    log(run, code, cause, file);
    return runs.updateFile(run._id, file.jobId, {
      $set: { "files.$.state": "failed", "files.$.code": code, lastActivityAt: now() },
    });
  }

  async function nextImageStep(run, file, output) {
    const step = file.step + 1;
    // A text result does not change the image: the next tool reads the same input
    const next = { ...file.toObject(), jobId: jobIdOf(run, file, step), input: output.type === "text" ? file.input : output.imageURI };
    const change = {
      $set: {
        "files.$.jobId": next.jobId, "files.$.step": step, "files.$.input": next.input, "files.$.waiting": true,
        "files.$.percent": Math.floor((100 * step) / imageTools({ tools: run.tools }).length),
        lastActivityAt: now(),
      },
    };
    if (output.type === "text") change.$push = { "files.$.outputs": output };
    // Sent before it is recorded, and with a fixed identifier: if the service stops
    // in between, the same answer comes back and repeats the same task
    await sendTask(task(run, next, step));
    return runs.updateFile(run._id, file.jobId, change);
  }

  // One answer of a task. Answers are handled one at a time.
  async function handleReply(reply) {
    const jobId = reply.correlationId;
    const run = await runs.getByJob(jobId);
    if (!run) return false;
    const file = run.files.find((f) => f.jobId === jobId);

    let updated = null;
    if (CANCELLABLE.includes(run.status) && file.state === "missing") {
      const { output } = reply;
      const isVideo = file.mediaType === "video";
      const isLast = isVideo || file.step + 1 >= imageTools({ tools: run.tools }).length;
      if (reply.status === "cancelled") {
        // Nobody cancelled this run: the task lost its folder
        updated = await failFile(run, file, "PROCESSING_INTERRUPTED", "the task was discarded");
      } else if (reply.status === "error") {
        updated = await failFile(run, file, toolErrorCode(reply.error, isVideo), reply.error?.message);
      } else if (!output?.imageURI || !files.isFilled(output.imageURI)) {
        updated = await failFile(run, file, "OUTPUT_CHECK_FAILED", `missing or empty file: ${output?.imageURI}`);
      } else if (isLast) {
        updated = await runs.updateFile(run._id, jobId, {
          $set: { "files.$.state": "ready", "files.$.percent": 100, lastActivityAt: now() },
          $push: { "files.$.outputs": output },
        });
      } else {
        updated = await nextImageStep(run, file, output);
      }
      if (updated) {
        updated = await updatePercent(updated);
        if (!isVideo) notify.imageProgress(run.startedBy, updated);
      }
    }

    // A file that moved to its next task has another identifier and is still waiting
    const answered = (await runs.markAnswered(run._id, jobId)) || updated || run;
    await advance(answered);
    await removeFolder(answered);
    return true;
  }

  // Sign that a video is being processed (DA-08). Renews the expiry.
  async function handleActivity({ jobId, percent, stage }) {
    const run = await runs.getByJob(jobId);
    if (!run) return;
    const updated = await runs.updateFile(run._id, jobId, {
      $set: { lastActivityAt: now(), stage: stage ?? null, processingStartedAt: run.processingStartedAt ?? now() },
      $max: { "files.$.percent": Math.min(99, Number(percent) || 0) },
    });
    if (updated) await updatePercent(updated);
  }

  // ------------------------------------------------------------- cancellation

  // Cancels the open run of a project. Returns the run it could not cancel because
  // it is saving its results, or null.
  async function cancelOpen(projectId) {
    const run = await runs.getOpen(projectId);
    if (!run) return { cancelled: false, finalizing: null };
    const closed = await close(run._id, CANCELLABLE, "cancelled", { refundAll: true });
    if (!closed) {
      const current = await runs.get(run._id);
      return { cancelled: false, finalizing: current?.status === "finalizing" ? current : null };
    }
    const starter = starting.get(String(run._id));
    starter?.abort(new RunError("RUN_CANCELLED"));
    // While it starts, the request of the run gets the answer
    await afterClose(closed, { announce: !starter });
    return { cancelled: true, finalizing: null };
  }

  async function cancel(projectId) {
    const { cancelled } = await cancelOpen(projectId);
    if (cancelled || !(await runs.getLatest(projectId))) return fail(204);
    return fail(409, { code: "RUN_FINISHED" });
  }

  // ------------------------------------------------------- expiry and restart

  async function expireIfIdle(run) {
    const limit = run.files.some((file) => file.mediaType === "video" && file.jobId) ? videoTimeoutMs : imageTimeoutMs;
    const idle = now() - run.lastActivityAt;
    if (idle < limit) return;
    const expired = await runs.expire(run, "PROCESSING_TIMEOUT", now());
    if (!expired) return;
    log(run, "PROCESSING_TIMEOUT", `no activity for ${Math.round(idle / MINUTE)} min`);
    files.signalCancel(expired); // stops what is left; late answers are ignored
    await advance(expired);
  }

  // A start that no request of this process is waiting for
  async function closeLostStart(run, cause) {
    if (starting.has(String(run._id))) return;
    log(run, "PROCESSING_INTERRUPTED", cause);
    const closed = await close(run._id, ["starting"], "failed", { refundAll: true, error: "PROCESSING_INTERRUPTED" });
    if (closed) await afterClose(closed);
  }

  // Every minute: expiry, and what a passing failure left halfway. A run that fails
  // again does not stop the others.
  async function maintain() {
    const each = async (filter, work) => {
      for (const run of await runs.find(filter)) {
        await work(run).catch((error) => log(run, "-", `maintenance: ${error.message}`));
      }
    };
    await each({ status: "starting", startedAt: { $lte: new Date(now() - startTimeoutMs) } },
      (run) => closeLostStart(run, "the start was lost"));
    await each({ status: { $in: WORKING } }, async (run) => {
      await expireIfIdle(run);
      await advance(run);
    });
    // finish() ignores the ones that are being saved
    await each({ status: "finalizing" }, async (run) => background(finish(run)));
    await each({ open: false, refundPending: true }, deliverRefund);
  }

  // Before reading answers: what the previous process left unfinished
  async function recover(startedAt = now()) {
    for (const run of await runs.find({ status: "starting" })) {
      await closeLostStart(run, "the projects service restarted during the start");
    }
    for (const run of await runs.find({ status: "finalizing" })) background(finish(run));
    for (const run of await runs.find({ status: { $in: WORKING } })) await advance(run);
    for (const run of await runs.find({ open: false, refundPending: true })) await deliverRefund(run);
    // Some answer never came: a task without its folder counts as cancelled
    for (const run of await runs.find({ open: false, hasFolder: true, endedAt: { $lt: startedAt } })) {
      files.remove(run);
      await runs.set(run._id, { hasFolder: false });
    }
  }

  // ------------------------------------------------------------------ queries

  // `project` has the same files and tools as its last run, which ended without
  // failures and whose results are still there
  async function nothingChanged(project, fingerprint) {
    const run = await runs.getLatest(project._id);
    const ids = (list) => list.map(String).sort().join();
    return Boolean(
      run && run.status === "completed" && project.committedToken === run.token &&
      fingerprint(run.tools) === fingerprint(project.tools) &&
      ids(run.files.map((file) => file.imgId)) === ids(project.imgs.map((img) => img._id)) &&
      (await storage.hasResults(run))
    );
  }

  async function latest(projectId, callerId) {
    const run = await runs.getLatest(projectId);
    if (!run) return { runId: null };
    const { projectId: _, ...view } = summary(run);
    return { ...view, startedByMe: run.startedBy === String(callerId) };
  }

  // Waits for the work left in the background
  async function idle() {
    while (pending.size > 0) await Promise.all(pending);
  }

  return { start, handleReply, handleActivity, cancel, cancelOpen, forgetAdvancedTools, maintain, recover, nothingChanged, latest, idle };
}

module.exports = { createRunManager };
