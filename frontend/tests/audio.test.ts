import test from "node:test";
import assert from "node:assert/strict";
import { audioTool, hasNoSound, replacedBy, targetOf, withAudioTool } from "../lib/audio";
import { audioErrorText, errorText, presetSavedText, removedToolText } from "../lib/error-messages";
import { runParts } from "../lib/merge";
import type { ProjectImage } from "../lib/projects";

const video = (id: string, audio_codec: string | null = "aac") =>
  ({ _id: id, name: `${id}.mp4`, url: "", media_type: "video", video: { audio_codec } }) as ProjectImage;
const image = { _id: "i1", name: "i.png", url: "" } as ProjectImage;
const brightness = { procedure: "brightness" as const, params: { brightness: 1.3 } };
const merge = { procedure: "merge" as const, params: { order: ["v1", "v2"] } };

test("TST-AUDIO-01, TST-AUDIO-02: each mode and target gives its tool", () => {
  assert.deepEqual(audioTool("audio_remove", "each"), { procedure: "audio_remove", params: { target: "each" } });
  assert.deepEqual(audioTool("audio_extract", "v1", "x"), { procedure: "audio_extract", params: { target: "one", imgId: "v1" } });
  assert.deepEqual(audioTool("audio_replace", "final", "x"), { procedure: "audio_replace", params: { target: "final", audioId: "x" } });
  for (const target of ["each", "final", "v1"]) assert.equal(targetOf(audioTool("audio_remove", target).params), target);
});

test("TST-AUDIO-16: a new tool only replaces the ones of the same videos", () => {
  const [v1, v2, final] = [audioTool("audio_remove", "v1"), audioTool("audio_replace", "v2", "x"), audioTool("audio_remove", "final")];
  const tools = [brightness, v1, v2, merge, final];
  assert.deepEqual(replacedBy(tools, audioTool("audio_extract", "v1")), [v1]);
  assert.deepEqual(replacedBy(tools, audioTool("audio_remove", "v3")), []);
  const all = audioTool("audio_remove", "each");
  assert.deepEqual(withAudioTool(tools, all), [brightness, merge, final, all]);
  const song = audioTool("audio_replace", "final", "y");
  assert.deepEqual(withAudioTool(tools, song), [brightness, v1, v2, merge, song]);
});

test("TST-AUDIO-03: only a video known to have no sound is marked", () => {
  assert.deepEqual([video("a"), video("b", null), image, { ...video("c"), video: undefined }].map(hasNoSound), [false, true, false, false]);
});

test("TST-AUDIO-10, TST-AUDIO-11, TST-AUDIO-31: the texts of the errors", () => {
  assert.equal(errorText("UNSUPPORTED_AUDIO"), "O ficheiro de áudio não é válido. Usa MP3 ou M4A.");
  assert.equal(errorText("LIMIT_EXCEEDED", { tool: "audio_replace", value: 51, max: 50, unit: "MB" }),
    "O ficheiro tem 51 MB e o limite do teu perfil é 50 MB.");
  const response = { data: { code: "LIMIT_EXCEEDED", details: { limit: "size", value: 50.1, max: 50, unit: "MB" } } };
  assert.equal(audioErrorText({ isAxiosError: true, response }), "O ficheiro tem 50,1 MB e o limite do teu perfil é 50 MB.");
  assert.equal(audioErrorText({ isAxiosError: true }), "Não foi possível carregar o ficheiro. Tenta novamente.");
  assert.equal(errorText("INSUFFICIENT_INPUTS", { tool: "audio_remove" }), "Esta ferramenta precisa de pelo menos um vídeo.");
  assert.equal(errorText("INVALID_CHAIN", { tools: ["merge", "audio_extract"] }),
    'Não é possível usar "Juntar vídeos" com "Extrair áudio". Retira uma delas.');
});

test("TST-AUDIO-30: the notice says why the tool left", () => {
  assert.equal(removedToolText({ procedure: "audio_remove", reason: "VIDEO_DELETED", name: "a.mp4" }),
    "Remover áudio foi retirada, porque o vídeo a.mp4 já não existe.");
  assert.equal(removedToolText({ procedure: "audio_remove", reason: "NO_VIDEOS" }),
    "Remover áudio foi retirada, porque o projeto já não tem vídeos.");
  assert.equal(removedToolText({ procedure: "audio_replace", reason: "NO_FINAL_VIDEO" }),
    "Substituir áudio foi retirada, porque o projeto já não tem vídeo final.");
});

test("TST-COM-33: the notices of a preset with audio", () => {
  assert.equal(presetSavedText(["audio_replace", "trim"]),
    "Conjunto guardado sem Substituir áudio e Recorte temporal, porque dependem de ficheiros deste projeto.");
  assert.equal(presetSavedText([], ["audio_remove", "audio_extract"]),
    "Conjunto guardado sem Remover áudio e Extrair áudio, porque não podem aplicar-se as duas a todos os vídeos.");
  assert.equal(presetSavedText([], [], ["audio_remove"]), "No conjunto, Remover áudio passa a aplicar-se a todos os vídeos.");
});

test("TST-COM-17: the parts of the progress with audio", () => {
  const imgs = [video("v1"), video("v2", null), image];
  const remove = audioTool("audio_remove", "each");
  assert.equal(runParts(imgs, [remove]), 2, "the image is only copied");
  assert.equal(runParts(imgs, [merge, remove]), 2, "v2 goes straight to the merge");
  assert.equal(runParts(imgs, [merge, audioTool("audio_replace", "final", "x")]), 1);
  assert.equal(runParts(imgs, [merge, audioTool("audio_replace", "v2", "x")]), 2);
});
