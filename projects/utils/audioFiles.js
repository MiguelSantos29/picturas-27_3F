// Life of the replacement audio in the storage (DA-09, REQ-F3-AUDIO-028, 029). A file
// that no tool uses is first marked in the project, together with the change of the
// tools, and then deleted: if that fails, or the service stops, the mark stays.
const fs = require("fs");
const path = require("path");
const axios = require("axios");
const { pipeline } = require("stream/promises");
const Project = require("../controllers/project");
const { get_image_internal_url, delete_image } = require("./imageStorage");

const copying = new Map(); // audioId -> copies being made of it

// Copies an audio of the project to `target`. Meanwhile the original is not deleted.
async function copyAudio(project, audioId, target, signal) {
  const id = String(audioId);
  const audio = project.audios.find((a) => String(a._id) === id);
  if (!audio) throw new Error(`the audio ${id} no longer exists`);
  const copy = (async () => {
    const { data } = await get_image_internal_url(project.user_id, project._id, "audio", audio.key);
    const response = await axios.get(data.url, { responseType: "stream", signal });
    await pipeline(response.data, fs.createWriteStream(path.resolve(__dirname, "..", target)), { signal });
  })();
  const copies = copying.get(id) ?? new Set();
  copying.set(id, copies.add(copy));
  try {
    await copy;
  } finally {
    copies.delete(copy);
    if (copies.size === 0) copying.delete(id);
  }
}

async function removeAudios({ user_id, _id }, audios) {
  const remove = async (audio) => {
    try {
      await delete_image(user_id, _id, "audio", audio.key);
      await Project.removeAudio(_id, audio._id);
    } catch (error) {
      console.error(`[AUDIO] project=${_id} audio=${audio._id} will be deleted later:`, error.message);
    }
  };
  await Promise.all(audios.map((audio) => {
    const copies = copying.get(String(audio._id));
    if (!copies) return remove(audio);
    // The request does not wait for the copy
    Promise.allSettled([...copies]).then(() => remove(audio));
    return null;
  }));
}

const removeDiscarded = (project) => removeAudios(project, project.audios.filter((audio) => audio.discarded));

// With the project itself: also what was never used
const removeAll = (project) => removeAudios(project, project.audios);

// What an earlier attempt could not delete
async function retryDiscarded() {
  for (const project of await Project.withDiscardedAudios()) await removeDiscarded(project);
}

module.exports = { copyAudio, removeDiscarded, removeAll, retryDiscarded };
