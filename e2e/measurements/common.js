// Test files, accounts and containers of the measurements
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const h = require("../helpers");

const DATA = process.env.DATA ?? fs.mkdtempSync(path.join(os.tmpdir(), "picturas-data-"));
const RUNS = Number(process.env.RUNS ?? 20);

const container = (service) => `${process.env.COMPOSE_PROJECT_NAME ?? "picturas"}-${service}-1`;
const docker = (...args) => execFileSync("docker", args, { maxBuffer: 1e8 }).toString().trim();

// The commands of docs/F3-testes.md, section 2
const picture = (seconds, size = "1920x1080", rate = 30) =>
  ["-f", "lavfi", "-i", `testsrc2=s=${size}:r=${rate}`, "-f", "lavfi", "-i", "sine=f=440:r=48000", "-t", seconds];
const H264 = ["-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-ac", "2"];

function file(name, args) {
  const target = path.join(DATA, name);
  if (!fs.existsSync(target)) execFileSync("ffmpeg", ["-y", "-v", "error", ...args.map(String), target]);
  return target;
}

// The same video with exactly `bytes`: an empty box that players ignore goes at the end
function padded(source, name, bytes) {
  const target = path.join(DATA, name);
  const content = fs.readFileSync(source);
  const box = Buffer.alloc(bytes - content.length);
  box.writeUInt32BE(box.length, 0);
  box.write("free", 4);
  fs.writeFileSync(target, Buffer.concat([content, box]));
  return target;
}

const copies = (source, count) => Array.from({ length: count }, (_, i) => {
  const target = path.join(DATA, `${path.parse(source).name}-${i + 1}${path.extname(source)}`);
  fs.copyFileSync(source, target);
  return target;
});

const data = {
  d02: () => file("d02.mp4", [...picture(20), ...H264]),
  d03: () => file("d03.mp4", [...picture(60), ...H264]),
  d07: () => file("d07.webm", [...picture(59.9), "-c:v", "libvpx-vp9", "-pix_fmt", "yuv420p", "-c:a", "libopus"]),
  d13: () => padded(file("d13-video.mp4", [...picture(20), ...H264, "-b:v", "20M"]), "d13.mp4", 50 * 1024 * 1024),
  d24: () => file("d24.mp4", [...picture(600), ...H264]),
};

const merge = (videos) => ({ procedure: "merge", params: { order: videos.map((video) => video._id) } });

async function run(project) {
  const answer = await project.apply();
  if (answer.status !== 201) throw new Error(`${answer.status} ${JSON.stringify(answer.data)}`);
  const last = await project.ended(1800000);
  if (last.status !== "completed") throw new Error(JSON.stringify(last));
}

// Seconds of each run of a project: from the first sign of the worker, and from the request
function times(project) {
  const query = `db.runs.find({ projectId: ObjectId("${project.id}") }).sort({ _id: 1 }).forEach((r) => print(
    (r.endedAt - r.processingStartedAt) / 1000, (r.endedAt - r.startedAt) / 1000))`;
  const lines = docker("exec", container("projects_mongoDB"), "mongo", "project", "--quiet", "--port", "27018", "--eval", query);
  return lines.split("\n").map((line) => line.split(" ").map(Number)).map(([processing, total]) => ({ processing, total }));
}

const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};

// One browser for the script, closed at the end
async function withPage(account, project, act) {
  const after = [];
  try {
    const page = await (await h.newBrowser({ after: (end) => after.push(end) }, account)).open(project);
    return await act(page);
  } finally {
    for (const end of after) await end();
  }
}

const main = (act) => act().then(() => process.exit(0), (error) => { console.error(error); process.exit(1); });

module.exports = { ...h, DATA, RUNS, container, docker, file, picture, H264, padded, copies, data, merge, run, times, median, withPage, main };
