// The run manager of this service, with the real database, queue and storage.
const fs = require("fs");
const path = require("path");
const axios = require("axios");
const FormData = require("form-data");
const mime = require("mime-types");
const { pipeline } = require("stream/promises");

const runs = require("../controllers/run");
const projects = require("../controllers/project");
const Result = require("../controllers/result");
const quota = require("./quota");
const files = require("./runFiles");
const { get_image_internal_url, post_image, delete_image } = require("./imageStorage");
const { persistFrameResults } = require("./frameResults");
const { send_msg_tool, send_msg_video, send_msg_client, send_msg_run_finished } = require("./project_msg");
const { createRunManager } = require("./runManager");
const { copyAudio } = require("./audioFiles");
const { allowCopy, audioOf, finalAudio } = require("./toolRules");

const MINUTE = 60 * 1000;
const minutes = (name, fallback) => Number(process.env[name] || fallback) * MINUTE;

const storage = {
  async download(project, img, target, signal) {
    const { data } = await get_image_internal_url(project.user_id, project._id, "src", img.og_img_key);
    const response = await axios.get(data.url, { responseType: "stream", signal });
    await pipeline(response.data, fs.createWriteStream(files.resolve(target)), { signal });
  },

  copyAudio,

  // Without `file`, it is the final video of a merge
  async saveResult(run, file, output, name, signal) {
    const { ownerId, projectId, token } = run;
    const upload = async (source, filename) => {
      signal.throwIfAborted();
      const data = new FormData();
      data.append("file", fs.createReadStream(source), { filename, contentType: mime.lookup(filename) || "application/octet-stream" });
      const response = await post_image(ownerId, projectId, "out", data, signal);
      return response.data.data.imageKey.split("/").pop();
    };
    // An attempt that is over must not add results to the next one
    const create = (result) => {
      signal.throwIfAborted();
      return Result.create(result);
    };
    const removeImage = (key) => delete_image(ownerId, projectId, "out", key);

    if (output.type === "frames") {
      await persistFrameResults(
        output,
        { img_id: file.imgId, project_id: projectId, user_id: ownerId, token, new_img_uri: files.outputUri(run, file, 0, file.name) },
        { upload, create, removeImage, removeResult: (id) => Result.deleteById(ownerId, projectId, id) }
      );
      return;
    }
    const key = await upload(files.resolve(output.imageURI), name);
    try {
      await create({
        type: output.type, file_name: name, img_key: key, img_id: file?.imgId ?? null,
        project_id: projectId, user_id: ownerId, token,
      });
    } catch (error) {
      await removeImage(key).catch(() => {});
      throw error;
    }
  },

  async discardResults({ ownerId, projectId, token }) {
    for (const result of await Result.getAllByToken(ownerId, projectId, token)) {
      await delete_image(ownerId, projectId, "out", result.img_key)
        .catch((error) => console.error("[RUN] could not delete a stored result:", error.message));
    }
    await Result.deleteByToken(ownerId, projectId, token);
  },

  hasResults: async ({ ownerId, projectId, token }) =>
    (await Result.getAllByToken(ownerId, projectId, token)).length > 0,
};

// What the worker does to the sound: nothing at all without an audio tool
function audioField(run, tool) {
  if (!tool) return {};
  const mode = tool.procedure.replace("audio_", "");
  return { audio: { mode, ...(mode === "replace" && { uri: files.audioUri(run, tool.params.audioId) }) } };
}

// Resolves when RabbitMQ has the task
function sendTask({ jobId, input, output, tool, params, video, merge }) {
  if (merge) {
    const { run, inputs } = merge;
    return send_msg_video(jobId, {
      mode: "merge", runId: String(run._id), jobId, inputs, ...audioField(run, finalAudio(run.tools)),
      output: { format: "mp4", quality: "medium", allowCopy: false, uri: output },
      progress: { user: run.startedBy, projectId: String(run.projectId), imgId: null },
    });
  }
  if (!video) return send_msg_tool(jobId, new Date().toISOString(), input, output, tool, params);
  const { run, file, tools } = video;
  const imgId = String(file.imgId);
  const audio = audioField(run, audioOf(run.tools, { _id: imgId }));
  const extracts = audio.audio?.mode === "extract";
  return send_msg_video(jobId, {
    mode: "effects", runId: String(run._id), jobId, imgId, input, tools, ...audio, preview: false,
    output: {
      format: extracts ? "m4a" : "mp4", allowCopy: allowCopy(run.tools), uri: output,
      // What the merge will read is almost lossless: only the final video is compressed (DA-04)
      ...(file.inList ? { intermediate: true } : !extracts && { quality: "medium" }),
    },
    progress: { user: run.startedBy, projectId: String(run.projectId), imgId },
  });
}

module.exports = createRunManager({
  runs, projects, quota, storage, files, sendTask,
  notify: { finished: send_msg_run_finished, imageProgress: send_msg_client },
  startTimeoutMs: minutes("RUN_START_TIMEOUT_MIN", 10),
  videoTimeoutMs: minutes("RUN_VIDEO_TIMEOUT_MIN", 360),
  imageTimeoutMs: minutes("RUN_IMAGE_TIMEOUT_MIN", 30),
  saveAttempts: Number(process.env.RUN_SAVE_ATTEMPTS || 3),
  saveTimeoutMs: minutes("RUN_SAVE_TIMEOUT_MIN", 10),
});
