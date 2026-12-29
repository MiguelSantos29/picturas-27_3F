import { isVideo, type ProjectImage, type ProjectToolResponse, type RunEstimate, type VideoInfo } from "./projects";
import type { ConvertToolParams, ImageFormat, Quality, VideoFormat } from "./tool-types";

export const VIDEO_FORMATS: VideoFormat[] = ["mp4", "mov", "webm"];
export const IMAGE_FORMATS: ImageFormat[] = ["png", "jpeg", "webp"];
export const QUALITIES: Quality[] = ["high", "medium", "low"];

// They only fill in the two fields, which can still be changed
export const PRESETS: Record<"Web" | "Mobile", { format: VideoFormat; quality: Quality }> = {
  Web: { format: "mp4", quality: "medium" },
  Mobile: { format: "mp4", quality: "low" },
};

export const FORMAT_NAMES: Record<VideoFormat | ImageFormat, string> = {
  mp4: "MP4", mov: "MOV", webm: "WebM", png: "PNG", jpeg: "JPEG", webp: "WebP",
};
const CODEC_NAMES: Record<string, string> = {
  h264: "H.264", hevc: "H.265", vp8: "VP8", vp9: "VP9", av1: "AV1", mpeg4: "MPEG-4",
  aac: "AAC", opus: "Opus", vorbis: "Vorbis", mp3: "MP3", ac3: "AC-3",
};
const codecName = (codec: string) => CODEC_NAMES[codec] ?? codec.toUpperCase();

// By its content and not by its name, as the server does
export function containerOf({ format_name = "", major_brand }: VideoInfo): VideoFormat | undefined {
  if (format_name.includes("webm")) return "webm";
  if (!format_name.includes("mp4")) return undefined;
  return (major_brand ?? "qt").trim() === "qt" ? "mov" : "mp4";
}

// "MOV (H.264/AAC)", or only the picture in a video without sound
export function currentFormat({ video }: Pick<ProjectImage, "video">) {
  if (!video) return "—";
  const container = containerOf(video);
  const codecs = [video.video_codec, video.audio_codec].filter((codec) => codec != null).map(codecName).join("/");
  return `${container ? FORMAT_NAMES[container] : "?"} (${codecs})`;
}

type Tool = Pick<ProjectToolResponse, "procedure" | "params">;

// What the screen starts with: the saved choice, or MP4 with the best quality. The images
// are only converted when the user asks for it.
export function startingChoice(imgs: ProjectImage[], tools: Tool[]): ConvertToolParams {
  const saved = tools.find((tool) => tool.procedure === "convert");
  if (saved) return saved.params as ConvertToolParams;
  return imgs.some(isVideo) ? { video: { format: "mp4", quality: "high" } } : {};
}

// The videos that already have the format and still cost an operation (REQ-F3-CONVERT-005)
export const sameFormat = (imgs: ProjectImage[], params: ConvertToolParams, videos: RunEstimate["videos"] = []) =>
  videos.filter(({ mode }) => mode !== "unchanged").flatMap(({ imgId }) =>
    imgs.filter((img) => img._id === imgId && img.video && containerOf(img.video) === params.video?.format));
