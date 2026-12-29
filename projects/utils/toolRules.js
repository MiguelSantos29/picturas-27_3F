// Rules of the phase 3 tools, in one place (DA-10): accepted values, order, combinations,
// limits, cost, totals and what each video becomes. The routes that add, change, reorder,
// estimate and run all use them. Convert already has its place in the order and in the
// combinations; its values are not accepted yet.
// Errors are codes: the texts and the names of the tools are in the frontend.
const { VIDEO_LIMITS, isVideoMedia, videoPipeline } = require("./video");

const MIB = 1024 * 1024;
const MIN_VIDEOS = 2;
// Accepted above the limit of the total duration
const DURATION_TOLERANCE_S = 0.1;

const positive = (name, byDefault) => (Number(process.env[name]) > 0 ? Number(process.env[name]) : byDefault);
const DISK_BITS_PER_PIXEL = positive("MERGE_DISK_BITS_PER_PIXEL", 1);
const DISK_MARGIN_MB = positive("MERGE_DISK_MARGIN_MB", 100);

const STATUS = {
  PROFILE_NOT_ALLOWED: 403,
  INVALID_CHAIN: 400,
  INVALID_PARAMETERS: 400,
  INSUFFICIENT_INPUTS: 400,
  LIMIT_EXCEEDED: 400,
  UNSUPPORTED_AUDIO: 415,
};

class RuleError extends Error {
  constructor(code, details, status = STATUS[code]) {
    super(code);
    this.code = code;
    this.details = details;
    this.status = status;
  }
}

// ------------------------------------------------------------ order and combinations

// Effects come first and keep the order of the user (REQ-F3-COM-003)
function step({ procedure, params }) {
  if (["audio_remove", "audio_replace"].includes(procedure)) return params?.target === "final" ? 3 : 1;
  return { merge: 2, convert: 4, audio_extract: 5, extract_frames: 5 }[procedure] ?? 0;
}

const ONLY_ONE = ["merge", "convert"];
const INCOMPATIBLE = [
  ["audio_extract", "merge"],
  ["audio_extract", "convert"],
  ["audio_extract", "extract_frames"],
  ["extract_frames", "merge"],
  ["extract_frames", "convert"],
  ["extract_frames", "audio_remove"],
  ["extract_frames", "audio_replace"],
];

function checkCombination(tools) {
  const used = tools.map((tool) => tool.procedure);
  for (const name of ONLY_ONE) {
    if (used.indexOf(name) !== used.lastIndexOf(name)) throw new RuleError("INVALID_CHAIN", { tools: [name, name] });
  }
  for (const pair of INCOMPATIBLE) {
    if (pair.every((name) => used.includes(name))) throw new RuleError("INVALID_CHAIN", { tools: pair });
  }
}

const inOrder = (tools) =>
  [...tools].sort((a, b) => step(a) - step(b)).map((tool, position) => ({ ...tool, position }));

// -------------------------------------------------------------------- accepted values

const sameOrder = (a, b) => String(a?.params?.order) === String(b.order);

function checkFields(tool, params, accepted) {
  const invalid = new RuleError("INVALID_PARAMETERS", { tool });
  if (!params || typeof params !== "object" || Array.isArray(params)) throw invalid;
  if (Object.keys(params).some((name) => !accepted.includes(name))) throw invalid;
  return invalid;
}

function mergeParams(params, { imgs, before }) {
  const invalid = checkFields("merge", params, ["order"]);

  const videos = imgs.filter(isVideoMedia).map((img) => String(img._id));
  const order = params.order === undefined ? videos : params.order;
  if (!Array.isArray(order) || new Set(order).size !== order.length || order.some((id) => !videos.includes(id))) throw invalid;
  // A list left short by a deleted video does not get in the way of other changes: only
  // the run refuses it
  if (order.length < MIN_VIDEOS && !sameOrder(mergeOf(before), { order })) throw tooFewVideos();
  return { order };
}
const tooFewVideos = () => new RuleError("INSUFFICIENT_INPUTS", { tool: "merge" });
const mergeOf = (tools) => tools.find((tool) => tool.procedure === "merge");

const AUDIO_TOOLS = ["audio_remove", "audio_replace", "audio_extract"];
const isAudio = ({ procedure }) => AUDIO_TOOLS.includes(procedure);

// Checks an audio tool: all the videos, one of them or the final video (REQ-F3-AUDIO-002)
const audioParams = (tool, targets) => (params, { imgs, tools, audios }) => {
  const replaces = tool === "audio_replace";
  const invalid = checkFields(tool, params, ["target", "imgId", ...(replaces ? ["audioId"] : [])]);
  const videos = imgs.filter(isVideoMedia).map((img) => String(img._id));
  if (videos.length === 0) throw new RuleError("INSUFFICIENT_INPUTS", { tool });

  const { target = "each", imgId, audioId } = params;
  if (!targets.includes(target)) throw invalid;
  if (target === "final" && !mergeOf(tools)) throw invalid;
  if (target === "one" ? !videos.includes(imgId) : imgId !== undefined) throw invalid;
  // Only what was uploaded to this project (REQ-F3-AUDIO-026)
  if (replaces && !audios.some((audio) => String(audio._id) === audioId && !audio.discarded)) throw invalid;
  return { target, ...(target === "one" && { imgId }), ...(replaces && { audioId }) };
};

// Each video has at most one audio tool, and the final video is one more (REQ-F3-AUDIO-016)
function checkAudioTargets(tools) {
  const audio = tools.filter(isAudio);
  const overlap = ({ params: a }, { params: b }) =>
    a.target === "final" || b.target === "final" ? a.target === b.target
      : a.target === "each" || b.target === "each" || a.imgId === b.imgId;
  audio.forEach((tool, i) => {
    const other = audio.slice(0, i).find((previous) => overlap(previous, tool));
    if (other) throw new RuleError("INVALID_CHAIN", { tools: [other.procedure, tool.procedure] });
  });
  return tools;
}

// The phase 3 tools that exist, with what checks and completes their values
const F3_TOOLS = {
  merge: mergeParams,
  audio_remove: audioParams("audio_remove", ["each", "one", "final"]),
  audio_replace: audioParams("audio_replace", ["each", "one", "final"]),
  audio_extract: audioParams("audio_extract", ["each", "one"]),
};
const isF3 = ({ procedure }) => Object.hasOwn(F3_TOOLS, procedure);
const hasF3 = (tools) => tools.some(isF3);

// Checked, completed and in the fixed order. `before` are the tools the project already
// had and `audios` the ones uploaded to it. Without phase 3 tools nothing changes.
function prepareTools(tools, imgs, before = [], audios = []) {
  if (!hasF3(tools)) return tools;
  checkCombination(tools);
  const context = { imgs, before, tools, audios };
  return checkAudioTargets(inOrder(tools).map((tool) =>
    (isF3(tool) ? { ...tool, params: F3_TOOLS[tool.procedure](tool.params, context) } : tool)));
}

function checkProfile(tools, profile) {
  if (profile === "anonymous" && hasF3(tools)) throw new RuleError("PROFILE_NOT_ALLOWED");
}

// The list follows the videos of the project (REQ-F3-MERGE-004)
function changeOrder(tools, change) {
  const merge = mergeOf(tools);
  if (merge) merge.params = { ...merge.params, order: change(merge.params.order) };
}
const videoAdded = (tools, id) => changeOrder(tools, (order) => [...order, String(id)]);
const videoRemoved = (tools, id) => changeOrder(tools, (order) => order.filter((other) => other !== String(id)));

// A preset applies to every video. Older ones may have a trim or a speed of a video of
// another project, which are left out (REQ-F3-COM-034).
function presetTools(tools) {
  const ofOneVideo = (tool) => ["trim", "speed"].includes(tool.procedure) && tool.params?.imgId;
  return {
    tools: tools.filter((tool) => !ofOneVideo(tool)).map((tool) => (tool.procedure === "merge" ? { ...tool, params: {} } : tool)),
    omitted: [...new Set(tools.filter(ofOneVideo).map((tool) => tool.procedure))],
  };
}

// The audio tools whose target is gone leave the project (REQ-F3-AUDIO-030). `deleted` is
// the video that was just deleted. Returns the tools left and, for the notice, the others.
function dropWithoutTarget(tools, imgs, deleted = null) {
  const removed = [];
  const reasonOf = (tool) => {
    if (!isAudio(tool)) return null;
    if (deleted && tool.params.imgId === String(deleted.id)) return { reason: "VIDEO_DELETED", name: deleted.name };
    if (!imgs.some(isVideoMedia)) return { reason: "NO_VIDEOS" };
    if (tool.params.target === "final" && !mergeOf(tools)) return { reason: "NO_FINAL_VIDEO" };
    return null;
  };
  const left = tools.filter((tool) => {
    const why = reasonOf(tool);
    if (why) removed.push({ procedure: tool.procedure, ...why });
    return !why;
  });
  return { tools: removed.length ? inOrder(left) : tools, removed };
}

const audioIds = (tools) => [...new Set(tools.map((tool) => tool.params?.audioId).filter(Boolean))].map(String);
// Files that no tool uses any more
const droppedAudios = (before, after) => audioIds(before).filter((id) => !audioIds(after).includes(id));

// ---------------------------------------------------------------- cost and permission to copy

const toolFor = (tools, wanted) => tools.find((tool) => isAudio(tool) && wanted(tool.params)) ?? null;
// The audio tool of one video, and the one of the final video
const audioOf = (tools, img) =>
  toolFor(tools, ({ target, imgId }) => target === "each" || (target === "one" && imgId === String(img._id)));
const finalAudio = (tools) => toolFor(tools, ({ target }) => target === "final");

// What the worker does to the sound: nothing at all without an audio tool. `uriOf` gives
// the copy of a replacement audio.
function audioField(tool, uriOf) {
  if (!tool) return {};
  const mode = tool.procedure.replace("audio_", "");
  return { audio: { mode, ...(mode === "replace" && { uri: uriOf(tool.params.audioId) }) } };
}

// Whether a video has sound after its own audio tool
function hasSound(tools, img) {
  const procedure = audioOf(tools, img)?.procedure;
  return procedure === "audio_replace" || (procedure !== "audio_remove" && Boolean(img.video?.audio_codec));
}

// Operations of one video. Removing nothing is free (REQ-F3-AUDIO-008), and an M4A only
// pays what changes the sound (REQ-F3-AUDIO-023). With none, nothing changes in the video.
function videoOperations(tools, img) {
  const pipeline = videoPipeline({ tools }, img._id);
  const audio = audioOf(tools, img);
  if (audio?.procedure === "audio_extract")
    return pipeline.filter(({ procedure }) => ["trim", "speed"].includes(procedure)).length + 1;
  const free = !audio || (audio.procedure === "audio_remove" && !img.video?.audio_codec);
  return pipeline.length + (free ? 0 : 1);
}

// The merge and the audio of the final video
function finalOperations(tools, imgs) {
  const audio = finalAudio(tools);
  const free = !audio || (audio.procedure === "audio_remove" && !mergeList(tools, imgs).some((img) => hasSound(tools, img)));
  return mergeOps(tools) + (free ? 0 : 1);
}

const operationsOf = (tools, imgs) =>
  sum(imgs.filter(isVideoMedia), (img) => videoOperations(tools, img)) + finalOperations(tools, imgs);


// The merge counts one operation, whatever the number of videos
const mergeOps = (tools) => (mergeOf(tools) ? 1 : 0);

// The worker may copy a stream that nothing changed. Without phase 3 tools the results
// stay as they were (REQ-F3-COM-030).
const allowCopy = (tools) => hasF3(tools);

// ----------------------------------------------------------- what each video becomes

const even = (n) => Math.ceil(n / 2) * 2;

// Size of an image turned by PIL with expand=True
function rotated({ width, height }, degrees) {
  const angle = ((degrees % 360) + 360) % 360;
  if (angle % 180 === 0) return { width, height };
  if (angle % 90 === 0) return { width: height, height: width };
  const radians = (angle * Math.PI) / 180;
  const [cos, sin] = [Math.abs(Math.cos(radians)), Math.abs(Math.sin(radians))];
  const span = (size, middle) => Math.ceil(middle + size / 2) - Math.floor(middle - size / 2);
  return { width: span(width * cos + height * sin, width / 2), height: span(width * sin + height * cos, height / 2) };
}

const SIZE_EFFECTS = {
  rotate: (size, { degrees }) => rotated(size, Number(degrees)),
  resize: (_size, { width, height }) => ({ width: Math.trunc(width), height: Math.trunc(height) }),
  cut: (_size, { left, top, right, bottom }) => ({
    width: Math.trunc(right) - Math.trunc(left), height: Math.trunc(bottom) - Math.trunc(top),
  }),
  border: ({ width, height }, { borderWidth }) => ({
    width: width + 2 * Math.trunc(borderWidth), height: height + 2 * Math.trunc(borderWidth),
  }),
};

const DURATION_EFFECTS = {
  trim(duration, { start = 0, end }) {
    const [from, to] = [Number(start), Number(end)];
    const valid = from >= 0 && to > from && from < duration && to <= duration + 1e-3;
    return valid ? Math.min(to, duration) - from : duration;
  },
  speed: (duration, { factor }) => (factor >= 0.25 && factor <= 5 ? duration / factor : duration),
};

// Duration, size and fps after the effects, as Tools/video leaves them. A trim or a speed
// that cannot be applied is ignored: the run starts and that video fails (L4).
function afterEffects(tools, img) {
  const { duration, width, height, fps } = img.video;
  let size = { width, height };
  let seconds = duration;
  const pipeline = videoPipeline({ tools }, img._id);
  // In each pass the trims come before the speeds, and the captions start another pass
  let pass = [];
  const endPass = () => {
    for (const name of ["trim", "speed"]) {
      for (const { params } of pass.filter((tool) => tool.procedure === name)) seconds = DURATION_EFFECTS[name](seconds, params ?? {});
    }
    pass = [];
  };
  for (const tool of pipeline) {
    if (tool.procedure === "subtitles") endPass();
    else pass.push(tool);
  }
  endPass();
  for (const { procedure, params } of pipeline) {
    const next = SIZE_EFFECTS[procedure]?.(size, params ?? {});
    if (next && next.width > 0 && next.height > 0) size = next;
  }
  return {
    img, duration: seconds, width: even(size.width), height: even(size.height), fps: fps || 25, audio: hasSound(tools, img),
  };
}

// ----------------------------------------------------------------------------- merge

const sum = (list, value) => list.reduce((total, item) => total + value(item), 0);
const byId = (imgs, id) => imgs.find((img) => String(img._id) === String(id));
const mergeList = (tools, imgs) => (mergeOf(tools)?.params.order ?? []).map((id) => byId(imgs, id)).filter(Boolean);
// Images added before phase 3 have no size: they count for the margin
const originalSize = (img) => img.video?.size_bytes ?? img.size_bytes ?? 0;

// Rounded up, so that a total above the limit never reads as the limit
const oneDecimal = (n) => Math.ceil(n * 10 - 1e-6) / 10;

const sizeExceeded = (bytes, max) =>
  new RuleError("LIMIT_EXCEEDED", { limit: "size", value: oneDecimal(bytes / MIB), max, unit: "MB" }, 413);

// What the merge does, or the rule that forbids it with the profile of who runs it
function planMerge(tools, imgs, profile) {
  if (!mergeOf(tools)) return null;
  const videos = mergeList(tools, imgs).map((img) => afterEffects(tools, img));
  if (videos.length < MIN_VIDEOS) throw tooFewVideos();

  const { maxDurationS, maxSizeMB } = VIDEO_LIMITS[profile];
  const totalDuration = sum(videos, (video) => video.duration);
  const totalBytes = sum(videos, ({ img }) => originalSize(img));
  if (totalDuration > maxDurationS + DURATION_TOLERANCE_S + 1e-6)
    throw new RuleError("LIMIT_EXCEEDED", { limit: "duration", value: oneDecimal(totalDuration), max: maxDurationS, unit: "s" });
  if (totalBytes > maxSizeMB * MIB)
    throw sizeExceeded(totalBytes, maxSizeMB);
  return { videos, totalDuration, totalBytes };
}

// What changes in each video to fit the first one (REQ-F3-MERGE-006)
function adjustments({ videos }) {
  const [first] = videos;
  const withSound = videos.some((video) => video.audio);
  return videos.map((video) => {
    const scale = Math.min(first.width / video.width, first.height / video.height);
    const fills = video.width * scale > first.width - 1 && video.height * scale > first.height - 1;
    return {
      imgId: String(video.img._id),
      ...((video.width !== first.width || video.height !== first.height) && {
        resolution: `${first.width}x${first.height}`, bars: !fills,
      }),
      ...(Math.abs(video.fps - first.fps) > 0.01 && { fps: first.fps }),
      ...(withSound && !video.audio && { silence: true }),
    };
  }).filter((video) => Object.keys(video).length > 1);
}

// Space a merge needs, in bytes (L15)
function mergeDiskBytes(tools, imgs, { videos, totalDuration }, audios = []) {
  const used = audios.filter((audio) => audioIds(tools).includes(String(audio._id)));
  const pixels = ({ duration, width, height, fps }) => duration * width * height * fps;
  const listed = new Set(videos.map(({ img }) => String(img._id)));
  const separate = imgs.filter((img) => isVideoMedia(img) && !listed.has(String(img._id)));
  const produced = sum(videos, pixels)
    + 0.5 * pixels({ ...videos[0], duration: totalDuration })
    + 0.5 * sum(separate, (img) => pixels(afterEffects(tools, img)));
  return sum(imgs, originalSize) + sum(used, (audio) => audio.size_bytes) + (produced * DISK_BITS_PER_PIXEL) / 8 + DISK_MARGIN_MB * MIB;
}

// Up to 80 characters of the project name. They are never cut in the middle, because half an
// emoji is not valid text. File names have at most 255 bytes: 240, and the rest of the name.
function finalName(projectName) {
  const clean = String(projectName ?? "").replace(/[\p{Cc}\p{Cs}]/gu, "").replace(/[/\\:*?"<>|]/g, "_").trim();
  let name = "";
  for (const { segment } of [...new Intl.Segmenter().segment(clean)].slice(0, 80)) {
    if (Buffer.byteLength(name + segment) > 240) break;
    name += segment;
  }
  return `${name ? `${name}-final` : "video-final"}.mp4`;
}

module.exports = {
  RuleError, checkProfile, prepareTools, hasF3, mergeOf, videoAdded, videoRemoved, presetTools,
  dropWithoutTarget, audioIds, droppedAudios, audioOf, finalAudio, audioField, videoOperations, finalOperations, operationsOf,
  mergeOps, allowCopy, planMerge, adjustments, mergeDiskBytes, finalName, sizeExceeded,
};
