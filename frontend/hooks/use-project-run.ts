import { useCallback, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { fetchLastRun, isRunOpen, isRunToFollow, ProjectRun } from "@/lib/projects";
import { useGetLastRun, useGetSocket } from "@/lib/queries/projects";
import { addRunProgress, addVideoProgress, knownPercent, NO_PROGRESS } from "@/lib/run-progress";

interface RunIds {
  uid: string;
  pid: string;
  token: string;
  ownerId?: string;
  shareId?: string;
}

// The merge is one more part of the progress, without a video of its own
const FINAL_VIDEO = "final";

// Time that 100% stays on the screen
const END_DELAY_MS = 800;

// The state of a run comes from the server, so that a reloaded page finds it again.
// `parts` is the number of its tasks. `onEnd` is called once for each run that this page
// followed until its end.
export function useProjectRun(ids: RunIds, parts: number, onEnd: (run: ProjectRun) => void) {
  const { uid, pid, token, ownerId, shareId } = ids;
  const qc = useQueryClient();
  const socket = useGetSocket(token);
  const { data: run, refetch } = useGetLastRun(uid, pid, token, ownerId, shareId);

  const [starting, setStarting] = useState(false);
  // Run whose end this page is waiting for
  const [followed, setFollowed] = useState<string | null>(null);
  const [progress, setProgress] = useState(NO_PROGRESS);
  const noticeKey = `closed-run-notice:${pid}`;
  const [closedNotice, setClosedNotice] = useState<string | null>(null);

  const onEndRef = useRef(onEnd);
  useEffect(() => {
    onEndRef.current = onEnd;
  });

  useEffect(() => {
    setClosedNotice(localStorage.getItem(noticeKey));
  }, [noticeKey]);

  const closeNotice = useCallback(
    (runId: string) => {
      localStorage.setItem(noticeKey, runId);
      setClosedNotice(runId);
    },
    [noticeKey],
  );

  const follow = useCallback((runId: string) => {
    setProgress(NO_PROGRESS);
    setFollowed(runId);
  }, []);

  // Found open: started here, in another tab or before a reload
  useEffect(() => {
    if (run && isRunOpen(run) && run.startedByMe && run.runId !== followed) follow(run.runId);
  }, [run, followed, follow]);

  useEffect(() => {
    if (!run || run.runId !== followed) return;
    if (isRunOpen(run)) {
      setProgress((prev) => addRunProgress(prev, run.percent, parts));
      return;
    }
    if (starting) return;
    if (run.status.startsWith("completed")) {
      setProgress((prev) => ({ ...prev, shown: 100 }));
    }
    const timer = setTimeout(() => {
      setFollowed(null);
      onEndRef.current(run);
    }, run.status.startsWith("completed") ? END_DELAY_MS : 0);
    return () => clearTimeout(timer);
  }, [run, followed, parts, starting]);

  useEffect(() => {
    const s = socket.data;
    if (!s) return;

    const mine = (event: { runId?: string }) => !!event?.runId && event.runId === followed;
    const onProcessUpdate = (event: { runId?: string; percent: number }) => {
      if (mine(event)) setProgress((prev) => addRunProgress(prev, event.percent, parts));
    };
    const onVideoProgress = (event: { runId?: string; imgId: string | null; percent: number }) => {
      if (mine(event)) {
        setProgress((prev) => addVideoProgress(prev, event.imgId ?? FINAL_VIDEO, event.percent, parts));
      }
    };
    const onFinished = (event: { projectId: string }) => {
      if (event?.projectId === pid) refetch();
    };
    // Events sent while the connection was down are lost
    const onConnect = () => refetch();

    s.on("process-update", onProcessUpdate);
    s.on("video-progress", onVideoProgress);
    s.on("process-finished", onFinished);
    s.on("connect", onConnect);
    return () => {
      s.off("process-update", onProcessUpdate);
      s.off("video-progress", onVideoProgress);
      s.off("process-finished", onFinished);
      s.off("connect", onConnect);
    };
  }, [socket.data, followed, parts, pid, refetch]);

  // The request was accepted
  const started = useCallback(
    async (runId?: string) => {
      if (runId) {
        follow(runId);
        await refetch();
      }
      setStarting(false);
    },
    [follow, refetch],
  );

  // The request was rejected. If the run was created and failed, the error of the
  // request was its only notice. If another tab of this account got there first, this
  // one follows that run. Returns whether it does.
  const rejected = useCallback(
    async (code: string | undefined) => {
      const previous = run?.runId;
      let following = false;
      try {
        const last = await fetchLastRun(uid, pid, token, ownerId, shareId);
        if (code === "PROJECT_BUSY") {
          following = isRunToFollow(last, previous);
          if (following) follow(last!.runId);
        } else if (code && last && last.runId !== previous && !isRunOpen(last)) {
          closeNotice(last.runId);
          setFollowed(null);
        }
        qc.setQueryData(["projectRun", uid, pid, token, ownerId, shareId], last);
      } catch {
        // The next read tells
      }
      setStarting(false);
      return following;
    },
    [run?.runId, uid, pid, token, ownerId, shareId, qc, closeNotice, follow],
  );

  const showNotice =
    !!run && !starting && !followed && !isRunOpen(run) && run.startedByMe &&
    run.failed.length > 0 && run.runId !== closedNotice;

  return {
    busy: starting || followed !== null,
    status: run && run.runId === followed && isRunOpen(run) ? run.status : null,
    percent: knownPercent(progress),
    // The progress says it before the next read of the run
    merging: run?.runId === followed && (run?.status === "merging" ||
      (run?.status === "processing" && FINAL_VIDEO in progress.videos)),
    notice: showNotice ? run : null,
    closeNotice,
    begin: () => {
      setProgress(NO_PROGRESS);
      setStarting(true);
    },
    started,
    rejected,
    refetch,
  };
}
