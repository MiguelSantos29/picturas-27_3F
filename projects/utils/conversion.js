// Formats, qualities and estimates of the convert tool (docs/F3-contratos.md, sections 1.1,
// 1.2 and 2.5). What happens to the picture is decided with the same criteria as
// Tools/video/conversion.py: both are tested with Tools/video/tests/conversion_modes.json.
const VIDEO_FORMATS = ["mp4", "mov", "webm"];
const IMAGE_FORMATS = ["png", "jpeg", "webp"];
const QUALITIES = ["high", "medium", "low"];
const IMAGE_EXTENSIONS = { png: ".png", jpeg: ".jpg", webp: ".webp" };

// The picture has to be filled from 0 when it starts later than this
const START_TOLERANCE_S = 0.1;

const H264 = {
  picture: "h264", pixels: ["yuv420p", "yuvj420p"], sound: "aac", soundKbps: { high: 192, medium: 128, low: 96 },
};
const VP9 = { picture: "vp9", pixels: ["yuv420p"], sound: "opus", soundKbps: { high: 160, medium: 128, low: 96 } };
const CODECS = { mp4: H264, mov: H264, webm: VP9 };

// Size of the converted picture, for the same number of pixels, compared with the original.
// Proposals still to be calibrated: Tools/video/tests/calibrate_estimate.py measures them.
const PICTURE_FACTORS = {
  mp4: { high: 1.8, medium: 1.0, low: 0.6 },
  mov: { high: 1.8, medium: 1.0, low: 0.6 },
  webm: { high: 1.2, medium: 0.7, low: 0.4 },
};

// ffprobe gives MP4 and MOV the same name; without a brand, it is a MOV
function containerOf({ format_name, major_brand }) {
  if (/webm/.test(format_name ?? "")) return "webm";
  if (!/mp4/.test(format_name ?? "")) return null;
  return (major_brand ?? "qt").trim() === "qt" ? "mov" : "mp4";
}

// What the conversion does to the picture of an original: `unchanged` (the same file),
// `copy` or `reencode`. `changed` says what the other tools do to the picture and the sound.
function conversionMode({ format, quality }, video, changed = {}) {
  const codecs = CODECS[format];
  const container = containerOf(video);
  const copies = quality === "high" && !changed.picture
    && video.video_codec === codecs.picture && codecs.pixels.includes(video.pix_fmt)
    && (video.start ?? 0) <= START_TOLERANCE_S
    // WebM players ignore a stored rotation
    && (format !== "webm" || container === "webm" || !video.rotation);
  if (!copies) return "reencode";
  const sameSound = !changed.sound && (!video.audio_codec || video.audio_codec === codecs.sound);
  return sameSound && container === format ? "unchanged" : "copy";
}

const pixels = ({ width, height, fps }) => width * height * (fps || 25);

// Bytes of the picture of one video. `output` has its duration, size and fps afterwards.
function pictureBytes({ format, quality }, video, output) {
  const bitRate = (video.size_bytes * 8) / video.duration;
  return (bitRate * PICTURE_FACTORS[format][quality] * (pixels(output) / pixels(video)) * output.duration) / 8;
}

const soundBytes = ({ format, quality }, duration) => (CODECS[format].soundKbps[quality] * 1000 * duration) / 8;

module.exports = {
  VIDEO_FORMATS, IMAGE_FORMATS, QUALITIES, IMAGE_EXTENSIONS, conversionMode, pictureBytes, soundBytes,
};
