const { delete_image, get_image_public_url } = require("./imageStorage");

// Every stored file of a result: a MOV also has the MP4 that the player shows
const keysOf = (result) => [result.img_key, result.player_key].filter(Boolean);

// Tries to delete them all, and then fails if one was left
async function deleteResultFiles(result) {
  const tried = await Promise.allSettled(
    keysOf(result).map((key) => delete_image(result.user_id, result.project_id, "out", key)));
  const failed = tried.find((attempt) => attempt.status === "rejected");
  if (failed) throw failed.reason;
}

async function deletePlayerCopies(results) {
  for (const { user_id, project_id, player_key: key } of results.filter((result) => result.player_key)) {
    await delete_image(user_id, project_id, "out", key)
      .catch((error) => console.error(`Error deleting out/${key}:`, error.message));
  }
}

const urlOf = async (result, key) =>
  (await get_image_public_url(result.user_id, result.project_id, "out", key)).data.url;

// `player_url` is only for the player: downloads always use `url` (REQ-F3-CONVERT-011)
async function resultUrls(result) {
  return {
    url: await urlOf(result, result.img_key),
    ...(result.player_key && { player_url: await urlOf(result, result.player_key) }),
  };
}

module.exports = { deleteResultFiles, deletePlayerCopies, resultUrls };
