import { isVideo, type ProjectImage, type ProjectToolResponse } from "./projects";
import { hasNoSound, isAudioTool } from "./audio";
import type { ConvertToolParams, MergeToolParams } from "./tool-types";

export type Direction = "up" | "down";

const VIDEO_ONLY = ["trim", "speed", "subtitles", "extract_frames", "audio_remove", "audio_replace", "audio_extract"];

// The videos of the merge: the saved list, or all of them in the order of the project
export function mergeOrder(imgs: ProjectImage[], tools: Pick<ProjectToolResponse, "procedure" | "params">[]) {
  const saved = tools.find((tool) => tool.procedure === "merge");
  const videos = imgs.filter(isVideo).map((img) => img._id);
  const order = (saved?.params as MergeToolParams | undefined)?.order;
  return order ? order.filter((id) => videos.includes(id)) : videos;
}

export function move(order: string[], id: string, direction: Direction) {
  const from = order.indexOf(id);
  const to = direction === "up" ? from - 1 : from + 1;
  if (from < 0 || to < 0 || to >= order.length) return order;
  const next = [...order];
  [next[from], next[to]] = [next[to], next[from]];
  return next;
}

// A video that comes back goes to the end (REQ-F3-MERGE-003)
export const toggle = (order: string[], id: string) =>
  order.includes(id) ? order.filter((other) => other !== id) : [...order, id];

// Tasks of a run, which are the parts of its progress: one per video and per image with
// something to do, and the merge. A video of the list without effects has no task.
export function runParts(imgs: ProjectImage[], tools: Pick<ProjectToolResponse, "procedure" | "params">[]) {
  const merging = tools.some((tool) => tool.procedure === "merge");
  const list = merging ? mergeOrder(imgs, tools) : [];
  // Converting is a task of its own only for the images
  const effects = tools.filter((tool) => !["merge", "convert"].includes(tool.procedure));
  const converts = tools.some((tool) => tool.procedure === "convert" && (tool.params as ConvertToolParams).image);
  const parts = imgs.filter((img) => {
    if (!isVideo(img)) return converts || effects.some((tool) => !VIDEO_ONLY.includes(tool.procedure));
    if (!list.includes(img._id)) return true;
    return effects.some((tool) => {
      const { procedure, params } = tool;
      const target = (params as { imgId?: string }).imgId;
      if (isAudioTool(tool)) {
        const applies = tool.params.target === "each" || target === img._id;
        return applies && !(procedure === "audio_remove" && hasNoSound(img));
      }
      return !["trim", "speed"].includes(procedure) || !target || target === img._id;
    });
  });
  return Math.max(1, parts.length + (merging ? 1 : 0));
}
