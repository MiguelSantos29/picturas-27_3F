import { keepPreviousData, useQuery } from "@tanstack/react-query";
import {
  fetchProjects,
  fetchProject,
  getProjectImages,
  ProjectImage,
  fetchProjectResults,
  fetchLastRun,
  estimateRun,
  isRunOpen,
} from "../projects";
import io from "socket.io-client";
import { listProjectShareLinks, fetchSharedProject } from "../projects";
import type { ProjectTool, ShareLink } from "../projects";
import { resolveShareLink } from "../projects";

export const useProjectShareLinks = (
  userId: string,
  projectId: string,
  token: string,
) => {
  return useQuery<ShareLink[]>({
    queryKey: ["projectShareLinks", userId, projectId, token],
    queryFn: () => listProjectShareLinks(userId, projectId, token),
    enabled: !!userId && !!projectId && !!token,
  });
};

export const useGetProjects = (uid: string, token: string) => {
  return useQuery({
    queryKey: ["projects", uid, token],
    queryFn: () => fetchProjects(uid, token),
    enabled: !!uid && !!token, // só faz request se tiver uid+token
  });
};


export const useGetProject = (
  uid: string,
  pid: string,
  token: string,
  ownerId?: string,
  shareId?: string,
) => {
  return useQuery({
    queryKey: ["project", uid, pid, token, ownerId, shareId],
    queryFn: () => fetchProject(uid, pid, token, ownerId, shareId),
  });
};

export const useGetProjectImages = (
  uid: string,
  pid: string,
  token: string,
  initialData?: ProjectImage[],
) => {
  return useQuery({
    queryKey: ["projectImages", uid, pid, token],
    queryFn: () => getProjectImages(uid, pid, token),
    initialData: initialData,
  });
};

// Last run of the project, read again while it is open: the events may be lost, and
// they only reach whoever started it
export const useGetLastRun = (
  uid: string,
  pid: string,
  token: string,
  ownerId?: string,
  shareId?: string,
) => {
  return useQuery({
    queryKey: ["projectRun", uid, pid, token, ownerId, shareId],
    queryFn: () => fetchLastRun(uid, pid, token, ownerId, shareId),
    refetchInterval: (query) => (isRunOpen(query.state.data) ? 5000 : false),
  });
};

// Totals, limits and adjustments of a configuration not saved yet
export const useEstimate = (
  ids: readonly [uid: string, pid: string, token: string, ownerId?: string, shareId?: string],
  version: number,
  tools: Omit<ProjectTool, "position">[],
  enabled: boolean,
) =>
  useQuery({
    queryKey: ["estimate", ...ids, version, tools],
    queryFn: () => estimateRun(...ids, tools),
    placeholderData: keepPreviousData,
    retry: false,
    enabled,
  });

export const useGetSocket = (token: string) => {
  return useQuery({
    queryKey: ["socket", token],
    queryFn: () =>
      io(window.location.origin, {
        transports: ["websocket"],
        secure: true,
        rejectUnauthorized: false,
        auth: { token },
      }),
    refetchOnWindowFocus: false,
    refetchOnMount: false,
  });
};

export const useGetProjectResults = (
  uid: string,
  pid: string,
  token: string,
  ownerId?: string,
  shareId?: string,
) => {
  return useQuery({
    queryKey: ["projectResults", uid, pid, token, ownerId, shareId],
    queryFn: () => fetchProjectResults(uid, pid, token, ownerId, shareId),
  });
};

export const useGetSharedProject = (shareId: string, token: string) => {
  return useQuery({
    queryKey: ["sharedProject", shareId, token],
    queryFn: () => fetchSharedProject(shareId, token),
    enabled: !!shareId && !!token,
  });
};

export const useResolveShareLink = (shareId?: string | null) => {
  return useQuery({
    queryKey: ["resolveShareLink", shareId],
    queryFn: () => resolveShareLink(shareId as string),
    enabled: !!shareId,
    staleTime: 30_000,
    retry: false,
  });
};