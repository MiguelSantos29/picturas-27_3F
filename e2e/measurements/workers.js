// TST-COM-48: four videos of 60 s, three times. Run it with 1 worker and again with 2.
const c = require("./common");

c.main(async () => {
  const project = await c.newProject(await c.newAccount({ type: "premium" }), c.copies(c.data.d03(), 4), [c.BRIGHTNESS]);
  for (let i = 0; i < Math.min(c.RUNS, 3); i++) await c.run(project);
  const seconds = c.times(project).map((run) => run.total);
  const workers = c.docker("ps", "--quiet", "--filter", `name=${c.container("video_tool").slice(0, -1)}`).split("\n").length;
  console.log(`TST-COM-48 with ${workers} worker(s): ${seconds.join(" ")} s, median ${c.median(seconds)} s`);
});
