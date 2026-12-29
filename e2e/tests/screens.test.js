// What the screen does when a request is refused or fails, and with the new kinds of file
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const h = require("../helpers");

const convert = (params) => ({ procedure: "convert", params });
// Waits for the notice, and closes it so that the next one is not taken for it
async function notice(page, title) {
  const shown = page.locator("ol > li").filter({ hasText: title });
  await shown.waitFor();
  await shown.locator("[toast-close]").dispatchEvent("click"); // it may still be moving
  await shown.waitFor({ state: "hidden" });
}
const button = (page, name) => page.getByRole("button", { name, exact: true });

// Without the socket the page does not hear of the changes, as with a bad connection
async function openWithoutSocket(t, account, project) {
  const browser = await h.newBrowser(t, account);
  await browser.context.route("**/socket.io/**", (route) => route.abort());
  await browser.context.routeWebSocket(/socket\.io/, (socket) => socket.close());
  const page = await browser.open(project, "?mode=edit&view=carousel");
  page.setDefaultTimeout(10000);
  return page;
}
async function rename(project, name) {
  const { status } = await h.api.put(project.url, { name }, { headers: await project.versioned() });
  assert.ok(status < 300, `rename: ${status}`);
}

test("a version that is no longer the last one: every tool says so and reads the project again", async (t) => {
  const me = await h.newAccount();
  const videos = [1, 2].map((n) => h.makeVideo(`c${n}.mp4`, { seconds: 2 }));
  const project = await h.newProject(me, videos, [h.BRIGHTNESS, { procedure: "contrast", params: { contrastFactor: 1.2 } }]);
  const page = await openWithoutSocket(t, me, project);
  const applied = page.locator("div:has(> div > .lucide-grip-vertical)");
  const dialog = (name) => page.getByRole("dialog", { name });

  const actions = {
    merge: async () => {
      await button(page, "Juntar vídeos").click();
      await dialog("Juntar vídeos").getByText("Duração total").waitFor();
      await change();
      await button(page, "Guardar").click();
    },
    audio: async () => {
      await button(page, "Gerir áudio").click();
      await change();
      await button(page, "Guardar").click();
    },
    convert: async () => {
      await button(page, "Converter formato").click();
      await dialog("Converter formato").locator("#convert-video-format").selectOption("webm");
      await change();
      await button(page, "Guardar").click();
    },
    "sets of tools": async () => {
      await button(page, "Conjuntos").click();
      await change();
      await button(page, "Aplicar").first().click();
    },
    reorder: async () => {
      await change();
      await applied.nth(1).scrollIntoViewIfNeeded();
      const [from, to] = [await applied.nth(0).locator("svg").first().boundingBox(), await applied.nth(1).boundingBox()];
      await page.mouse.move(from.x + 5, from.y + 5);
      await page.mouse.down();
      await page.mouse.move(from.x + 5, to.y + to.height, { steps: 8 });
      await page.mouse.up();
    },
    remove: async () => {
      await change();
      await applied.nth(0).locator("svg").last().click();
    },
    undo: async () => {
      await change();
      await page.getByTitle("Reverter última edição").click();
    },
    clear: async () => {
      await page.locator("button:has(svg.lucide-eraser)").click();
      await change();
      await button(page, "Clear").click();
    },
  };

  // Somebody else changes the name, that the page only shows after reading the project again
  let name;
  let number = 0;
  const change = () => rename(project, (name = `e2e-${++number}`));
  for (const [tool, act] of Object.entries(actions)) {
    await t.test(tool, async () => {
      await act();
      await notice(page, "Conflito de edição");
      await page.keyboard.press("Escape");
      await page.getByRole("dialog").waitFor({ state: "hidden" });
      await page.locator("h1", { hasText: name }).waitFor();
      assert.deepEqual((await project.get()).tools.map((tool) => tool.procedure), ["brightness", "contrast"]);
    });
  }
});

test("a version that is no longer the last one: the suggestion of the assistant", async (t) => {
  const me = await h.newAccount();
  const project = await h.newProject(me, [h.makeImage("s.png")], []);
  const page = await openWithoutSocket(t, me, project);
  await button(page, "IA na edição").click();
  await page.getByPlaceholder("Ex.:").fill("quero um look vintage");
  await button(page, "Enviar").click();
  const apply = button(page, "Aplicar").first();
  await apply.waitFor();
  await rename(project, "e2e-new");
  await apply.click();
  await notice(page, "Conflito de edição");
  await page.locator("h1", { hasText: "e2e-new" }).waitFor();
  assert.deepEqual((await project.get()).tools, []);
  await apply.click(); // now with the version that was read
  await page.getByText("Sugestão aplicada").first().waitFor();
});

test("renaming, deleting, clearing the tools and downloading say when they fail", async (t) => {
  const me = await h.newAccount();
  const project = await h.newProject(me, [h.makeImage("f.png")], [h.BRIGHTNESS]);
  const page = await (await h.newBrowser(t, me)).open(project, "?mode=edit&view=carousel");
  page.setDefaultTimeout(10000);
  const failing = async (url, method, act, title = "Ocorreu um erro") => {
    const fail = (route) => (route.request().method() === method ? route.fulfill({ status: 500, body: "x" }) : route.fallback());
    await page.route(url, fail);
    await act();
    await notice(page, title);
    await page.unroute(url, fail);
  };
  const menu = async (option) => {
    await page.locator("[data-sidebar=menu-action]").first().click();
    await page.getByRole("menuitem", { name: option }).getByText(option).click();
  };
  const one = new RegExp(`/projects/${me.id}/${project.id}(\\?.*)?$`);

  await failing(/\/clear(\?.*)?$/, "POST", async () => {
    await page.locator("button:has(svg.lucide-eraser)").click();
    await button(page, "Clear").click();
  });
  await failing("**/s3/**", "GET", async () => {
    await page.getByTitle("Download project").click();
    await page.getByText("Download images (PDF)").click();
  }, "Erro no download");
  await failing("**/s3/**", "GET", async () => {
    await page.getByTitle("Download project").click();
    await page.getByText("Download media (ZIP)").click();
  }, "Erro no download");
  await failing(one, "PUT", async () => {
    await menu("Rename");
    await page.getByRole("dialog").getByRole("textbox").fill("other");
    await button(page, "Save").click();
  });
  await failing(one, "DELETE", async () => {
    await menu("Delete");
    await button(page, "Permanently Delete").click();
  });
  assert.equal((await project.get()).name, "e2e");
});

test("renaming works after a change to the tools", async (t) => {
  const me = await h.newAccount();
  const project = await h.newProject(me, [h.makeImage("n.png")], [h.BRIGHTNESS]);
  const page = await (await h.newBrowser(t, me)).open(project, "?mode=edit&view=carousel");
  page.setDefaultTimeout(10000);
  await page.locator("button:has(svg.lucide-eraser)").click();
  await button(page, "Clear").click();
  while ((await project.get()).tools.length > 0) await h.sleep(100);
  await page.locator("[data-sidebar=menu-action]").first().click();
  await page.getByRole("menuitem", { name: "Rename" }).getByText("Rename").click();
  await page.getByRole("dialog").getByRole("textbox").fill("other");
  await button(page, "Save").click();
  await page.locator("[data-sidebar=menu-button]").filter({ hasText: /^other$/ }).waitFor();
  assert.equal((await project.get()).name, "other");
});

test("TST-CONVERT-09: the PDF of images converted to WebP", async (t) => {
  const me = await h.newAccount();
  const project = await h.newProject(me, [h.makeImage("a.png"), h.makeImage("b.png")], [convert({ image: { format: "webp" } })]);
  await project.apply();
  assert.equal((await project.ended()).status, "completed");
  const page = await (await h.newBrowser(t, me)).open(project);
  await page.goto(page.url() + "?mode=results&view=grid");
  const download = page.waitForEvent("download", { timeout: 15000 });
  await page.getByTitle("Download project").click();
  await page.getByText("Download results (PDF)").click();
  const pdf = fs.readFileSync(await (await download).path());
  assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");
  assert.ok(pdf.length > 2000, `${pdf.length} bytes`);
});

test("TST-AUDIO-15: extracted audio has a player in the page of a shared project", async (t) => {
  const [me, other] = [await h.newAccount(), await h.newAccount()];
  const project = await h.newProject(me, [h.makeVideo("s.mp4", { seconds: 2 })], [{ procedure: "audio_extract", params: { target: "each" } }]);
  await project.apply();
  assert.equal((await project.ended()).status, "completed");
  const { data } = await h.api.post(`${project.url}/share`, { permission: "read" }, { headers: await project.versioned() });
  const { context } = await h.newBrowser(t, other);
  const page = await context.newPage();
  await page.goto(new URL(data.url).pathname.replace(/^/, process.env.BASE_URL.replace(/\/$/, "")));
  const player = page.locator("audio");
  await player.waitFor({ timeout: 15000 });
  await page.waitForFunction(() => document.querySelector("audio").duration > 1.5, undefined, { timeout: 10000 });
  assert.equal(await page.locator("main img").count(), 0);
});
