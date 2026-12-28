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

module.exports = { resolve, inputUri, outputUri, makeParent, signalCancel, isFilled, remove };
