const { test } = require("node:test");
const assert = require("node:assert/strict");
const h = require("../helpers");

const EDIT = "?mode=edit&view=carousel";
const mergeOf = async (project) => (await project.get()).tools.find((tool) => tool.procedure === "merge");
const three = () => [1, 2, 3].map((n) => h.makeVideo(`v${n}.mp4`, { seconds: 2 }));

async function openMerge(page) {
  await page.getByRole("button", { name: "Juntar vídeos" }).click();
  const screen = page.getByRole("dialog", { name: "Juntar vídeos" });
  await screen.getByText("Duração total").waitFor();
  return screen;
}
const names = async (screen) =>
  (await screen.locator("tbody label").allInnerTexts()).map((text) => text.trim());

async function save(screen) {
  await screen.getByRole("button", { name: "Guardar" }).click();
  await screen.waitFor({ state: "hidden" });
}

test("TST-MERGE-02, TST-MERGE-28: the order changes with the buttons and with the keyboard", async (t) => {
  const me = await h.newAccount();
  const project = await h.newProject(me, three(), []);
  const [v1, v2, v3] = (await project.get()).imgs.map((video) => video._id);
  const page = await (await h.newBrowser(t, me)).open(project, EDIT);

  let screen = await openMerge(page);
  assert.deepEqual(await names(screen), ["1. v1.mp4", "2. v2.mp4", "3. v3.mp4"]);
  await screen.getByRole("button", { name: "Subir v3.mp4" }).click();
  await screen.getByRole("button", { name: "Subir v3.mp4" }).click();
  await save(screen);
  assert.deepEqual((await mergeOf(project)).params.order, [v3, v1, v2]);

  // Only the keyboard: the focus follows the video that moves
  await page.getByRole("button", { name: "Juntar vídeos" }).focus();
  await page.keyboard.press("Enter");
  screen = page.getByRole("dialog", { name: "Juntar vídeos" });
  await screen.getByText("Duração total").waitFor();
  const focused = () => page.evaluate(() => document.activeElement.getAttribute("aria-label") ?? document.activeElement.textContent);
  const tabTo = async (name) => {
    for (let i = 0; i < 30 && (await focused()) !== name; i++) await page.keyboard.press("Tab");
    assert.equal(await focused(), name);
  };
  await tabTo("Subir v2.mp4");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Enter");
  assert.deepEqual(await names(screen), ["1. v2.mp4", "2. v3.mp4", "3. v1.mp4"]);
  assert.equal(await focused(), "Descer v2.mp4", "first of the list: only down is possible");
  await tabTo("Guardar");
  await page.keyboard.press("Enter");
  await screen.waitFor({ state: "hidden" });
  assert.deepEqual((await mergeOf(project)).params.order, [v2, v3, v1]);
});

test("the merge opens from the grid of a project with videos, alone", async (t) => {
  const me = await h.newAccount();
  const project = await h.newProject(me, [...three(), h.makeImage("i.png")], []);
  const page = await (await h.newBrowser(t, me)).open(project, "?mode=edit&view=grid");
  const screen = await openMerge(page);
  assert.deepEqual(await names(screen), ["1. v1.mp4", "2. v2.mp4", "3. v3.mp4"]);
  await screen.getByRole("button", { name: "Subir v2.mp4" }).click();
  await save(screen);
  const [v1, v2, v3] = (await project.get()).imgs.map((file) => file._id);
  assert.deepEqual((await mergeOf(project)).params.order, [v2, v1, v3]);
  assert.match(page.url(), /view=grid/);

  for (const name of ["Brightness", "Trim", "Extract frames", "Automatic subtitles"]) {
    assert.equal(await page.getByRole("button", { name }).count(), 0, name);
  }

  // Without videos there is nothing to merge
  const images = await h.newProject(me, [h.makeImage("j.png")], []);
  const other = await (await h.newBrowser(t, me)).open(images, "?mode=edit&view=grid");
  await other.getByText("To start editing").waitFor();
  assert.equal(await other.getByRole("button", { name: "Juntar vídeos" }).count(), 0);
});

test("TST-MERGE-03: a video leaves the list and comes back at the end", async (t) => {
  const me = await h.newAccount();
  const project = await h.newProject(me, three(), []);
  const [v1, v2, v3] = (await project.get()).imgs.map((video) => video._id);
  const page = await (await h.newBrowser(t, me)).open(project, EDIT);

  let screen = await openMerge(page);
  await screen.getByRole("checkbox", { name: "v2.mp4" }).click();
  await screen.getByText("fica separado").waitFor();
  await screen.getByText("Duração total: 4 s de 60 s").waitFor();
  await save(screen);
  assert.deepEqual((await mergeOf(project)).params.order, [v1, v3]);

  screen = await openMerge(page);
  await screen.getByRole("checkbox", { name: "v2.mp4" }).click();
  assert.deepEqual(await names(screen), ["1. v1.mp4", "2. v3.mp4", "3. v2.mp4"]);
  await save(screen);
  assert.deepEqual((await mergeOf(project)).params.order, [v1, v3, v2]);

  // One video is not enough
  screen = await openMerge(page);
  for (const name of ["v1.mp4", "v3.mp4"]) await screen.getByRole("checkbox", { name }).click();
  await screen.getByText("São precisos pelo menos 2 vídeos").waitFor();
  assert.ok(await screen.getByRole("button", { name: "Guardar" }).isDisabled());
});

test("TST-MERGE-06: the adjustments appear only in the video that changes", async (t) => {
  const me = await h.newAccount();
  const project = await h.newProject(me, [
    h.makeVideo("wide.mp4", { seconds: 2, size: "1920x1080" }),
    h.makeVideo("small.mp4", { seconds: 2, sound: 0, size: "640x480", rate: 25 }),
  ], []);
  const page = await (await h.newBrowser(t, me)).open(project, EDIT);
  const screen = await openMerge(page);
  const row = (name) => screen.getByRole("row").filter({ hasText: name });
  assert.match(await row("small.mp4").innerText(), /1920×1080 com barras, 30 fps, silêncio/);
  assert.doesNotMatch(await row("wide.mp4").innerText(), /×|fps|silêncio/);
});

test("TST-COM-06: the confirmation says the cost and charges nothing", async (t) => {
  const me = await h.newAccount();
  const project = await h.newProject(me, three().slice(0, 2), [h.BRIGHTNESS]);
  const page = await (await h.newBrowser(t, me)).open(project);
  await page.getByRole("button", { name: "Apply" }).click();
  const question = page.getByRole("alertdialog");
  assert.match(await question.innerText(), /Aplicar as ferramentas\?[^]*gasta 2 operações\.[^]*Tens 5 disponíveis hoje\./);
  await question.getByRole("button", { name: "Voltar" }).click();
  await question.waitFor({ state: "hidden" });
  assert.equal((await project.run()).runId, null, "no run");
  assert.equal(await h.remaining(me), 5);
});

test("videos and an image: the merge has its step, and one final video", async (t) => {
  const me = await h.newAccount();
  const project = await h.newProject(me, [
    h.makeVideo("a.mp4", { seconds: 8, size: "1280x720" }),
    h.makeVideo("b.mp4", { seconds: 8, sound: 0, size: "720x1280", rate: 25 }),
    h.makeImage("c.png"),
  ], (files) => [h.BRIGHTNESS, { procedure: "merge", params: { order: files.slice(0, 2).map((f) => f._id) } }]);
  const page = await (await h.newBrowser(t, me)).open(project);
  await h.apply(page);
  await page.getByText("Passo: a juntar os vídeos").waitFor({ timeout: 60000 });
  await h.showsResults(page);
  await page.waitForFunction(() => document.querySelectorAll("video").length === 1);
  const results = await project.results();
  assert.deepEqual(results.map((r) => r.name).sort(), ["c.png", "e2e-final.mp4"]);
  const { video, audio } = await h.lengths(results.find((r) => r.name === "e2e-final.mp4").url);
  assert.ok(Math.abs(video - 16) < 0.1 && Math.abs(audio - 16) < 0.1, `${video} ${audio}`);
  assert.equal(await h.remaining(me), 2, "2 videos with brightness and the merge; simple image tools are free");
});

test("a video of the merge fails: the notice names it and everything is refunded", async (t) => {
  const me = await h.newAccount();
  const project = await h.newProject(me, three(), (videos) => [
    { procedure: "trim", params: { imgId: videos[1]._id, start: 50, end: 60 } },
    { procedure: "merge", params: { order: videos.map((video) => video._id) } },
  ]);
  const page = await (await h.newBrowser(t, me)).open(project);
  await h.apply(page);
  const notice = page.getByRole("alertdialog").filter({ hasText: "v2.mp4" });
  await notice.waitFor({ timeout: 60000 });
  t.diagnostic((await notice.innerText()).replace(/\n+/g, " | "));
  assert.equal((await project.results()).length, 0);
  assert.equal(await h.remaining(me), 5);
});

test("reload and cancel during the merge", async (t) => {
  const me = await h.newAccount();
  const project = await h.newProject(me,
    [1, 2].map((n) => h.makeVideo(`long${n}.mp4`, { seconds: 28, size: "1920x1080" })),
    (videos) => [{ procedure: "merge", params: { order: videos.map((video) => video._id) } }]);
  const page = await (await h.newBrowser(t, me)).open(project);
  await h.apply(page);
  const step = page.getByText("Passo: a juntar os vídeos");
  await step.waitFor({ timeout: 60000 });
  await page.reload();
  await step.waitFor({ timeout: 15000 });
  await page.getByRole("button", { name: "Cancelar a execução" }).click();
  await step.waitFor({ state: "hidden", timeout: 15000 });
  assert.equal((await project.ended()).status, "cancelled");
  assert.equal((await project.results()).length, 0);
  assert.equal(await h.remaining(me), 5);
});
