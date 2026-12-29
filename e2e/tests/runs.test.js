const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const { createHash } = require("node:crypto");
const h = require("../helpers");

test("two videos: the bar goes up and the results open by themselves", async (t) => {
  const me = await h.newAccount();
  const project = await h.newProject(me, [h.sample("sample_10s_720p.mp4"), h.sample("sample_6s.mov")], [h.BRIGHTNESS]);
  const page = await (await h.newBrowser(t, me)).open(project);
  await h.apply(page);
  const seen = [];
  while (!/mode=results/.test(page.url())) {
    const text = await h.percent(page).textContent({ timeout: 300 }).catch(() => null);
    if (text) seen.push(parseInt(text, 10));
    await h.sleep(40);
  }
  t.diagnostic(`percentages: ${[...new Set(seen)].join(" ")}`);
  assert.ok(seen.length > 0);
  assert.ok(!seen.includes(0), "0% is never shown");
  assert.deepEqual(seen, [...seen].sort((a, b) => a - b));
  assert.equal((await project.run()).status, "completed");
  assert.equal((await project.results()).length, 2);
});

test("images only", async (t) => {
  const me = await h.newAccount();
  const project = await h.newProject(me, [h.makeImage("a.png"), h.makeImage("b.png")], [
    h.BRIGHTNESS, { procedure: "border", params: { borderWidth: 10, r: 255, g: 0, b: 0 } },
  ]);
  const page = await (await h.newBrowser(t, me)).open(project);
  await h.apply(page);
  await h.showsResults(page);
  assert.equal((await project.results()).length, 2);
});

test("one video fails: the other result stays and the notice is shown once", async (t) => {
  const me = await h.newAccount();
  const project = await h.newProject(me, [h.sample("sample_10s_720p.mp4"), h.sample("sample_6s.mov")], (videos) => [
    h.BRIGHTNESS, { procedure: "trim", params: { imgId: videos[0]._id, start: 50, end: 60 } },
  ]);
  const page = await (await h.newBrowser(t, me)).open(project);
  await h.apply(page);
  const notice = page.getByRole("alertdialog");
  await notice.waitFor({ timeout: 40000 });
  assert.match(await notice.innerText(), /Terminou com falhas/);
  await page.reload();
  await notice.waitFor({ timeout: 15000 });
  await page.getByRole("button", { name: "Fechar" }).click();
  await page.reload();
  await page.getByRole("button", { name: /Apply|Edit/ }).first().waitFor();
  await h.sleep(2500);
  assert.equal(await notice.count(), 0);
  assert.equal((await project.results()).length, 1);
});

test("two tabs apply at the same time: one run, and it reaches its end", async (t) => {
  const me = await h.newAccount();
  const project = await h.newProject(me, [h.sample("sample_10s_720p.mp4"), h.sample("sample_6s.mov")], [h.BRIGHTNESS]);
  const browser = await h.newBrowser(t, me);
  const tabs = [await browser.open(project), await browser.open(project)];
  const answers = tabs.map((page) => page.waitForResponse(
    (r) => r.request().method() === "POST" && r.url().endsWith(`${project.id}/process`), { timeout: 40000 }));
  await Promise.all(tabs.map(h.apply));

  // More requests until the end, so that some arrive while the results are being saved
  const refused = {};
  for (let run = await project.run(); ; run = await project.run()) {
    if (run.runId && !["starting", "processing", "finalizing"].includes(run.status)) break;
    if (run.runId) {
      const { status, data } = await project.apply();
      if (status === 201) break; // the first run ended in between
      const key = `${run.status} ${status} ${data.code}`;
      refused[key] = (refused[key] ?? 0) + 1;
    }
    await h.sleep(50);
  }
  t.diagnostic(`refused: ${JSON.stringify(refused)}`);
  assert.deepEqual((await Promise.all(answers)).map((r) => r.status()).sort(), [201, 409]);
  assert.ok(Object.keys(refused).length > 0);
  assert.ok(Object.keys(refused).every((key) => key.endsWith("409 PROJECT_BUSY")));

  const last = await project.ended();
  assert.deepEqual([last.status, last.failed, last.refunded], ["completed", [], 0]);
  assert.equal((await project.results()).length, 2);
  // The refused tab follows the same run
  await Promise.all(tabs.map(h.showsResults));
});

test("opening a project in another tab does not stop the first one from applying", async (t) => {
  const me = await h.newAccount();
  const project = await h.newProject(me, [h.sample("sample_6s.mov")], [h.BRIGHTNESS]);
  const browser = await h.newBrowser(t, me);
  const first = await browser.open(project);
  await browser.open(project);
  await h.sleep(1000);
  await h.apply(first);
  await h.showsResults(first);
  assert.equal((await project.run()).status, "completed");
});

test("reload in the middle: no 0%, the bar goes on, and the run can be cancelled", async (t) => {
  const me = await h.newAccount();
  const project = await h.newProject(me, [h.makeVideo("long.mp4", { seconds: 50, size: "1920x1080" })], [h.BRIGHTNESS]);
  const page = await (await h.newBrowser(t, me)).open(project);
  await h.apply(page);
  const before = parseInt(await h.percent(page).textContent({ timeout: 20000 }), 10);
  await h.sleep(1500);

  await page.reload();
  await h.processing(page).waitFor({ timeout: 15000 });
  const first = { text: await h.processing(page).innerText(), number: await h.percent(page).count() };
  const after = parseInt(await h.percent(page).textContent({ timeout: 10000 }), 10);
  t.diagnostic(`before ${before}%, on reload ${JSON.stringify(first)}, then ${after}%`);
  assert.ok(after >= before && after > 0);

  await page.getByRole("button", { name: "Cancelar a execução" }).click();
  await page.getByText("As operações foram devolvidas.").first().waitFor({ timeout: 15000 });
  const last = await project.run();
  assert.deepEqual([last.status, last.refunded], ["cancelled", 1]);
});

for (const [name, sound] of [["shorter", 3], ["longer", 12]]) {
  test(`a video whose sound is ${name} than the picture keeps the whole picture`, async (t) => {
    const me = await h.newAccount();
    const project = await h.newProject(me, [h.makeVideo(`${name}.mp4`, { seconds: 8, sound })], [h.BRIGHTNESS]);
    const page = await (await h.newBrowser(t, me)).open(project);
    await h.apply(page);
    await h.showsResults(page);
    const [result] = await project.results();
    const seconds = await page.locator("video").first().evaluate((video) => new Promise((resolve) => {
      if (video.duration) resolve(video.duration);
      else video.addEventListener("loadedmetadata", () => resolve(video.duration));
    }));
    const { video, audio } = await h.lengths(result.url);
    t.diagnostic(`player ${seconds} s, picture ${video} s, sound ${audio} s`);
    for (const value of [seconds, video, audio]) assert.ok(Math.abs(value - 8) <= 0.1, String(value));
  });
}

test("TST-COM-18: the originals stay the same after each of the three tools", async () => {
  const sum = (file) => createHash("sha256").update(fs.readFileSync(file)).digest("hex");
  const files = [1, 2].map((n) => h.makeVideo(`o${n}.mp4`, { seconds: 10, size: "1280x720" }));
  const before = files.map(sum);
  const project = await h.newProject(await h.newAccount(), files, []);
  const originals = async () => {
    const sums = [];
    for (const { url } of (await project.get()).imgs) sums.push(sum(await h.download(url)));
    return sums;
  };
  assert.deepEqual(await originals(), before);

  const { imgs } = await project.get();
  for (const [tool, results] of [
    [{ procedure: "merge", params: { order: imgs.map((video) => video._id) } }, 1],
    [{ procedure: "audio_remove", params: { target: "each" } }, 2],
    [{ procedure: "convert", params: { video: { format: "webm", quality: "medium" } } }, 2],
  ]) {
    await h.api.post(`${project.url}/clear`, {}, { headers: await project.versioned() });
    assert.equal((await h.api.post(`${project.url}/tool`, tool, { headers: await project.versioned() })).status, 201);
    assert.equal((await project.apply()).status, 201);
    assert.equal((await project.ended()).status, "completed", tool.procedure);
    assert.equal((await project.results()).length, results);
    assert.deepEqual(await originals(), before, tool.procedure);
  }
});
