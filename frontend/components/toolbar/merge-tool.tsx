import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Combine, LoaderCircle } from "lucide-react";
import { Button } from "../ui/button";
import { Checkbox } from "../ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "../ui/dialog";
import { useProjectConflict } from "@/hooks/use-project-conflict";
import { useToast } from "@/hooks/use-toast";
import { adjustmentText, getErrorMessage, errorCode, formatNumber, MERGE_TEXTS } from "@/lib/error-messages";
import { mergeOrder, move, toggle, type Direction } from "@/lib/merge";
import { useAddProjectTool, useUpdateProjectTool } from "@/lib/mutations/projects";
import { isVideo, type ProjectTool } from "@/lib/projects";
import { useEstimate } from "@/lib/queries/projects";
import {
  useCanEditProject,
  useConfirmChange,
  useProjectInfo,
  useUnsavedChanges,
} from "@/providers/project-provider";
import { useSession } from "@/providers/session-provider";

// A list with these problems would be refused when it is saved
const BLOCKS_SAVING = ["INSUFFICIENT_INPUTS", "INVALID_CHAIN", "INVALID_PARAMETERS", "PROFILE_NOT_ALLOWED"];
const MB = 1024 * 1024;

/** Joins the videos of the project into one. Everything it says about them comes from the server. */
export default function MergeTool({ disabled }: { disabled: boolean }) {
  const session = useSession();
  const project = useProjectInfo();
  const canEdit = useCanEditProject();
  const confirmChange = useConfirmChange();
  const { setHasUnsavedChanges } = useUnsavedChanges();
  const { toast } = useToast();
  const isConflict = useProjectConflict(project._id);
  const searchParams = useSearchParams();
  const ownerId = searchParams.get("owner") ?? session.user._id;
  const shareId = searchParams.get("share") ?? undefined;
  const ids = [session.user._id, project._id, session.token, ownerId, shareId] as const;
  const addTool = useAddProjectTool(...ids);
  const updateTool = useUpdateProjectTool(...ids);

  const [open, setOpen] = useState(false);
  const [order, setOrder] = useState<string[]>([]);
  const [announcement, setAnnouncement] = useState("");
  const list = useRef<HTMLTableSectionElement>(null);
  const moved = useRef<{ id: string; direction: Direction } | null>(null);

  const saved = project.tools.find((tool) => tool.procedure === "merge");
  const videos = project.imgs.filter(isVideo);
  const tool: Omit<ProjectTool, "position"> = { procedure: "merge", params: { order } };
  const others = project.tools.filter((t) => t.procedure !== "merge");
  const estimate = useEstimate(ids, project.version, [...others, tool], open);
  // While the next answer is on its way, the previous one is of another list
  const current = estimate.isPlaceholderData || estimate.isError ? undefined : estimate.data;
  const failure = estimate.isError ? getErrorMessage("project-update", estimate.error).description : null;
  const blocked = order.length < 2 || BLOCKS_SAVING.includes(errorCode(estimate.error) ?? "");
  const saving = addTool.isPending || updateTool.isPending;

  // The row changed place in the page: the keyboard stays on it (REQ-F3-MERGE-028)
  useEffect(() => {
    if (!moved.current) return;
    const { id, direction } = moved.current;
    moved.current = null;
    const button = (d: Direction) =>
      list.current?.querySelector<HTMLButtonElement>(`[data-video="${id}"][data-move="${d}"]:not(:disabled)`);
    (button(direction) ?? button(direction === "up" ? "down" : "up"))?.focus();
  }, [order]);

  function changeOpen(next: boolean) {
    if (next) {
      setOrder(mergeOrder(project.imgs, project.tools));
      setAnnouncement("");
    }
    setHasUnsavedChanges(false);
    setOpen(next);
  }

  function change(next: string[]) {
    setOrder(next);
    setHasUnsavedChanges(true);
  }

  function moveVideo(id: string, name: string, direction: Direction) {
    const next = move(order, id, direction);
    moved.current = { id, direction };
    setAnnouncement(MERGE_TEXTS.position(name, next.indexOf(id) + 1, next.length));
    change(next);
  }

  async function save() {
    if (!(await confirmChange())) return;
    const result = {
      onSuccess: () => changeOpen(false),
      onError: (error: unknown) => {
        if (isConflict(error)) return;
        const { title, description } = getErrorMessage("project-update", error);
        toast({ title, description, variant: "destructive" });
      },
    };
    if (saved) {
      updateTool.mutate({ toolId: saved._id, toolParams: tool.params, projectVersion: project.version }, result);
    } else {
      addTool.mutate({ tool: { ...tool, position: project.tools.length }, projectVersion: project.version }, result);
    }
  }

  const rows = [
    ...order.flatMap((id) => videos.filter((video) => video._id === id)),
    ...videos.filter((video) => !order.includes(video._id)),
  ];

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger asChild>
        <Button
          variant={saved ? "default" : "outline"}
          className="size-8"
          title={MERGE_TEXTS.title}
          disabled={disabled || !canEdit}
        >
          <Combine className="h-3.5 w-3.5" />
          <span className="sr-only">{MERGE_TEXTS.title}</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>{MERGE_TEXTS.title}</DialogTitle>
          <DialogDescription>{MERGE_TEXTS.description}</DialogDescription>
        </DialogHeader>

        <div className="max-h-[50vh] overflow-y-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-muted-foreground">
              <tr>
                <th className="p-2">{MERGE_TEXTS.video}</th>
                <th className="p-2">{MERGE_TEXTS.duration}</th>
                <th className="p-2">{MERGE_TEXTS.adjustments}</th>
                <th className="p-2">{MERGE_TEXTS.order}</th>
              </tr>
            </thead>
            <tbody ref={list}>
              {rows.map(({ _id: id, name, video }) => {
                const position = order.indexOf(id);
                const listed = position >= 0;
                const adjustment = current?.adjustments?.find((a) => a.imgId === id);
                return (
                  <tr key={id} className="border-t">
                    <td className="p-2">
                      <label className="flex items-center gap-2 break-all">
                        <Checkbox checked={listed} onCheckedChange={() => change(toggle(order, id))} aria-label={name} />
                        {listed ? `${position + 1}. ${name}` : name}
                      </label>
                    </td>
                    <td className="p-2 whitespace-nowrap">{video ? `${formatNumber(video.duration)} s` : "—"}</td>
                    <td className="p-2">
                      {listed ? adjustment && adjustmentText(adjustment) : MERGE_TEXTS.separate}
                    </td>
                    <td className="p-2 whitespace-nowrap">
                      {listed &&
                        (["up", "down"] as const).map((direction) => (
                          <Button
                            key={direction}
                            size="sm"
                            variant="outline"
                            className="mr-1 h-7"
                            data-video={id}
                            data-move={direction}
                            aria-label={`${MERGE_TEXTS[direction]} ${name}`}
                            disabled={position === (direction === "up" ? 0 : order.length - 1)}
                            onClick={() => moveVideo(id, name, direction)}
                          >
                            {MERGE_TEXTS[direction]}
                          </Button>
                        ))}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="sr-only" aria-live="polite">{announcement}</p>

        <div className="min-h-10 text-sm" role="status">
          {failure && <p className="text-destructive">{failure}</p>}
          {!failure && !current && <LoaderCircle className="size-4 animate-spin" />}
          {current?.totalDuration !== undefined && current.totalBytes !== undefined && (
            <>
              <p>{MERGE_TEXTS.totalDuration(current.totalDuration, current.limits.durationS)}</p>
              <p>{MERGE_TEXTS.totalSize(current.totalBytes / MB, current.limits.sizeMB)}</p>
            </>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => changeOpen(false)}>{MERGE_TEXTS.cancel}</Button>
          <Button onClick={save} disabled={blocked || saving}>{MERGE_TEXTS.save}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
