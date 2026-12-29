import { isVideo, type ProjectImage, type ProjectToolResponse } from "./projects";
import type { AudioToolParams } from "./tool-types";

export const AUDIO_MODES = ["audio_remove", "audio_replace", "audio_extract"] as const;
export type AudioMode = (typeof AUDIO_MODES)[number];

type Tool = Pick<ProjectToolResponse, "procedure" | "params">;
export type AudioTool = Tool & { procedure: AudioMode; params: AudioToolParams };

export const isAudioTool = <T extends Tool>(tool: T): tool is T & AudioTool =>
  (AUDIO_MODES as readonly string[]).includes(tool.procedure);

// The target as a value of the list of the screen: "each", "final" or the id of a video
export const targetOf = ({ target, imgId }: AudioToolParams) => (target === "one" ? imgId! : target);

export const audioTool = (mode: AudioMode, target: string, audioId?: string): AudioTool => ({
  procedure: mode,
  params: {
    ...(target === "each" || target === "final" ? { target } : { target: "one" as const, imgId: target }),
    ...(mode === "audio_replace" && { audioId }),
  },
});

// Each video has at most one audio tool, and the final video is one more: a new one takes
// the place of the ones whose videos it also has (REQ-F3-AUDIO-016)
function overlaps(a: AudioToolParams, b: AudioToolParams) {
  if (a.target === "final" || b.target === "final") return a.target === b.target;
  return a.target === "each" || b.target === "each" || a.imgId === b.imgId;
}
export const replacedBy = <T extends Tool>(tools: T[], tool: AudioTool) =>
  tools.filter((other) => isAudioTool(other) && overlaps(other.params, tool.params));

export function withAudioTool<T extends Tool>(tools: T[], tool: AudioTool): (T | AudioTool)[] {
  const replaced = replacedBy(tools, tool);
  return [...tools.filter((other) => !replaced.includes(other)), tool];
}

// A video whose information is not known is not marked
export const hasNoSound = (img: ProjectImage) => isVideo(img) && !!img.video && !img.video.audio_codec;
