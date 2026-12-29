// TST-COM-29: duration, size and audio in Free and in Premium, with the limits that the service has now
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const FormData = require("form-data");
const c = require("./common");

const MB = 1024 * 1024;
const number = (value) => value.toLocaleString("pt-PT", { maximumFractionDigits: 1 });

async function upload(project, account, bytes) {
  const file = path.join(c.DATA, "large.mp3");
  fs.writeFileSync(file, Buffer.alloc(bytes));
  const form = new FormData();
  form.append("audio", fs.createReadStream(file));
  return c.api.post(`${project.url}/audio`, form, { headers: { ...account.headers, ...form.getHeaders() }, maxBodyLength: Infinity });
}

async function check(type) {
  const limit = (kind, name) =>
    Number(c.docker("exec", c.container("projects"), "printenv", `${kind}_${type.toUpperCase()}_MAX_${name}`));
  const [duration, size, audio] = [limit("VIDEO", "DURATION_S"), limit("VIDEO", "SIZE_MB"), limit("AUDIO", "SIZE_MB")];
  const me = await c.newAccount({ type });
  const video = (seconds) => c.makeVideo(`l${type}${seconds}.mp4`, { seconds, size: "160x120", rate: 10 });

  const cases = {
    duration: [[1, 2].map((n) => c.padded(video(duration / 2 + 1), `t${type}${n}.mp4`, MB)), { name: "duration", max: duration }],
    size: [[1, 2].map((n) => c.padded(video(2), `s${type}${n}.mp4`, Math.round(size * 0.6 * MB))), { name: "size", max: size }],
  };
  for (const [name, [files, expected]] of Object.entries(cases)) {
    const project = await c.newProject(me, files, (videos) => [c.merge(videos)]); // it is refused when it runs
    const refused = await project.apply();
    assert.equal(refused.data.code, "LIMIT_EXCEEDED", JSON.stringify(refused.data));
    await c.withPage(me, project, async (page) => {
      await page.getByRole("button", { name: "Juntar vídeos" }).click();
      const unit = name === "duration" ? "s" : "MB";
      const text = `e o limite do teu perfil é ${number(expected.max)} ${unit}.`;
      await page.getByText(text).first().waitFor({ timeout: 10000 });
      console.log(`${type}, ${name}: ${refused.status} ${JSON.stringify(refused.data)} | screen: "... ${text}"`);
    });
  }

  const project = await c.newProject(me, [video(2)], []);
  const [refused, accepted] = [await upload(project, me, audio * MB + 1), await upload(project, me, audio * MB)];
  assert.equal(refused.data.code, "LIMIT_EXCEEDED", JSON.stringify(refused.data));
  assert.equal(accepted.data.code, "UNSUPPORTED_AUDIO"); // the size is fine, and only then is the content read
  await c.withPage(me, project, async (page) => {
    await page.getByRole("button", { name: "Gerir áudio" }).click();
    await page.getByLabel("Substituir").check();
    const text = `Ficheiro (MP3 ou M4A, até ${number(audio)} MB)`;
    await page.getByText(text).first().waitFor({ timeout: 10000 });
    console.log(`${type}, audio: ${refused.status} ${JSON.stringify(refused.data)} with ${audio} MB + 1 byte; ${audio} MB: ${accepted.data.code} | screen: "${text}"`);
  });
}

c.main(async () => {
  await check("free");
  await check("premium");
});
