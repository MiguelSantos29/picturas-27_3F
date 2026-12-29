// TST-MERGE-24, TST-AUDIO-24, TST-CONVERT-22, TST-CONVERT-23 and TST-COM-24: many runs in a row
const c = require("./common");

const convert = (format) => ({ procedure: "convert", params: { video: { format, quality: "high" } } });
const removeSound = { procedure: "audio_remove", params: { target: "each" } };

function report(name, seconds, target) {
  const good = seconds.filter((s) => s <= target).length;
  console.log(`${name}: ${seconds.join(" ")}\nmedian ${c.median(seconds)} s, most ${Math.max(...seconds)} s, ${good} of ${seconds.length} within ${target} s`);
}

// The time comes from the record of the run: it does not include the wait in the queue
async function processing(name, profile, files, tools, target) {
  const project = await c.newProject(await c.newAccount(profile), files, tools);
  for (let i = 0; i <= c.RUNS; i++) await c.run(project);
  report(name, c.times(project).slice(1).map((run) => run.processing), target); // the first one only warms up
}

// The time comes from the browser: from the request to its answer
async function requests(name, files, target) {
  const me = await c.newAccount();
  const project = await c.newProject(me, files, (videos) => [c.merge(videos)]);
  const seconds = await c.withPage(me, project, async (page) => {
    const all = [];
    for (let i = 0; i < c.RUNS; i++) {
      const answer = page.waitForResponse((r) => r.request().method() === "POST" && r.url().endsWith(`${project.id}/process`));
      await c.apply(page);
      const response = await answer;
      await response.finished();
      if (response.status() !== 201) throw new Error(`${response.status()} ${await response.text()}`);
      all.push(response.request().timing().responseEnd / 1000);
      await project.ended(120000);
      await c.showsResults(page);
      await page.goto(`${process.env.BASE_URL}/dashboard/${project.id}`);
    }
    return all;
  });
  report(name, seconds, target);
}

const series = {
  "merge-24": () => processing("TST-MERGE-24", {}, c.copies(c.data.d02(), 3), (videos) => [c.BRIGHTNESS, c.merge(videos)], 240),
  "audio-24": () => processing("TST-AUDIO-24", {}, [c.data.d03()], [removeSound], 30),
  "convert-22": () => processing("TST-CONVERT-22", { type: "premium" }, [c.data.d07()], [convert("mp4")], 120),
  "convert-23": () => processing("TST-CONVERT-23", { type: "premium" }, [c.data.d03()], [convert("webm")], 360),
  "com-24": () => requests("TST-COM-24", c.copies(c.data.d13(), 2), 2),
};
c.main(series[process.argv[2]]);
