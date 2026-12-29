const { test } = require("node:test");
const assert = require("node:assert/strict");
const h = require("../helpers");

const procedures = async (project) => (await project.get()).tools.map((tool) => tool.procedure);

async function openPresets(page, tab) {
  await page.getByRole("button", { name: "Conjuntos" }).click();
  const dialog = page.getByRole("dialog", { name: "Conjuntos de ferramentas" });
  if (tab) await dialog.getByRole("tab", { name: tab }).click();
  return dialog;
}

test("TST-COM-33 to TST-COM-35: save a preset, apply it to another project, and be refused by a third", async (t) => {
  const me = await h.newAccount();
  const videos = [1, 2].map((n) => h.makeVideo(`p${n}.mp4`, { seconds: 2 }));
  const source = await h.newProject(me, videos, (files) => [
    h.BRIGHTNESS,
    { procedure: "trim", params: { imgId: files[0]._id, start: 0, end: 1 } },
    { procedure: "merge", params: { order: [files[1]._id, files[0]._id] } },
  ]);
  const target = await h.newProject(me, videos, []);
  const single = await h.newProject(me, videos.slice(0, 1), [h.BRIGHTNESS]);
  const browser = await h.newBrowser(t, me);

  let page = await browser.open(source);
  let dialog = await openPresets(page);
  await dialog.getByPlaceholder("Nome do conjunto").fill("viagem");
  await dialog.getByRole("button", { name: "Guardar" }).click();
  await page.getByText("Conjunto guardado sem Recorte temporal, porque depende de ficheiros deste projeto.").first().waitFor();

  await dialog.getByPlaceholder("Nome do conjunto").fill("viagem");
  await dialog.getByRole("button", { name: "Guardar" }).click();
  await page.getByText("Já tens um conjunto com esse nome.").first().waitFor();

  page = await browser.open(target);
  dialog = await openPresets(page, "Meus conjuntos");
  await dialog.getByRole("button", { name: "Aplicar" }).click();
  await page.getByText("Conjunto aplicado.").first().waitFor();
  const { imgs, tools } = await target.get();
  assert.deepEqual(tools.map((tool) => tool.procedure), ["brightness", "merge"]);
  assert.deepEqual(tools[1].params.order, imgs.map((video) => video._id));

  page = await browser.open(single);
  dialog = await openPresets(page, "Meus conjuntos");
  await dialog.getByRole("button", { name: "Aplicar" }).click();
  await page.getByText("São precisos pelo menos 2 vídeos").first().waitFor();
  assert.deepEqual(await procedures(single), ["brightness"]);
});

test("TST-COM-34: an old preset with the trim of a video of another project", async () => {
  const me = await h.newAccount();
  const project = await h.newProject(me, [1, 2].map((n) => h.makeVideo(`q${n}.mp4`, { seconds: 2 })), []);
  const old = { procedure: "trim", params: { imgId: "0123456789abcdef01234567", start: 0, end: 1 } };
  const contrast = { procedure: "contrast", params: { contrastFactor: 1.2 } };
  const headers = await project.versioned();
  const { data } = await h.api.post(`projects/${me.id}/${project.id}/reorder`,
    { source: "preset", tools: [h.BRIGHTNESS, contrast, old] }, { headers });
  assert.deepEqual(data, { omitted: ["trim"], applied: true });
  assert.deepEqual(await procedures(project), ["brightness", "contrast"]);
});
