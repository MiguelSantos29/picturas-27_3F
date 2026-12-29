import test from "node:test";
import assert from "node:assert/strict";
import { currentFormat, PRESETS, sameFormat, startingChoice } from "../lib/convert";
import { CONVERT_TEXTS, errorText } from "../lib/error-messages";
import { runParts } from "../lib/merge";
import type { ProjectImage, VideoInfo } from "../lib/projects";
import type { ConvertToolParams } from "../lib/tool-types";

const info = { video_codec: "h264", audio_codec: "aac", format_name: "mov,mp4,m4a,3gp,3g2,mj2", major_brand: "isom" };
const file = (id: string, name: string, video?: object) =>
  ({ _id: id, name, url: "", ...(video && { video: { ...info, ...video } as unknown as VideoInfo }) }) as ProjectImage;
const mp4 = file("v1", "praia.mp4", {});
const mov = file("v2", "festa.mov", { major_brand: "qt  ", audio_codec: null });
const webm = file("v3", "a.webm", { format_name: "matroska,webm", major_brand: undefined, video_codec: "vp9", audio_codec: "opus" });
const image = file("i1", "a.png");
const convert = (params: ConvertToolParams) => ({ procedure: "convert" as const, params });

test("TST-CONVERT-01: the current format comes from the content", () => {
  assert.deepEqual([mp4, mov, webm].map(currentFormat), ["MP4 (H.264/AAC)", "MOV (H.264)", "WebM (VP9/Opus)"]);
  assert.equal(currentFormat(file("v4", "wrong name.mp4", { major_brand: "qt" })), "MOV (H.264/AAC)");
  assert.equal(currentFormat(image), "—");
});

test("TST-CONVERT-04: Web and Mobile are MP4 with the medium and the low quality", () => {
  assert.deepEqual(PRESETS, { Web: { format: "mp4", quality: "medium" }, Mobile: { format: "mp4", quality: "low" } });
});

test("the screen starts with the saved choice, or with MP4 for the videos only", () => {
  assert.deepEqual(startingChoice([mp4, image], []), { video: { format: "mp4", quality: "high" } });
  assert.deepEqual(startingChoice([image], []), {});
  assert.deepEqual(startingChoice([mp4], [convert({ image: { format: "webp" } })]), { image: { format: "webp" } });
});

test("TST-CONVERT-05: the notice is only for the same container, when it still costs", () => {
  const videos = [mp4, mov, webm].map(({ _id }) => ({ imgId: _id, mode: "reencode" as const, estimatedBytes: 1 }));
  const chosen = { video: { format: "mp4" as const, quality: "low" as const } };
  assert.deepEqual(sameFormat([mp4, mov, webm], chosen, videos).map((v) => v.name), ["praia.mp4"]);
  assert.deepEqual(sameFormat([mp4], chosen, [{ imgId: "v1", mode: "unchanged", estimatedBytes: 1 }]), []);
  assert.deepEqual(sameFormat([mp4], chosen, [{ imgId: null, mode: "reencode", estimatedBytes: 1 }]), []);
  assert.equal(CONVERT_TEXTS.sameFormat("praia.mp4"), "praia.mp4: Este vídeo já está neste formato. A conversão conta 1 operação.");
});

test("TST-CONVERT-14, TST-COM-04: the texts of the errors", () => {
  assert.equal(errorText("UNSUPPORTED_TARGET_FORMAT", { formats: ["mp4", "mov", "webm"] }),
    "Este formato não está disponível. Escolhe MP4, MOV ou WebM.");
  assert.equal(errorText("INVALID_CHAIN", { tools: ["extract_frames", "convert"] }),
    'Não é possível usar "Extrair fotogramas" com "Converter formato". Retira uma delas.');
});

test("TST-COM-17: the parts of the progress with a conversion", () => {
  const both = convert({ video: { format: "webm", quality: "high" }, image: { format: "png" } });
  const videoOnly = convert({ video: { format: "webm", quality: "high" } });
  const merge = { procedure: "merge" as const, params: { order: ["v1", "v2"] } };
  assert.equal(runParts([mp4, image], [both]), 2);
  assert.equal(runParts([mp4, image], [videoOnly]), 1);
  // What the merge reads is not converted: only the separate video, the image and the final one
  assert.equal(runParts([mp4, mov, webm, image], [merge, both]), 3);
});
