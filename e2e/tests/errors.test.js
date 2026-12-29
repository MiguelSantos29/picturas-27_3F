// TST-COM-28: every error code that the screen may receive, seen in the browser. The ones
// that are hard to cause are simulated: the server is replaced only in that answer, which
// also carries internal data that must not appear.
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const h = require("../helpers");

const EDIT = "?mode=edit&view=carousel";
const LEAK = "spawn ffmpeg /app/images/users/1/runs/2/out.mp4: connect ECONNREFUSED rabbitmq:5672";
const INTERNAL = /ffmpeg|ffprobe|\/app\/|\/tmp\/|images\/users|rabbitmq|mongo|seaweed|video_tool|ECONN|Traceback|\w+\.(js|py)\b|[A-Z]{4,}_[A-Z]{4,}/;
const shown = { real: new Set(), simulated: new Set() };

const video = (name, options) => h.makeVideo(name, { seconds: 2, ...options });
const convert = (params) => ({ procedure: "convert", params });
const trimOf = ({ _id }) => ({ procedure: "trim", params: { imgId: _id, start: 50, end: 60 } });

async function openPage(t, account, project, query = EDIT) {
  const page = await (await h.newBrowser(t, account)).open(project, query);
  page.setDefaultTimeout(10000);
  return page;
}
// The text is on the screen, and nothing internal with it
async function sees(page, code, text, how = "real") {
  await page.getByText(text).first().waitFor().catch(() => assert.fail(`${code}: "${text}" was not shown`));
  assert.doesNotMatch(await page.locator("body").innerText(), INTERNAL);
  shown[how].add(code);
}
// Answers one kind of request as the server would
const refuse = (page, method, url, status, code, details) => page.route(url, (route) =>
  route.request().method() === method
    ? route.fulfill({ status, json: { code, ...(details && { details }), message: LEAK, cause: LEAK } })
    : route.fallback());
const project1 = async (me, tools = [h.BRIGHTNESS]) => h.newProject(me, [video("a.mp4")], tools);

test("TST-COM-28: requests that the server refuses", async (t) => {
  const me = await h.newAccount();

  await t.test("QUOTA_EXCEEDED", async (t) => {
    const project = await h.newProject(me, [1, 2, 3, 4, 5, 6].map((n) => video(`v${n}.mp4`, { seconds: 1 })), [h.BRIGHTNESS]);
    const page = await openPage(t, me, project);
    await h.apply(page);
    await sees(page, "QUOTA_EXCEEDED", "Esta execução precisa de 6 operações e tens 5 disponíveis hoje.");
  });

  await t.test("INSUFFICIENT_INPUTS, in a run and in each tool", async (t) => {
    const project = await h.newProject(me, [h.makeImage("i.png")], [convert({ video: { format: "mp4", quality: "high" } })]);
    const page = await openPage(t, me, project);
    await page.getByRole("button", { name: "Apply" }).click();
    await sees(page, "INSUFFICIENT_INPUTS", "Nenhuma ferramenta se aplica aos ficheiros deste projeto.");
    // The tools of video come to a project of images inside a preset
    const headers = me.headers;
    for (const [name, tool] of [["som", "audio_remove"], ["m4a", "audio_extract"], ["junta", "merge"]]) {
      const preset = await h.api.post(`users/${me.id}/presets`,
        { name, tools: [h.BRIGHTNESS, { procedure: tool, params: tool === "merge" ? {} : { target: "each" } }] }, { headers });
      assert.equal(preset.status, 201, JSON.stringify(preset.data));
      await page.reload();
      await page.getByRole("button", { name: "Conjuntos" }).click();
      const dialog = page.getByRole("dialog", { name: "Conjuntos de ferramentas" });
      await dialog.getByRole("tab", { name: "Meus conjuntos" }).click();
      await dialog.getByRole("button", { name: "Aplicar" }).first().click();
      await sees(page, `INSUFFICIENT_INPUTS:${tool}`, tool === "merge"
        ? "São precisos pelo menos 2 vídeos para usar esta ferramenta." : "Esta ferramenta precisa de pelo menos um vídeo.");
      await h.api.delete(`users/${me.id}/presets/${(preset.data.preset ?? preset.data)._id}`, { headers });
    }
  });

  await t.test("INVALID_CHAIN", async (t) => {
    const frames = { procedure: "extract_frames", params: { mode: "count", count: 2, format: "png" } };
    const page = await openPage(t, me, await project1(me, [frames]));
    await page.getByRole("button", { name: "Converter formato" }).click();
    await sees(page, "INVALID_CHAIN", 'Não é possível usar "Extrair fotogramas" com "Converter formato". Retira uma delas.');
  });

  await t.test("LIMIT_EXCEEDED in a merge, and in a file with UNSUPPORTED_AUDIO", async (t) => {
    const project = await h.newProject(me, ["l1.mp4", "l2.mp4"].map((name) => video(name, { seconds: 35, size: "160x120" })), []);
    const page = await openPage(t, me, project);
    await page.getByRole("button", { name: "Juntar vídeos" }).click();
    await sees(page, "LIMIT_EXCEEDED", "O total é 70 s e o limite do teu perfil é 60 s.");
    await page.keyboard.press("Escape");

    await page.getByRole("button", { name: "Gerir áudio" }).click();
    const screen = page.getByRole("dialog", { name: "Gerir áudio" });
    await screen.getByLabel("Substituir").check();
    const folder = path.dirname(video("folder.mp4"));
    fs.writeFileSync(path.join(folder, "text.mp3"), "this is a text");
    fs.writeFileSync(path.join(folder, "large.mp3"), Buffer.alloc(51 * 1024 * 1024));
    for (const [name, code, text] of [
      ["text.mp3", "UNSUPPORTED_AUDIO", "O ficheiro de áudio não é válido. Usa MP3 ou M4A."],
      ["large.mp3", "LIMIT_EXCEEDED:audio_replace", "O ficheiro tem 51 MB e o limite do teu perfil é 50 MB."],
    ]) {
      const chooser = page.waitForEvent("filechooser");
      await screen.getByRole("button", { name: "Escolher" }).click();
      await (await chooser).setFiles(path.join(folder, name));
      await sees(page, code, text);
    }
  });

  await t.test("PRESET_TOO_SMALL and PRESET_LIMIT", async (t) => {
    const project = await h.newProject(me, [video("a.mp4")], ([a]) => [h.BRIGHTNESS, { ...trimOf(a), params: { imgId: a._id, start: 0, end: 1 } }]);
    const contrast = { procedure: "contrast", params: { contrastFactor: 1.2 } };
    let page = await openPage(t, me, project);
    const savePreset = async (name) => {
      await page.getByRole("button", { name: "Conjuntos" }).click();
      const dialog = page.getByRole("dialog", { name: "Conjuntos de ferramentas" });
      await dialog.getByPlaceholder("Nome do conjunto").fill(name);
      await dialog.getByRole("button", { name: "Guardar" }).click();
    };
    await savePreset("um");
    await sees(page, "PRESET_TOO_SMALL", "Um conjunto precisa de pelo menos 2 ferramentas que se possam guardar.");
    // Four are saved in another tab after this one read the list
    page = await openPage(t, me, await project1(me, [h.BRIGHTNESS, contrast]));
    for (let n = 1; n <= 4; n++) {
      const { status } = await h.api.post(`users/${me.id}/presets`, { name: `p${n}`, tools: [h.BRIGHTNESS, contrast] }, { headers: me.headers });
      assert.equal(status, 201);
    }
    await savePreset("cinco");
    await sees(page, "PRESET_LIMIT", "Já tens 4 conjuntos guardados. Elimina um para guardares outro.");
  });

  await t.test("a corrupted video in the upload", async (t) => {
    const page = await openPage(t, me, await project1(me, []));
    await page.getByRole("button", { name: "Import" }).click();
    const dialog = page.getByRole("dialog", { name: "Import" });
    await dialog.locator("input[type=file]").setInputFiles(h.sample("corrupted.mp4"));
    const answer = page.waitForResponse((r) => r.request().method() === "POST" && r.url().endsWith("/video"));
    await dialog.getByRole("button", { name: "Add" }).click();
    assert.equal((await answer).status(), 400);
    await page.getByText("Erro ao carregar imagens").first().waitFor();
    const text = await page.locator("body").innerText();
    t.diagnostic(text.slice(text.indexOf("Erro ao carregar imagens")).split("\n").slice(0, 3).join(" | "));
    assert.doesNotMatch(text, INTERNAL);
  });
});

test("TST-COM-28: simulated answers to a request", async (t) => {
  const me = await h.newAccount();
  const project = await project1(me);

  await t.test("a run that is not accepted", async (t) => {
    const page = await openPage(t, me, project);
    for (const [status, code, text] of [
      [403, "PERMISSION_DENIED", "Não tens permissão para fazer isto neste projeto."],
      [409, "PROJECT_BUSY", "Este projeto já está a ser processado. Espera que termine ou cancela."],
      [409, "RUN_CANCELLED", "As operações foram devolvidas."],
      [503, "SOURCE_UNAVAILABLE", "Não foi possível ler os ficheiros do projeto. Tenta novamente."],
      [503, "PROCESSING_TIMEOUT", "O processamento parou por falta de resposta."],
      [503, "PROCESSING_INTERRUPTED", "O processamento foi interrompido. Tenta novamente."],
      [507, "INSUFFICIENT_STORAGE", "Não há espaço suficiente para processar. Tenta mais tarde."],
      [500, "SOMETHING_NEW", "Não foi possível processar o ficheiro."], // a code without a text
    ]) {
      await page.unrouteAll();
      await refuse(page, "POST", /\/process$/, status, code);
      await h.apply(page);
      await sees(page, code, text, "simulated");
    }
    // The gateway without an answer from the service
    for (const text of ["mensagem fallback", "Projects service unavailable"]) {
      await page.unrouteAll();
      await page.reload();
      await page.route(/\/process$/, (route) => route.request().method() === "POST" ? route.fulfill({ status: 500, json: text }) : route.fallback());
      await h.apply(page);
      await page.getByText(/^Ocorreu um erro ao processar o projeto/).first().waitFor();
      assert.equal(await page.getByText(text).count(), 0);
    }
    assert.equal(await h.remaining(me), 5);
  });

  await t.test("a tool that is not accepted", async (t) => {
    const page = await openPage(t, me, project);
    for (const [status, code, text, details] of [
      [400, "INVALID_PARAMETERS", "A configuração desta ferramenta não é válida.", { tool: "convert" }],
      [403, "PROFILE_NOT_ALLOWED", "Precisas de uma conta para editar vídeo."],
      [400, "UNSUPPORTED_TARGET_FORMAT", "Este formato não está disponível. Escolhe MP4, MOV ou WebM.", { formats: ["mp4", "mov", "webm"] }],
      [400, "INSUFFICIENT_INPUTS:audio_replace", "Esta ferramenta precisa de pelo menos um vídeo.", { tool: "audio_replace" }],
    ]) {
      await page.unrouteAll();
      await refuse(page, "POST", /\/process\/estimate/, status, code.split(":")[0], details);
      await page.getByRole("button", { name: "Converter formato" }).click();
      await sees(page, code, text, "simulated");
      await page.keyboard.press("Escape");
    }
  });

  await t.test("RUN_FINISHED: cancelled too late", async (t) => {
    const long = await h.newProject(me, [video("long.mp4", { seconds: 20, size: "1280x720" })], [h.BRIGHTNESS]);
    const page = await openPage(t, me, long);
    await refuse(page, "DELETE", /\/process$/, 409, "RUN_FINISHED");
    await h.apply(page);
    await page.getByRole("button", { name: "Cancelar a execução" }).click();
    await sees(page, "RUN_FINISHED", "A execução já terminou ou está a guardar os resultados.", "simulated");
    await long.ended();
  });
});

const FAILURES = {
  PROCESSING_FAILED: "Não foi possível processar o ficheiro.",
  NO_AUDIO_STREAM: "O vídeo não tem som.",
  OUTPUT_CHECK_FAILED: "O resultado ficou com erros e foi descartado.",
  INSUFFICIENT_STORAGE: "Não há espaço suficiente para processar. Tenta mais tarde.",
  PROCESSING_TIMEOUT: "O processamento parou por falta de resposta.",
  PROCESSING_INTERRUPTED: "O processamento foi interrompido. Tenta novamente.",
  INVALID_VIDEO: "O vídeo está corrompido ou não pode ser lido.",
  INVALID_TRIM: "O recorte não é válido para a duração deste vídeo.",
  INVALID_SPEED: "A velocidade está fora dos valores permitidos.",
  INVALID_EXTRACTION: "Não é possível extrair essas imagens deste vídeo (máximo de 100).",
  UNSUPPORTED_EFFECT: "Um dos efeitos não está disponível para este ficheiro.",
};

test("TST-COM-28: files that fail in a run", async (t) => {
  const me = await h.newAccount();
  const broken = path.join(path.dirname(video("folder.mp4")), "broken.png");
  fs.writeFileSync(broken, fs.readFileSync(h.makeImage("whole.png")).subarray(0, 900));
  const files = [video("trim.mp4"), video("speed.mp4"), video("mute.mp4", { sound: 0 }), broken];
  const project = await h.newProject(me, files, (all) => [
    h.BRIGHTNESS, trimOf(all[0]), { procedure: "speed", params: { imgId: all[1]._id, factor: 9 } },
    { procedure: "audio_extract", params: { target: "one", imgId: all[2]._id } },
  ]);
  const page = await openPage(t, me, project);
  await h.apply(page);
  const notice = page.getByRole("alertdialog").filter({ hasText: "A execução falhou" });
  await notice.waitFor({ timeout: 60000 });
  const expected = { "trim.mp4": "INVALID_TRIM", "speed.mp4": "INVALID_SPEED", "mute.mp4": "NO_AUDIO_STREAM", "broken.png": "PROCESSING_FAILED" };
  assert.deepEqual((await notice.getByRole("listitem").allInnerTexts()).sort(),
    Object.entries(expected).map(([name, code]) => `${name}: ${FAILURES[code]}`).sort());
  for (const code of Object.values(expected)) await sees(page, code, FAILURES[code]);
});

test("TST-COM-28: simulated failures of a run and of a preview", async (t) => {
  const me = await h.newAccount();
  const project = await project1(me);
  const codes = Object.keys(FAILURES);
  const page = await openPage(t, me, project);

  // The page reads the last run when it opens
  await page.route(/\/process\/run/, (route) => route.fulfill({ json: {
    runId: "0123456789abcdef01234567", status: "failed", stage: null, percent: 0, refunded: 2, startedByMe: true,
    failed: [{ imgId: null, name: null, code: "PROCESSING_INTERRUPTED", message: LEAK },
      ...codes.map((code, i) => ({ imgId: String(i), name: `v${i}.mp4`, code, message: LEAK }))],
  } }));
  let socket;
  await page.routeWebSocket(/socket\.io/, (ws) => { ws.connectToServer(); socket = ws; });
  await page.reload();
  const notice = page.getByRole("alertdialog");
  await notice.waitFor();
  assert.deepEqual(await notice.getByRole("listitem").allInnerTexts(),
    [FAILURES.PROCESSING_INTERRUPTED, ...codes.map((code, i) => `v${i}.mp4: ${FAILURES[code]}`)]);
  for (const code of codes) await sees(page, code, FAILURES[code], "simulated");
  await notice.getByRole("button", { name: "Fechar" }).click();

  for (const code of codes) {
    socket.send(`42${JSON.stringify(["preview-error", { error_code: code, message: LEAK }])}`);
    await page.getByText("Falha na pré-visualização").first().waitFor();
    await sees(page, code, FAILURES[code], "simulated");
  }
});

test("TST-COM-28: a preview that fails", async (t) => {
  const me = await h.newAccount();
  const page = await openPage(t, me, await h.newProject(me, [video("a.mp4")], ([a]) => [trimOf(a)]));
  await page.getByRole("button", { name: "Gerir áudio" }).click();
  await page.getByRole("button", { name: "Pré-visualizar" }).click();
  await page.getByText("Falha na pré-visualização").first().waitFor({ timeout: 30000 });
  await sees(page, "INVALID_TRIM", FAILURES.INVALID_TRIM);
});

test("TST-COM-28: no code was left out", (t) => {
  const source = fs.readFileSync(path.join(__dirname, "../../frontend/lib/error-messages.ts"), "utf8");
  const table = source.slice(source.indexOf("ERROR_TEXTS"), source.indexOf("\n};", source.indexOf("ERROR_TEXTS")));
  const codes = [...table.matchAll(/^ {2}"?([A-Z_]+(?::\w+)?)"?:/gm)].map(([, code]) => code);
  assert.ok(codes.length > 25);
  assert.deepEqual(codes.filter((code) => !shown.real.has(code) && !shown.simulated.has(code)), []);
  const only = codes.filter((code) => !shown.real.has(code));
  t.diagnostic(`real: ${codes.filter((code) => shown.real.has(code)).join(" ")}`);
  t.diagnostic(`only simulated: ${only.join(" ")}`);
});
