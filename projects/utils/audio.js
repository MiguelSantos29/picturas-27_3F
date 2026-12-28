// Replacement audio: limits, upload and checks (REQ-F3-AUDIO-009 to 011). The content
// decides what a file is, never its name or the type the browser sends.
const { execFile, spawn } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");
const multer = require("multer");
const { Transform } = require("stream");
const { pipeline } = require("stream/promises");
const { v4: uuidv4 } = require("uuid");

const megabytes = (name) => (Number(process.env[name]) > 0 ? Number(process.env[name]) : 50);
const AUDIO_LIMITS_MB = {
  free: megabytes("AUDIO_FREE_MAX_SIZE_MB"),
  premium: megabytes("AUDIO_PREMIUM_MAX_SIZE_MB"),
};

// Codecs of each accepted format, by the name ffmpeg gives the format
const FORMATS = [
  { name: "mp3", codecs: ["mp3"], mime: "audio/mpeg", minDecoded: 0.1 }, // without a header, its duration is a guess
  { name: "mov", codecs: ["aac", "alac"], mime: "audio/mp4", minDecoded: 0.5 },
];
// Only these are opened: a playlist, for example, could point to other files
const ONLY_AUDIO_FORMATS = ["-format_whitelist", FORMATS.map((format) => format.name).join(","), "-protocol_whitelist", "file,pipe"];
const CHECK_TIMEOUT_MS = 60 * 1000;
const SAMPLE_RATE = 8000;

// Writes the upload to a temporary file and stops writing at the limit. The rest is
// only counted, so the answer can say how big the file is.
const storage = {
  _handleFile(req, file, done) {
    const target = path.join(os.tmpdir(), `audio-${uuidv4()}`);
    let size = 0;
    const upToLimit = new Transform({
      transform(chunk, _encoding, next) {
        size += chunk.length;
        next(null, size > req.maxAudioBytes ? undefined : chunk);
      },
    });
    pipeline(file.stream, upToLimit, fs.createWriteStream(target)).then(
      () => done(null, { path: target, size }),
      (error) => { fs.rmSync(target, { force: true }); done(error); }
    );
  },
  _removeFile(_req, file, done) {
    fs.rm(file.path, { force: true }, done);
  },
};
const uploadAudio = multer({ storage }).single("audio");

function probe(file) {
  return new Promise((resolve) => {
    execFile("ffprobe", ["-v", "error", ...ONLY_AUDIO_FORMATS, "-print_format", "json", "-show_format", "-show_streams", file],
      { timeout: CHECK_TIMEOUT_MS, maxBuffer: 10 * 1024 * 1024 },
      (error, stdout) => {
        try { resolve(error ? null : JSON.parse(stdout)); } catch (_) { resolve(null); }
      });
  });
}

// Seconds of sound that can really be played. Nothing is kept: only the size counts.
function decodedSeconds(file) {
  return new Promise((resolve) => {
    const decoder = spawn("ffmpeg", ["-v", "quiet", "-nostdin", ...ONLY_AUDIO_FORMATS, "-threads", "1", "-i", file,
      "-map", "0:a:0", "-ac", "1", "-ar", String(SAMPLE_RATE), "-f", "s16le", "-"], { stdio: ["ignore", "pipe", "ignore"] });
    let bytes = 0;
    const timer = setTimeout(() => decoder.kill("SIGKILL"), CHECK_TIMEOUT_MS);
    decoder.stdout.on("data", (chunk) => { bytes += chunk.length; });
    decoder.on("error", () => resolve(0));
    decoder.on("close", (_code, signal) => {
      clearTimeout(timer);
      resolve(signal ? 0 : bytes / 2 / SAMPLE_RATE);
    });
  });
}

// { duration, mime } of an MP3 or M4A that can be played, or null
async function readAudio(file) {
  const info = await probe(file);
  const format = FORMATS.find(({ name }) => info?.format?.format_name?.split(",").includes(name));
  const streams = info?.streams ?? [];
  const sound = streams.find((stream) => stream.codec_type === "audio");
  if (!format || !format.codecs.includes(sound?.codec_name)) return null;
  // The cover of a song is also a video stream
  if (streams.some((stream) => stream.codec_type === "video" && !stream.disposition?.attached_pic)) return null;

  const duration = await decodedSeconds(file);
  const declared = Number(info.format.duration) || 0;
  if (duration <= 0 || duration < declared * format.minDecoded) return null;
  return { duration: Math.round(duration * 100) / 100, mime: format.mime };
}

module.exports = { AUDIO_LIMITS_MB, uploadAudio, readAudio };
