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
const { deleteResultFiles } = require("./resultFiles");
const { send_msg_tool, send_msg_video, send_msg_client, send_msg_run_finished } = require("./project_msg");
const { createRunManager } = require("./runManager");
const { copyAudio } = require("./audioFiles");
const { allowCopy, audioOf, finalAudio, audioField, videoConversion, hasF3 } = require("./toolRules");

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
    let playerKey = null;
    try {
      // Goes with the MOV of the same result, under a key of its own
      if (output.playerURI) playerKey = await upload(files.resolve(output.playerURI), path.basename(output.playerURI));
      await create({
        type: output.type, file_name: name, img_key: key, player_key: playerKey, img_id: file?.imgId ?? null,
        project_id: projectId, user_id: ownerId, token,
      });
    } catch (error) {
      for (const stored of [key, playerKey].filter(Boolean)) await removeImage(stored).catch(() => {});
      throw error;
    }
  },

  async discardResults({ ownerId, projectId, token }) {
    for (const result of await Result.getAllByToken(ownerId, projectId, token)) {
      await deleteResultFiles(result)
        .catch((error) => console.error("[RUN] could not delete a stored result:", error.message));
    }
    await Result.deleteByToken(ownerId, projectId, token);
  },

  hasResults: async ({ ownerId, projectId, token }) =>
    (await Result.getAllByToken(ownerId, projectId, token)).length > 0,
};

// How a result is written. `convert` tells the worker that the user chose it: the medium
// MP4 is also what the base writes, but then nothing changes in how it is made.
const written = (tools) => {
  const chosen = videoConversion(tools);
  return chosen ? { ...chosen, convert: true } : { format: "mp4", quality: "medium" };
};

// Resolves when RabbitMQ has the task
function sendTask({ jobId, input, output: uri, tool, params, video, merge }) {
  if (merge) {
    const { run, inputs } = merge;
    const uriOf = (id) => files.audioUri(run, id);
    return send_msg_video(jobId, {
      mode: "merge", runId: String(run._id), jobId, inputs, ...audioField(finalAudio(run.tools), uriOf),
      output: { ...written(run.tools), allowCopy: false, uri },
      progress: { user: run.startedBy, projectId: String(run.projectId), imgId: null },
    });
  }
  if (!video) return send_msg_tool(jobId, new Date().toISOString(), input, uri, tool, params);
  const { run, file, tools } = video;
  const imgId = String(file.imgId);
  const audio = audioField(audioOf(run.tools, { _id: imgId }), (id) => files.audioUri(run, id));
  const extracts = audio.audio?.mode === "extract";
  // What the merge will read is almost lossless: only the final video is compressed (DA-04)
  const output = extracts ? { format: "m4a" } : file.inList ? { format: "mp4", intermediate: true } : written(run.tools);
  return send_msg_video(jobId, {
    mode: "effects", runId: String(run._id), jobId, imgId, input, tools, ...audio, preview: false,
    output: { ...output, allowCopy: file.inList || extracts ? hasF3(run.tools) : allowCopy(run.tools), uri },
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
