// Each run works in its own folder of the shared volume, so what is left of one run
// cannot touch another. The folder also carries the cancellation signal (DA-07).
const fs = require("fs");
const path = require("path");

const appRoot = path.resolve(__dirname, "..");
const resolve = (uri) => path.resolve(appRoot, uri);

const runFolder = (run) => `./images/users/${run.ownerId}/projects/${run.projectId}/runs/${run._id}`;
const inputUri = (run, file) => `${runFolder(run)}/src/${file.imgId}/${file.name}`;
// Each step of an image writes its own file: a repeated step gives the same result
const outputUri = (run, file, step, name) => `${runFolder(run)}/out/${file.imgId}/${step}/${name}`;

// One copy for the run, even when several videos use the same audio
const audioUri = (run, audioId) => `${runFolder(run)}/src/audio/${audioId}`;

const finalUri = (run) => `${runFolder(run)}/out/final/${run.final.name}`;

function makeParent(uri) {
  fs.mkdirSync(path.dirname(resolve(uri)), { recursive: true });
  return uri;
}

function signalCancel(run) {
  const folder = resolve(runFolder(run));
  if (fs.existsSync(folder)) fs.writeFileSync(path.join(folder, "cancel"), "");
}

function isFilled(uri) {
  const stat = fs.statSync(resolve(uri), { throwIfNoEntry: false });
  return Boolean(stat && (stat.isDirectory() || stat.size > 0));
}

const remove = (run) => fs.rmSync(resolve(runFolder(run)), { recursive: true, force: true });

// Free space of the shared volume, in bytes
async function freeBytes() {
  const folder = resolve("./images");
  fs.mkdirSync(folder, { recursive: true });
  const { bavail, bsize } = await fs.promises.statfs(folder);
  return bavail * bsize;
}

module.exports = { resolve, inputUri, outputUri, audioUri, finalUri, freeBytes, makeParent, signalCancel, isFilled, remove };
