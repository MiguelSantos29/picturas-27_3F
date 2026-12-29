const { test } = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs");
const path = require("node:path");
const h = require("../helpers");

const EDIT = "?mode=edit&view=carousel";
const video = (name, options) => h.makeVideo(name, { seconds: 2, ...options });

function makeSound(name, seconds = 5, frequency = 1000) {
  const file = path.join(path.dirname(video("folder.mp4")), name);
  execFileSync("ffmpeg", ["-y", "-v", "error", "-f", "lavfi", "-i", `sine=f=${frequency}:r=48000`, "-t", seconds, file]);
  return file;
}
const tools = async (project) =>
  (await project.get()).tools.map(({ procedure, params: { audioId, ...params } }) => ({ procedure, params, file: !!audioId }));
const audioOf = (params, procedure = "audio_remove") => ({ procedure, params });

async function openAudio(page) {
  await page.getByRole("button", { name: "Gerir áudio" }).click();
  return page.getByRole("dialog", { name: "Gerir áudio" });
}
async function save(screen) {
  await screen.getByRole("button", { name: "Guardar" }).click();
  await screen.waitFor({ state: "hidden" });
}
async function choose(page, screen, file) {
  const chooser = page.waitForEvent("filechooser");
  await screen.getByRole("button", { name: "Escolher" }).click();
  await (await chooser).setFiles(file);
}
// A missing element fails sooner than with the 30 s of Playwright
async function openPage(t, account, project, query) {
  const page = await (await h.newBrowser(t, account)).open(project, query);
  page.setDefaultTimeout(10000);
  return page;
}
const notice = (page, text) => page.getByText(text, { exact: true }).first().waitFor({ timeout: 10000 });

test("TST-AUDIO-01, TST-AUDIO-02, TST-AUDIO-03: modes, targets and the video without sound", async (t) => {
  const me = await h.newAccount();
  const project = await h.newProject(me, [video("v1.mp4"), video("v2.mp4", { sound: 0 })], []);
  const [v1] = (await project.get()).imgs;
  const page = await openPage(t, me, project, "?mode=edit&view=grid");

  let screen = await openAudio(page);
  assert.deepEqual(await screen.getByRole("radio").evaluateAll((all) => all.map((r) => r.parentElement.textContent)),
    ["Remover", "Substituir", "Extrair M4A"]);
  await screen.getByText("Sem som: v2.mp4", { exact: true }).waitFor();
  assert.deepEqual(await screen.getByRole("option").allInnerTexts(), ["Todos os vídeos", "v1.mp4", "v2.mp4 (sem som)"]);
  await screen.getByLabel("Aplicar a").selectOption({ label: "v1.mp4" });
  await save(screen);
  assert.deepEqual(await tools(project), [{ ...audioOf({ target: "one", imgId: v1._id }), file: false }]);

  // Another mode for all the videos takes its place
  screen = await openAudio(page);
  await screen.getByLabel("Extrair M4A").check();
  await screen.getByLabel("Aplicar a").selectOption("each");
  await screen.getByText("Ao guardar, substitui: Remover áudio – v1.mp4.").waitFor();
  await save(screen);
  assert.deepEqual(await tools(project), [{ ...audioOf({ target: "each" }, "audio_extract"), file: false }]);

  // It cannot be used with the merge: the message is there before saving
  screen = await openAudio(page);
  await screen.getByRole("button", { name: /^Retirar/ }).click();
  await screen.getByText("No projeto").waitFor({ state: "hidden" });
  assert.deepEqual(await tools(project), []);
});

test("the screen works only with the keyboard", async (t) => {
  const me = await h.newAccount();
  const project = await h.newProject(me, [video("v1.mp4"), video("v2.mp4")], []);
  const [, v2] = (await project.get()).imgs;
  const page = await openPage(t, me, project, EDIT);
  const focused = () => page.evaluate(() => {
    const e = document.activeElement;
    return e.id || e.value || e.textContent;
  });
  const tabTo = async (name) => {
    for (let i = 0; i < 30 && (await focused()) !== name; i++) await page.keyboard.press("Tab");
    assert.equal(await focused(), name);
  };
  await page.getByRole("button", { name: "Gerir áudio" }).focus();
  await page.keyboard.press("Enter");
  const screen = page.getByRole("dialog", { name: "Gerir áudio" });
  await screen.waitFor();
  await tabTo("audio_remove");
  await page.keyboard.press("ArrowDown");
  assert.equal(await focused(), "audio_replace");
  assert.ok(await screen.getByRole("button", { name: "Guardar" }).isDisabled(), "a file is missing");
  await tabTo("audio-target");
  await page.keyboard.type("v2");
  await tabTo("Escolher");
  const chooser = page.waitForEvent("filechooser");
  await page.keyboard.press("Enter");
  await (await chooser).setFiles(makeSound("key.mp3"));
  await screen.getByText("key.mp3").waitFor();
  await tabTo("Guardar");
  await page.keyboard.press("Enter");
  await screen.waitFor({ state: "hidden" });
  assert.deepEqual(await tools(project), [{ ...audioOf({ target: "one", imgId: v2._id }, "audio_replace"), file: true }]);
});

test("TST-AUDIO-10, TST-AUDIO-11: a false file and one too big are refused, with the reason", async (t) => {
  const me = await h.newAccount();
  const project = await h.newProject(me, [video("v1.mp4")], []);
  const page = await openPage(t, me, project, EDIT);
  const screen = await openAudio(page);
  await screen.getByLabel("Substituir").check();
  await screen.getByText("Ficheiro (MP3 ou M4A, até 50 MB)").waitFor();
  const folder = path.dirname(video("folder.mp4"));
  fs.writeFileSync(path.join(folder, "false.mp3"), "this is a text");
  fs.writeFileSync(path.join(folder, "big.mp3"), Buffer.alloc(51 * 1024 * 1024));
  await choose(page, screen, path.join(folder, "false.mp3"));
  await screen.getByText("O ficheiro de áudio não é válido. Usa MP3 ou M4A.").waitFor();
  await choose(page, screen, path.join(folder, "big.mp3"));
  await screen.getByText("O ficheiro tem 51 MB e o limite do teu perfil é 50 MB.").waitFor();
  assert.ok(await screen.getByRole("button", { name: "Guardar" }).isDisabled());
  await choose(page, screen, makeSound("good.m4a"));
  await screen.getByText("good.m4a").waitFor();
  assert.equal(await screen.getByRole("alert").count(), 0);
  await save(screen);
  // The name of the file is still there after opening the page again
  await page.reload();
  const again = await openAudio(page);
  await again.getByText("Substituir áudio – Todos os vídeos, good.m4a").waitFor();
});

test("TST-COM-20: the preview has the new sound, and nothing is charged", async (t) => {
  const me = await h.newAccount();
  const project = await h.newProject(me, [video("v1.mp4", { sound: 0 })], []);
  const page = await openPage(t, me, project, EDIT);
  const screen = await openAudio(page);
  await screen.getByLabel("Substituir").check();
  await choose(page, screen, makeSound("p.mp3"));
  await screen.getByText("p.mp3").waitFor();
  await screen.getByRole("button", { name: "Pré-visualizar" }).click();
  const shown = page.getByRole("dialog", { name: /Video Preview/ });
  await shown.waitFor({ timeout: 40000 });
  const { video: picture, audio } = await h.lengths(await shown.locator("video").getAttribute("src"));
  assert.ok(Math.abs(picture - 2) < 0.1 && Math.abs(audio - 2) < 0.1, `${picture} ${audio}`);
  assert.equal(await h.remaining(me), 5);
});

test("TST-AUDIO-20, TST-AUDIO-19: M4A results with a player, their downloads, and in a shared project", async (t) => {
  const me = await h.newAccount();
  const project = await h.newProject(me, [video("a.mp4"), video("mute.mp4", { sound: 0 })], [audioOf({ target: "each" }, "audio_extract")]);
  const page = await openPage(t, me, project);
  await h.apply(page);
  const failures = page.getByRole("alertdialog").filter({ hasText: "mute.mp4" });
  await failures.waitFor({ timeout: 60000 });
  assert.match(await failures.innerText(), /O vídeo não tem som\.[^]*Foi devolvida 1 operação\./);
  assert.equal(await h.remaining(me), 4);
  await failures.getByRole("button", { name: "Ver resultados" }).click();
  await h.showsResults(page);

  const plays = async (view) => {
    await view.getByText("a.m4a").first().click();
    const player = view.locator("audio");
    await player.waitFor();
    await view.waitForFunction(() => document.querySelector("audio").readyState >= 1);
    assert.ok(Math.abs(await player.evaluate((audio) => audio.duration) - 2) < 0.1);
    const saved = view.waitForEvent("download");
    await view.getByRole("button", { name: "Descarregar" }).click();
    const file = await (await saved).path();
    assert.equal(fs.readFileSync(file).subarray(4, 8).toString(), "ftyp");
    return (await saved).suggestedFilename();
  };
  assert.equal(await plays(page), "a_edited.m4a");

  const zipped = page.waitForEvent("download");
  await page.getByTitle("Download project").first().click();
  await page.getByRole("menuitem", { name: "Download results (ZIP)" }).click();
  const list = execFileSync("unzip", ["-Z1", await (await zipped).path()], { encoding: "utf8" });
  assert.deepEqual(list.trim().split("\n").filter((name) => !name.endsWith("/")).map((name) => path.basename(name)), ["a.m4a"]);

  // Someone else, with a link to read
  const link = await h.api.post(`${project.url}/share`, { permission: "read" }, { headers: await project.versioned() });
  const guest = await openPage(t, await h.newAccount(), project, `?mode=edit&view=grid&owner=${me.id}&share=${link.data.id ?? link.data.shareId}`);
  assert.ok(await guest.getByRole("button", { name: "Gerir áudio" }).isDisabled());
  await guest.goto(guest.url().replace("mode=edit", "mode=results"));
  await plays(guest);
});

test("TST-AUDIO-30: the notices of the tools whose videos are gone", async (t) => {
  const me = await h.newAccount();
  const project = await h.newProject(me, [1, 2, 3].map((n) => video(`v${n}.mp4`)), (videos) => [
    { procedure: "merge", params: { order: videos.map((v) => v._id) } },
    audioOf({ target: "one", imgId: videos[0]._id }), audioOf({ target: "final" }),
  ]);
  const page = await openPage(t, me, project, EDIT);
  const removeVideo = async (name) => {
    await page.goto(page.url().replace("view=carousel", "view=grid"));
    await page.getByRole("button", { name: "Apply" }).waitFor();
    const left = (await project.get()).imgs;
    await page.locator("video").nth(left.findIndex((v) => v.name === name)).click({ button: "right" });
    await page.getByRole("menuitem", { name: "Delete" }).click();
    await page.getByRole("button", { name: "Permanently Delete" }).click();
  };
  // The final video goes with the merge
  const applied = page.getByText("Juntar vídeos", { exact: true }).last();
  await applied.locator("xpath=../..").locator("svg").last().click();
  await notice(page, "Remover áudio foi retirada, porque o projeto já não tem vídeo final.");
  await page.getByRole("dialog", { name: /Video Preview/ }).waitFor({ timeout: 40000 });
  await removeVideo("v1.mp4");
  await notice(page, "Remover áudio foi retirada, porque o vídeo v1.mp4 já não existe.");
  assert.deepEqual(await tools(project), []);

  await h.api.post(`${project.url}/tool`, audioOf({ target: "each" }), { headers: await project.versioned() });
  await removeVideo("v2.mp4");
  await page.getByText("v2.mp4 deleted").first().waitFor();
  await removeVideo("v3.mp4");
  await notice(page, "Remover áudio foi retirada, porque o projeto já não tem vídeos.");
});

test("TST-COM-31, TST-COM-33: the notices of a preset with audio", async (t) => {
  const me = await h.newAccount();
  const project = await h.newProject(me, [video("v1.mp4"), video("v2.mp4")], (videos) => [
    h.BRIGHTNESS, { procedure: "contrast", params: { contrastFactor: 1.2 } },
    audioOf({ target: "one", imgId: videos[0]._id }), audioOf({ target: "one", imgId: videos[1]._id }, "audio_extract"),
  ]);
  const page = await openPage(t, me, project);
  await page.getByRole("button", { name: "Conjuntos" }).click();
  await page.getByPlaceholder("Nome do conjunto…").fill("um");
  await page.getByRole("button", { name: "Guardar" }).first().click();
  await notice(page, "Conjunto guardado sem Remover áudio e Extrair áudio, porque não podem aplicar-se as duas a todos os vídeos.");
});
