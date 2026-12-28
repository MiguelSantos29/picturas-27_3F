// Progress of a run as shown on the screen (REQ-F3-COM-017): it never goes down
// and only the end of the run gives 100%.

export interface RunProgress {
  // Last percentage of each video
  videos: Record<string, number>;
  // Percentages of the other files, added together
  rest: number;
  shown: number;
}

export const NO_PROGRESS: RunProgress = { videos: {}, rest: 0, shown: 0 };

// A page opened in the middle of a run starts without knowing how far it is: until
// something says so there is no number, because 0% would be wrong
export const knownPercent = ({ shown }: RunProgress) => (shown > 0 ? shown : null);

const total = (videos: Record<string, number>) =>
  Object.values(videos).reduce((sum, value) => sum + value, 0);

function show(progress: RunProgress, files: number, atLeast = 0): RunProgress {
  const percent = Math.floor((total(progress.videos) + progress.rest) / Math.max(1, files));
  return { ...progress, shown: Math.min(99, Math.max(progress.shown, percent, atLeast)) };
}

// Percentage of one video, sent by the worker
export function addVideoProgress(
  progress: RunProgress,
  imgId: string,
  percent: number,
  files: number,
) {
  const videos = {
    ...progress.videos,
    [imgId]: Math.max(progress.videos[imgId] ?? 0, percent),
  };
  return show({ ...progress, videos }, files);
}

// Percentage of the whole run, sent by the server. It hears from each video only
// once a minute, so what it knows beyond our videos belongs to the other files.
export function addRunProgress(progress: RunProgress, percent: number, files: number) {
  const rest = Math.max(progress.rest, percent * files - total(progress.videos));
  return show({ ...progress, rest }, files, percent);
}
