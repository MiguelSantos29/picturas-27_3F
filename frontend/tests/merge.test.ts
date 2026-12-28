import test from "node:test";
import assert from "node:assert/strict";
import {
  adjustmentText, errorText, MERGE_TEXTS, operationsText, presetAppliedText, presetSavedText,
} from "../lib/error-messages";
import { mergeOrder, move, runParts, toggle } from "../lib/merge";
import type { ProjectImage } from "../lib/projects";

const file = (id: string, name: string) => ({ _id: id, name, url: "" }) as ProjectImage;
const files = [file("v1", "1.mp4"), file("i1", "1.png"), file("v2", "2.mov"), file("v3", "3.webm")];
const merge = (...order: string[]) => ({ procedure: "merge" as const, params: { order } });
const brightness = { procedure: "brightness" as const, params: { brightness: 1.3 } };

test("TST-MERGE-01: the list starts with every video, in the order of the project", () => {
  assert.deepEqual(mergeOrder(files, []), ["v1", "v2", "v3"]);
  assert.deepEqual(mergeOrder(files, [merge("v3", "gone", "v1")]), ["v3", "v1"]);
});

test("TST-MERGE-02: a video moves one place and stops at the ends", () => {
  assert.deepEqual(move(["v1", "v2", "v3"], "v3", "up"), ["v1", "v3", "v2"]);
  assert.deepEqual(move(["v1", "v2"], "v1", "up"), ["v1", "v2"]);
  assert.deepEqual(move(["v1", "v2"], "v2", "down"), ["v1", "v2"]);
});

test("TST-MERGE-03: a video that comes back goes to the end", () => {
  const without = toggle(["v1", "v2", "v3"], "v2");
  assert.deepEqual(without, ["v1", "v3"]);
  assert.deepEqual(toggle(without, "v2"), ["v1", "v3", "v2"]);
});

test("TST-MERGE-06: the adjustments of a video", () => {
  assert.equal(adjustmentText({ resolution: "1920x1080", bars: true, fps: 30, silence: true }),
    "1920×1080 com barras, 30 fps, silêncio");
  assert.equal(adjustmentText({ fps: 22.68 }), "22,7 fps");
  assert.equal(MERGE_TEXTS.totalDuration(50, 60), "Duração total: 50 s de 60 s");
  assert.equal(MERGE_TEXTS.totalSize(72.04, null), "Tamanho total: 72 MB");
});

test("TST-COM-06: the number of operations", () => {
  assert.equal(operationsText(1), "Esta execução gasta 1 operação.");
  assert.equal(operationsText(4), "Esta execução gasta 4 operações.");
});

test("TST-MERGE-23: the texts name the tools and the limit", () => {
  assert.equal(errorText("INVALID_CHAIN", { tools: ["merge", "extract_frames"] }),
    'Não é possível usar "Juntar vídeos" com "Extrair fotogramas". Retira uma delas.');
  assert.equal(errorText("LIMIT_EXCEEDED", { value: 60.1, max: 60, unit: "s" }),
    "O total é 60,1 s e o limite do teu perfil é 60 s.");
  assert.match(errorText("INSUFFICIENT_INPUTS", { tool: "merge" }), /pelo menos 2 vídeos/);
  assert.match(errorText("INSUFFICIENT_INPUTS"), /Nenhuma ferramenta/);
});

test("TST-COM-17: the merge is one more part of the progress", () => {
  assert.equal(runParts(files, [brightness]), 4);
  assert.equal(runParts(files, [brightness, merge("v1", "v2", "v3")]), 5);
  // Without effects only the merge works; a video that stays out is copied by the worker
  assert.equal(runParts(files, [merge("v1", "v2", "v3")]), 1);
  assert.equal(runParts(files, [merge("v1", "v2")]), 2);
  assert.equal(runParts(files, [{ procedure: "trim", params: { imgId: "v1", start: 0, end: 1 } }, merge("v1", "v2", "v3")]), 2);
});

test("TST-COM-33, TST-COM-34: the notices name the tools that a preset leaves out", () => {
  assert.equal(presetSavedText([]), "Conjunto guardado.");
  assert.equal(presetSavedText(["trim", "speed"]),
    "Conjunto guardado sem Recorte temporal e Velocidade, porque dependem de ficheiros deste projeto.");
  assert.equal(presetAppliedText(["trim"], true),
    "Conjunto aplicado sem Recorte temporal, porque depende de um ficheiro de outro projeto.");
  assert.match(presetAppliedText(["trim"], false), /^O conjunto não foi aplicado/);
});
