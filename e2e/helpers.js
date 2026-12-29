// Accounts, projects and pages for the browser tests. Everything goes through the
// address of the application, as a user would do.
process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0"; // self-signed certificate
process.removeAllListeners("warning");

const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { execFileSync } = require("node:child_process");
const axios = require("axios");
const FormData = require("form-data");
const { chromium } = require("playwright-core");

const BASE = process.env.BASE_URL?.replace(/\/$/, "");
// No default: the tests create accounts and projects in the application they are given
if (!BASE) throw new Error("Set BASE_URL, e.g. BASE_URL=https://localhost:8080");

const SAMPLES = path.join(__dirname, "../samples/video");
const BRIGHTNESS = { procedure: "brightness", params: { brightness: 1.3 } };
const OPEN = ["starting", "processing", "merging", "finalizing"];

// What a message of the screen must never have (TST-COM-28)
const INTERNAL = /ffmpeg|ffprobe|\/app\/|\/tmp\/|images\/users|rabbitmq|mongo|seaweed|video_tool|ECONN|Traceback|\w+\.(js|py)\b|[A-Z]{4,}_[A-Z]{4,}/;

const api = axios.create({ baseURL: `${BASE}/api-gateway/`, validateStatus: () => true });
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const sample = (name) => path.join(SAMPLES, name);

function check(response, what) {
  if (response.status >= 300) throw new Error(`${what}: ${response.status} ${JSON.stringify(response.data)}`);
  return response.data;
}

let created;
const folder = () => (created ??= fs.mkdtempSync(path.join(os.tmpdir(), "picturas-e2e-")));

// Test video made with ffmpeg; `sound` is its length in seconds, 0 for none
function makeVideo(name, { seconds, sound = seconds, size = "640x360", rate = 30 }) {
  const target = path.join(folder(), name);
  execFileSync("ffmpeg", [
    "-y", "-v", "error", "-f", "lavfi", "-i", `testsrc2=size=${size}:rate=${rate}:duration=${seconds}`,
    ...(sound ? ["-f", "lavfi", "-i", `sine=frequency=440:duration=${sound}`, "-c:a", "aac"] : []),
    "-c:v", "libx264", "-preset", "veryfast", "-pix_fmt", "yuv420p", target,
  ]);
  return target;
}

function makeImage(name) {
  const target = path.join(folder(), name);
  execFileSync("ffmpeg", ["-y", "-v", "error", "-f", "lavfi", "-i", "testsrc=size=320x240", "-frames:v", "1", target]);
  return target;
}

// A result as a file, as ffmpeg does not accept the certificate
async function download(url) {
  const { data } = await axios.get(url, { responseType: "arraybuffer" });
  const file = path.join(folder(), "result");
  fs.writeFileSync(file, data);
  return file;
}

// Length in seconds of each stream of a result
async function lengths(url) {
  const file = await download(url);
  const out = execFileSync("ffprobe", ["-v", "error", "-show_entries", "stream=codec_type,duration", "-of", "json", file]);
  return Object.fromEntries(JSON.parse(out).streams.map((s) => [s.codec_type, Number(s.duration)]));
}

// A new free account, with 5 operations a day, or one of another profile
async function newAccount({ anonymous, type = "free" } = {}) {
  const id = `${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
  const { user, jwt } = check(await api.post("users/", anonymous ? { type: "anonymous" } : {
    name: "e2e test", email: `e2e-${id}@example.test`, password: "Test1234!", type,
  }), "register");
  const token = jwt?.token ?? jwt;
  return { id: user._id, user, token, headers: { Authorization: `Bearer ${token}` } };
}

// Operations left today
async function remaining({ id, headers }) {
  return check(await api.get(`users/${id}`, { headers }), "read the user").remaining_operations;
}

async function newProject(account, files, tools) {
  const { headers } = account;
  const { _id: id } = check(await api.post(`projects/${account.id}`, { name: "e2e" }, { headers }), "project");
  const url = `projects/${account.id}/${id}`;
  const get = async () => check(await api.get(url, { headers }), "read the project");
  const versioned = async () => ({ ...headers, "X-Project-Version": String((await get()).version) });

  for (const file of files) {
    const video = /\.(mp4|mov|webm)$/.test(file);
    const data = new FormData();
    data.append(video ? "video" : "image", fs.createReadStream(file), path.basename(file));
    check(await api.post(`${url}/${video ? "video" : "img"}`, data, {
      headers: { ...(await versioned()), ...data.getHeaders() }, maxBodyLength: Infinity,
    }), `upload ${file}`);
  }
  const { imgs } = await get();
  for (const tool of typeof tools === "function" ? tools(imgs) : tools) {
    check(await api.post(`${url}/tool`, tool, { headers: await versioned() }), "tool");
  }

  const run = async () => check(await api.get(`${url}/process/run`, { headers }), "read the run");
  return {
    id, url, get, run, versioned,
    apply: async () => api.post(`${url}/process`, { runnerUserId: account.id }, { headers: await versioned() }),
    results: async () => check(await api.get(`${url}/process/url`, { headers }), "results").imgs,
    async ended(ms = 60000) {
      for (const limit = Date.now() + ms; Date.now() < limit; await sleep(250)) {
        const last = await run();
        if (last && !OPEN.includes(last.status)) return last;
      }
      throw new Error(`the run did not end: ${JSON.stringify(await run())}`);
    },
  };
}

// A browser with the session of the account. Closed at the end of the test.
async function newBrowser(t, account) {
  const browser = await chromium.launch({ executablePath: process.env.CHROME });
  t.after(() => browser.close());
  const context = await browser.newContext({ ignoreHTTPSErrors: true, viewport: { width: 1300, height: 850 } });
  await context.addInitScript((session) => {
    if (!localStorage.getItem("session")) localStorage.setItem("session", session);
  }, JSON.stringify({ user: account.user, token: account.token }));
  return {
    context,
    async open(project, query = "") {
      const page = await context.newPage();
      await page.goto(`${BASE}/dashboard/${project.id}${query}`);
      await page.getByRole("button", { name: "Apply" }).waitFor({ timeout: 20000 });
      return page;
    },
  };
}

// Apply, and confirm the number of operations
async function apply(page) {
  await page.getByRole("button", { name: "Apply" }).click();
  const question = page.getByRole("alertdialog").filter({ hasText: "Aplicar as ferramentas?" });
  await question.getByRole("button", { name: "Aplicar" }).click();
  await question.waitFor({ state: "hidden" });
}
const processing = (page) => page.getByRole("heading", { name: "A processar" });
const percent = (page) => page.locator("span", { hasText: /^\d+%$/ }).first();
const showsResults = (page) => page.waitForURL(/mode=results/, { timeout: 60000 });

module.exports = {
  api, sleep, sample, makeVideo, makeImage, download, lengths, newAccount, remaining, newProject, newBrowser,
  apply, processing, percent, showsResults, BRIGHTNESS, INTERNAL,
};
