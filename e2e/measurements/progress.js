// TST-COM-25: when each update of the progress gets to the browser, and when the number changes
const c = require("./common");

c.main(async () => {
  const long = process.argv[2] === "600";
  const me = await c.newAccount({ type: long ? "premium" : "free" });
  const project = await c.newProject(me, [long ? c.data.d24() : c.data.d03()], [c.BRIGHTNESS]);
  await c.withPage(me, project, async (page) => {
    const updates = [];
    const numbers = [];
    const read = (text) => { if (text.includes('"video-progress"')) updates.push(Date.now()); };
    page.on("websocket", (socket) => socket.on("framereceived", ({ payload }) => read(String(payload))));
    page.on("response", async (response) => {
      if (response.url().includes("socket.io")) read(await response.text().catch(() => ""));
    });
    await page.exposeFunction("changed", (number) => numbers.push([Date.now(), parseInt(number, 10)]));
    await page.reload(); // so that the socket is seen from its start
    await page.getByRole("button", { name: "Apply" }).waitFor();
    await page.evaluate(() => {
      let last;
      setInterval(() => {
        const now = [...document.querySelectorAll("span")].map((e) => e.textContent).find((text) => /^\d+%$/.test(text));
        if (now && now !== last) window.changed((last = now));
      }, 50);
    });
    const start = Date.now();
    await c.apply(page);
    const { status } = await project.ended(1800000);
    const most = (moments) => Math.max(...moments.slice(1).map((moment, i) => moment - moments[i])) / 1000;
    console.log(`${status} in ${(Date.now() - start) / 1000} s; ${updates.length} updates, the first after ${(updates[0] - start) / 1000} s`);
    console.log(`longest interval: ${most(updates)} s between updates, ${most(numbers.map(([when]) => when))} s between numbers`);
    console.log(`the number never goes down: ${numbers.every(([, number], i) => !i || number > numbers[i - 1][1])}`);
  });
});
