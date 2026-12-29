const { test } = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const h = require("../helpers");

const EDIT = "?mode=edit&view=carousel";
const video = (name, options) => h.makeVideo(name, { seconds: 2, ...options });
const convert = (params) => ({ procedure: "convert", params });
const saved = async (project) => (await project.get()).tools.find((tool) => tool.procedure === "convert")?.params;

// Container, codecs and lengths of a file, which must also decode without errors
function read(file) {
  const out = execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=format_name,duration:format_tags=major_brand:stream=codec_name", "-of", "json", file]);
  const { format, streams } = JSON.parse(out);
  assert.equal(execFileSync("ffmpeg", ["-v", "error", "-xerror", "-i", file, "-f", "null", "-"]).toString(), "");
  const container = format.format_name.includes("webm") ? "webm" : format.tags.major_brand.trim() === "qt" ? "mov" : "mp4";
  return { is: [container, ...streams.map((s) => s.codec_name)].join(" "), duration: Number(format.duration) };
}

async function openPage(t, account, project, query) {
  const page = await (await h.newBrowser(t, account)).open(project, query);
  page.setDefaultTimeout(10000);
  return page;
}
async function openConvert(page) {
  await page.getByRole("button", { name: "Converter formato" }).click();
  return page.getByRole("dialog", { name: "Converter formato" });
}
async function save(screen) {
  await screen.getByRole("button", { name: "Guardar" }).click();
  await screen.waitFor({ state: "hidden" });
}
// The rest of an address is its signature, which changes every second
const address = (url) => url.split("?")[0];
const rows = (screen) => screen.locator("tbody tr").evaluateAll((all) =>
  all.map((row) => [...row.cells].slice(0, 3).map((cell) => cell.textContent)));

test("TST-CONVERT-01, TST-CONVERT-04, TST-CONVERT-05: formats, modes, sizes, presets and the notice", async (t) => {
  const me = await h.newAccount();
  const mp4 = video("a.mp4");
  const mov = path.join(path.dirname(mp4), "b.mov");
  execFileSync("ffmpeg", ["-y", "-v", "error", "-i", mp4, "-c", "copy", mov]);
  const project = await h.newProject(me, [mp4, mov, h.makeImage("i.png")], []);
  const page = await openPage(t, me, project, "?mode=edit&view=grid");

  let screen = await openConvert(page);
  const format = screen.getByRole("group", { name: "Vídeos" }).getByLabel("Formato");
  const quality = screen.getByLabel("Qualidade");
  assert.deepEqual(await format.locator("option").allInnerTexts(), ["Não converter", "MP4", "MOV", "WebM"]);
  assert.deepEqual(await quality.locator("option").allInnerTexts(), ["Alta", "Média", "Baixa"]);
  assert.deepEqual([await format.inputValue(), await quality.inputValue()], ["mp4", "high"]);
  await screen.getByText("cópia sem perda").waitFor();
  assert.deepEqual(await rows(screen), [["a.mp4", "MP4 (H.264/AAC)", "sem alteração"], ["b.mov", "MOV (H.264/AAC)", "cópia sem perda"]]);
  assert.match(await screen.locator("tbody tr").first().innerText(), /\d MB$/);
  assert.equal(await screen.getByText(/A conversão conta 1 operação/).count(), 0);

  await screen.getByRole("button", { name: "Mobile" }).click();
  assert.deepEqual([await format.inputValue(), await quality.inputValue()], ["mp4", "low"]);
  await format.selectOption("webm");
  assert.deepEqual([await format.inputValue(), await quality.inputValue()], ["webm", "low"], "both can still be changed");
  await screen.getByRole("button", { name: "Web", exact: true }).click();
  assert.deepEqual([await format.inputValue(), await quality.inputValue()], ["mp4", "medium"]);
  await screen.getByText("a.mp4: Este vídeo já está neste formato. A conversão conta 1 operação.").waitFor();
  assert.equal(await screen.getByText(/A conversão conta 1 operação/).count(), 1);
  if (process.env.SHOTS) await page.screenshot({ path: path.join(process.env.SHOTS, "convert.png") });

  await format.selectOption("webm");
  await screen.getByRole("group", { name: "Imagens" }).getByLabel("Formato").selectOption("jpeg");
  await save(screen);
  assert.deepEqual(await saved(project), { video: { format: "webm", quality: "medium" }, image: { format: "jpeg" } });

  // Opens with what was saved. Without any choice there is nothing to save.
  screen = await openConvert(page);
  await format.selectOption({ label: "Não converter" });
  await save(screen);
  assert.deepEqual(await saved(project), { image: { format: "jpeg" } });
  screen = await openConvert(page);
  await screen.getByRole("group", { name: "Imagens" }).getByLabel("Formato").selectOption({ label: "Não converter" });
  assert.ok(await screen.getByRole("button", { name: "Guardar" }).isDisabled());
});

test("TST-CONVERT-02, TST-CONVERT-05, TST-CONVERT-06: an edited video, and the size of the estimate", async (t) => {
  const me = await h.newAccount();
  const project = await h.newProject(me, [video("a.mp4", { size: "1280x720" })], [h.BRIGHTNESS]);
  const page = await openPage(t, me, project, EDIT);
  const screen = await openConvert(page);
  await screen.getByText("a.mp4: Este vídeo já está neste formato. A conversão conta 1 operação.").waitFor();
  assert.deepEqual(await rows(screen), [["a.mp4", "MP4 (H.264/AAC)", "recodificação"]]);
  const params = { video: { format: "webm", quality: "medium" } };
  await screen.getByRole("group", { name: "Vídeos" }).getByLabel("Formato").selectOption("webm");
  await screen.getByLabel("Qualidade").selectOption("medium");
  await screen.getByText(/A conversão conta 1 operação/).waitFor({ state: "hidden" });
  const { data } = await h.api.post(`${project.url}/process/estimate`, { tools: [h.BRIGHTNESS, convert(params)] }, { headers: me.headers });
  const size = String(Math.round((data.videos[0].estimatedBytes / 1024 / 1024) * 10) / 10).replace(".", ",");
  await screen.getByRole("cell", { name: `${size} MB`, exact: true }).waitFor();
  assert.equal(await h.remaining(me), 5);
});

test("the screen works only with the keyboard", async (t) => {
  const me = await h.newAccount();
  const project = await h.newProject(me, [video("a.mp4"), h.makeImage("i.png")], []);
  const page = await openPage(t, me, project, EDIT);
  const focused = () => page.evaluate(() => document.activeElement.id || document.activeElement.textContent);
  const tabTo = async (name) => {
    for (let i = 0; i < 15 && (await focused()) !== name; i++) await page.keyboard.press("Tab");
    assert.equal(await focused(), name);
  };
  await page.getByRole("button", { name: "Converter formato" }).focus();
  await page.keyboard.press("Enter");
  const screen = page.getByRole("dialog", { name: "Converter formato" });
  await screen.waitFor();
  await tabTo("Mobile");
  await page.keyboard.press("Enter");
  await tabTo("convert-video-format");
  await page.keyboard.type("W");
  await tabTo("convert-quality");
  await page.keyboard.type("M");
  await tabTo("convert-image-format");
  await page.keyboard.type("J");
  await tabTo("Guardar");
  await page.keyboard.press("Enter");
  await screen.waitFor({ state: "hidden" });
  assert.deepEqual(await saved(project), { video: { format: "webm", quality: "medium" }, image: { format: "jpeg" } });
});

test("TST-CONVERT-10, TST-CONVERT-11: the MOV is seen through its copy and downloaded as MOV, also by a guest", async (t) => {
  const me = await h.newAccount();
  const project = await h.newProject(me, [video("a.mp4"), video("b.mp4")], [convert({ video: { format: "mov", quality: "high" } })]);
  const page = await openPage(t, me, project);
  await h.apply(page);
  await h.showsResults(page);
  assert.equal(await h.remaining(me), 3);
  const results = await project.results();
  assert.deepEqual(results.map((r) => r.name), ["a.mov", "b.mov"]);

  const check = async (view) => {
    await view.goto(view.url().replace(/mode=\w+/, "mode=results").replace(/view=\w+/, "view=carousel"));
    const player = view.locator("video").first();
    await player.waitFor();
    assert.equal(address(await player.getAttribute("src")), address(results[0].player_url));
    await player.evaluate(async (element) => {
      element.muted = true;
      element.playbackRate = 2;
      await element.play();
      if (!element.ended) await new Promise((resolve) => element.addEventListener("ended", resolve));
    });
    assert.ok(Math.abs(await player.evaluate((element) => element.currentTime) - 2) < 0.1);
    const download = view.waitForEvent("download");
    await player.click({ button: "right" });
    await view.getByRole("menuitem", { name: "Download" }).click();
    const file = await download;
    assert.equal(file.suggestedFilename(), "a_edited.mov");
    assert.equal(read(await file.path()).is, "mov h264 aac");
  };
  await check(page);

  const zipped = page.waitForEvent("download");
  await page.getByTitle("Download project").first().click();
  await page.getByRole("menuitem", { name: "Download results (ZIP)" }).click();
  const list = execFileSync("unzip", ["-Z1", await (await zipped).path()], { encoding: "utf8" });
  assert.deepEqual(list.trim().split("\n").filter((name) => !name.endsWith("/")).map((name) => path.basename(name)).sort(), ["a.mov", "b.mov"]);

  const { data: link } = await h.api.post(`${project.url}/share`, { permission: "read" }, { headers: await project.versioned() });
  const shareId = link.id ?? link.shareId;
  const other = await h.newAccount();
  const guest = await openPage(t, other, project, `?mode=edit&view=carousel&owner=${me.id}&share=${shareId}`);
  await check(guest);
  await guest.goto(`${process.env.BASE_URL.replace(/\/$/, "")}/share/${shareId}`);
  await guest.locator("video").first().waitFor();
  assert.equal(address(await guest.locator("video").first().getAttribute("src")), address(results[0].player_url));
});

test("one downloaded result has the extension of its format, once", async (t) => {
  const me = await h.newAccount();
  const project = await h.newProject(me, [video("a.mp4"), video("b.mov.mp4"), h.makeImage("c.png")],
    [h.BRIGHTNESS, convert({ video: { format: "webm", quality: "low" }, image: { format: "jpeg" } })]);
  assert.equal((await project.apply()).status, 201);
  await project.ended();
  const page = await openPage(t, me, project, "?mode=edit&view=grid");
  await page.goto(page.url().replace("mode=edit", "mode=results"));
  for (const [element, position, expected, codecs] of [["video", 0, "a_edited.webm", /vp9/], ["video", 1, "b_edited.webm", /vp9/], ["img", 0, "c_edited.jpg", /mjpeg/]]) {
    const download = page.waitForEvent("download");
    await page.locator(`div.group ${element}`).nth(position).click({ button: "right" });
    await page.getByRole("menuitem", { name: "Download" }).click();
    const file = await download;
    assert.equal(file.suggestedFilename(), expected);
    const codec = execFileSync("ffprobe", ["-v", "error", "-select_streams", "v", "-show_entries", "stream=codec_name", "-of", "csv=p=0", await file.path()], { encoding: "utf8" });
    assert.match(codec, codecs);
  }
});

test("TST-CONVERT-19, TST-CONVERT-20, TST-COM-01: an anonymous user converts images; a video is refused", async (t) => {
  const me = await h.newAccount({ anonymous: true });
  const file = path.join(path.dirname(video("folder.mp4")), "logo.png");
  execFileSync("ffmpeg", ["-y", "-v", "error", "-f", "lavfi", "-i", "color=red@0:s=64x64,format=rgba,drawbox=x=0:y=0:w=20:h=20:c=blue@1:t=fill:replace=1", "-frames:v", "1", file]);
  const project = await h.newProject(me, [file], []);
  const page = await openPage(t, me, project, EDIT);
  const screen = await openConvert(page);
  assert.equal(await screen.getByRole("group", { name: "Vídeos" }).count(), 0);
  await screen.getByRole("group", { name: "Imagens" }).getByLabel("Formato").selectOption("jpeg");
  await save(screen);
  const refused = await h.api.post(`${project.url}/process/estimate`, { tools: [convert({ video: { format: "mp4" } })] }, { headers: me.headers });
  assert.deepEqual([refused.status, refused.data.code], [403, "PROFILE_NOT_ALLOWED"]);
  await h.apply(page);
  await h.showsResults(page);
  const [result] = await project.results();
  assert.equal(result.name, "logo.jpg");
  const pixels = execFileSync("ffmpeg", ["-v", "error", "-i", await h.download(result.url), "-vf", "crop=8:8:50:50", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"]);
  assert.ok(Math.min(...pixels) >= 250, `${[...pixels]}`);
});

test("TST-CONVERT-12, TST-MERGE-30: 3 videos joined with a song, to WebM, with another video and an image", async (t) => {
  const me = await h.newAccount();
  const files = [1, 2, 3, 4].map((n) => video(`v${n}.mp4`));
  const project = await h.newProject(me, [...files, h.makeImage("i.png")], (all) => [
    { procedure: "merge", params: { order: all.slice(0, 3).map((v) => v._id) } },
    convert({ video: { format: "webm", quality: "high" } }),
  ]);
  const page = await openPage(t, me, project, "?mode=edit&view=grid");
  const screen = await openConvert(page);
  await screen.locator("tbody tr").nth(1).waitFor();
  assert.deepEqual(await rows(screen), [["Vídeo final", "—", "recodificação"], ["v4.mp4", "MP4 (H.264/AAC)", "recodificação"]]);
  await screen.getByRole("button", { name: "Cancelar" }).click();

  const song = path.join(path.dirname(files[0]), "song.mp3");
  execFileSync("ffmpeg", ["-y", "-v", "error", "-f", "lavfi", "-i", "sine=f=1000:r=48000", "-t", "10", song]);
  await page.getByRole("button", { name: "Gerir áudio" }).click();
  const audio = page.getByRole("dialog", { name: "Gerir áudio" });
  await audio.getByLabel("Substituir").check();
  await audio.getByLabel("Aplicar a").selectOption("final");
  const chooser = page.waitForEvent("filechooser");
  await audio.getByRole("button", { name: "Escolher" }).click();
  await (await chooser).setFiles(song);
  await audio.getByText("song.mp3").waitFor();
  await save(audio);

  await h.apply(page);
  await h.showsResults(page);
  // the merge, its sound, and one conversion for each of the two videos
  assert.equal(await h.remaining(me), 1);
  const results = await project.results();
  assert.deepEqual(results.map((r) => r.name), ["e2e-final.webm", "v4.webm", "i.png"]);
  const infos = [];
  for (const { url } of results.slice(0, 2)) infos.push(read(await h.download(url)));
  assert.deepEqual(infos.map((i) => i.is), ["webm vp9 opus", "webm vp9 opus"]);
  assert.ok(Math.abs(infos[0].duration - 6) < 0.2 && Math.abs(infos[1].duration - 2) < 0.1, JSON.stringify(infos));
});

test("TST-COM-31: a preset keeps the conversion", async (t) => {
  const me = await h.newAccount();
  const files = [video("p.mp4"), h.makeImage("p.png")];
  const params = { video: { format: "mov", quality: "low" }, image: { format: "webp" } };
  const source = await h.newProject(me, files, [h.BRIGHTNESS, convert(params)]);
  const target = await h.newProject(me, files, []);
  const browser = await h.newBrowser(t, me);
  let page = await browser.open(source);
  await page.getByRole("button", { name: "Conjuntos" }).click();
  await page.getByPlaceholder("Nome do conjunto").fill("mov");
  await page.getByRole("button", { name: "Guardar" }).first().click();
  await page.getByText("Conjunto guardado.").first().waitFor();
  page = await browser.open(target);
  await page.getByRole("button", { name: "Conjuntos" }).click();
  await page.getByRole("tab", { name: "Meus conjuntos" }).click();
  await page.getByRole("button", { name: "Aplicar" }).click();
  await page.getByText("Conjunto aplicado.").first().waitFor();
  assert.deepEqual(await saved(target), params);
});
