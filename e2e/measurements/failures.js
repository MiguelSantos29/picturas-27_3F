// TST-COM-28: three failures caused for real, and what the browser shows. See README.md for the conditions.
const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const c = require("./common");

async function shows(page, project, code, text) {
  await page.getByText(text).first().waitFor({ timeout: 60000 });
  const screen = await page.locator("body").innerText();
  assert.doesNotMatch(screen, c.INTERNAL);
  const last = await project.run();
  console.log(`${code}: "${text}" | the run is ${last?.status}, refunded ${last?.refunded}, failed ${JSON.stringify(last?.failed)}`);
}

async function open(files, tools, act) {
  const me = await c.newAccount();
  const project = await c.newProject(me, files, tools);
  await c.withPage(me, project, (page) => act(page, project));
  console.log(`operations left: ${await c.remaining(me)} of ${me.user.remaining_operations ?? 5}`);
}

const kinds = {
  async storage() {
    const text = "Não há espaço suficiente para processar.";
    // A merge asks for the space before it starts
    await open([1, 2].map((n) => c.makeVideo(`m${n}.mp4`, { seconds: 2 })), (videos) => [c.merge(videos)], async (page, project) => {
      const answer = page.waitForResponse((r) => r.request().method() === "POST" && r.url().endsWith("/process"));
      await c.apply(page);
      const response = await answer;
      assert.equal(response.status(), 507);
      assert.doesNotMatch((await response.text()).replaceAll("INSUFFICIENT_STORAGE", ""), c.INTERNAL);
      await shows(page, project, "INSUFFICIENT_STORAGE, before it starts", text);
    });
    // The space ends while the worker writes: 45 MB of noise, that compresses badly
    const noise = c.file("noise.mp4", ["-f", "lavfi", "-i", "testsrc2=s=1280x720:r=30", "-t", 10, "-vf", "noise=alls=90:allf=t",
      "-c:v", "libx264", "-preset", "ultrafast", "-pix_fmt", "yuv420p", "-b:v", "36M", "-maxrate", "36M", "-bufsize", "36M"]);
    await open([noise], [c.BRIGHTNESS], async (page, project) => {
      await c.apply(page);
      await shows(page, project, "INSUFFICIENT_STORAGE, in the worker", text);
    });
  },
  async output() {
    await open([c.makeVideo("o.mp4", { seconds: 4 })], [c.BRIGHTNESS], async (page, project) => {
      await c.apply(page);
      await shows(page, project, "OUTPUT_CHECK_FAILED", "O resultado ficou com erros e foi descartado.");
    });
  },
  async killed() {
    const kill = `for p in /proc/[0-9]*; do
      if [ "$(tr '\\0' ' ' < $p/cmdline 2>/dev/null)" = "python -u video.py " ]; then kill -9 \${p#/proc/} && echo killed; fi; done`;
    const working = () => spawnSync("docker", ["exec", c.container("video_tool"), "sh", "-c", "grep -l '^ffmpeg' /proc/[0-9]*/comm"],
      { encoding: "utf8" }).stdout.trim();
    await open([c.data.d03()], [c.BRIGHTNESS], async (page, project) => {
      await c.apply(page);
      for (let time = 1; time <= 2; time++) {
        while (!working()) await c.sleep(200);
        await c.sleep(1500);
        assert.match(c.docker("exec", c.container("video_tool"), "sh", "-c", kill), /killed/);
        await c.sleep(1000);
      }
      await shows(page, project, "PROCESSING_INTERRUPTED", "O processamento foi interrompido. Tenta novamente.");
    });
  },
};
c.main(kinds[process.argv[2]]);
