const { test } = require("node:test");
const assert = require("node:assert/strict");
const h = require("../helpers");

test("another user does not reach a project through a crafted owner", async () => {
  const [a, b] = [await h.newAccount(), await h.newAccount()];
  const project = await h.newProject(a, [h.makeImage("a.png")], [h.BRIGHTNESS]);
  const { headers } = b;
  for (const owner of [`${a.id}%3Fx%3D`, `${a.id}%23`, `${a.id}%2F${project.id}%3F`, `..%2F${a.id}`]) {
    for (const [method, path] of [["get", ""], ["delete", ""], ["post", "/process"], ["get", "/process/run"]]) {
      const { status } = await h.api.request({
        method, url: `projects/${b.id}/${project.id}${path}?share=x&owner=${owner}`, headers,
      });
      assert.equal(status, 400, `${method} ${path} ${owner}`);
    }
  }
  assert.equal((await project.get()).imgs.length, 1);
});

test("another editor changes the tools during a run: asked first, and the owner is refunded", async (t) => {
  const [a, b] = [await h.newAccount(), await h.newAccount()];
  const project = await h.newProject(a, [h.makeVideo("long.mp4", { seconds: 50, size: "1920x1080" })], [h.BRIGHTNESS]);
  const { data: link } = await h.api.post(`${project.url}/share`, { permission: "edit" }, { headers: await project.versioned() });
  const shareId = link.shareId ?? link.share_id ?? link.id ?? link.share?.shareId ?? link._id;
  const page = await (await h.newBrowser(t, b)).open(project, `?owner=${a.id}&share=${shareId}&view=carousel&mode=edit`);
  assert.equal((await project.apply()).status, 201);

  await page.locator("button:has(svg.lucide-eraser)").click();
  await page.getByRole("button", { name: "Clear" }).click();
  await page.getByRole("alertdialog").waitFor({ timeout: 8000 });
  assert.equal((await project.run()).status, "processing");
  await page.getByRole("button", { name: "Continuar" }).click();
  const last = await project.ended(15000);
  assert.deepEqual([last.status, last.refunded], ["cancelled", 1]);
  assert.equal((await project.get()).tools.length, 0);
});
