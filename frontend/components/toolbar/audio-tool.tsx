import { useEffect, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { LoaderCircle, Volume2 } from "lucide-react";
import { Button } from "../ui/button";
import { Label } from "../ui/label";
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
import {
  AUDIO_MODES,
  audioTool,
  hasNoSound,
  isAudioTool,
  replacedBy,
  targetOf,
  withAudioTool,
  type AudioMode,
  type AudioTool as Tool,
} from "@/lib/audio";
import { AUDIO_TEXTS, audioErrorText, errorCode, errorText, getErrorMessage, RUN_TEXTS, toolName } from "@/lib/error-messages";
import {
  useDeleteProjectTool,
  usePreviewProjectResult,
  useReorderProjectTools,
  useUploadAudio,
} from "@/lib/mutations/projects";
import { isVideo, type ProjectAudio, type ProjectToolResponse } from "@/lib/projects";
import { useEstimate } from "@/lib/queries/projects";
import {
  useCanEditProject,
  useConfirmChange,
  useCurrentImage,
  usePreview,
  useProjectInfo,
  useUnsavedChanges,
} from "@/providers/project-provider";
import { useSession } from "@/providers/session-provider";

const MB = 1024 * 1024;
const PREVIEW_TIMEOUT_MS = 10 * 60 * 1000;

/** Removes, replaces or extracts the sound of the videos. The server checks the rules. */
export default function AudioTool({ disabled }: { disabled: boolean }) {
  const session = useSession();
  const project = useProjectInfo();
  const currentImage = useCurrentImage();
  const canEdit = useCanEditProject();
  const confirmChange = useConfirmChange();
  const preview = usePreview();
  const { setHasUnsavedChanges } = useUnsavedChanges();
  const { toast } = useToast();
  const isConflict = useProjectConflict(project._id);
  const searchParams = useSearchParams();
  const ownerId = searchParams.get("owner") ?? session.user._id;
  const shareId = searchParams.get("share") ?? undefined;
  const ids = [session.user._id, project._id, session.token, ownerId, shareId] as const;
  const saveTools = useReorderProjectTools(...ids);
  const deleteTool = useDeleteProjectTool(...ids);
  const previewVideo = usePreviewProjectResult(...ids);
  const upload = useUploadAudio(...ids);

  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<AudioMode>("audio_remove");
  const [target, setTarget] = useState("each");
  const [file, setFile] = useState<ProjectAudio | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const videos = project.imgs.filter(isVideo);
  const silent = videos.filter(hasNoSound);
  const saved = project.tools.filter(isAudioTool);
  const hasFinal = project.tools.some((tool) => tool.procedure === "merge");

  const tool = audioTool(mode, target, file?._id);
  const complete = mode !== "audio_replace" || file !== null;
  // Without a file there is nothing to check yet, but the limits are needed
  const estimate = useEstimate(ids, project.version, complete ? withAudioTool(project.tools, tool) : project.tools, open);
  const failure = complete && estimate.isError ? getErrorMessage("project-update", estimate.error).description : null;
  // The limits do not change with the tools, so the last ones known are good
  const [maxMB, setMaxMB] = useState<number>();
  useEffect(() => {
    if (estimate.data) setMaxMB(estimate.data.limits.audioMB);
  }, [estimate.data]);
  // What only stops the run, such as the total length of a merge, does not stop saving
  const blocked = !complete || upload.isPending
    || ["INSUFFICIENT_INPUTS", "INVALID_CHAIN", "INVALID_PARAMETERS", "PROFILE_NOT_ALLOWED"].includes(errorCode(estimate.error) ?? "");
  const saving = saveTools.isPending || deleteTool.isPending;

  const nameOf = (value: string) =>
    value === "each" ? AUDIO_TEXTS.each
      : value === "final" ? AUDIO_TEXTS.final
        : videos.find((video) => video._id === value)?.name ?? "";
  const describe = ({ procedure, params }: Tool) =>
    [`${toolName(procedure)} – ${nameOf(targetOf(params))}`, project.audios.find((a) => a._id === params.audioId)?.name]
      .filter(Boolean).join(", ");
  const replaced = replacedBy(project.tools, tool).filter(isAudioTool)
    .filter((other) => targetOf(other.params) !== target || other.procedure !== mode);

  function show(shown?: Tool) {
    setMode(shown?.procedure ?? "audio_remove");
    setTarget(shown ? targetOf(shown.params) : "each");
    setFile(project.audios.find((audio) => audio._id === shown?.params.audioId) ?? null);
    setFileError(null);
  }

  function changeOpen(next: boolean) {
    if (next) show(saved[0]);
    setHasUnsavedChanges(false);
    setOpen(next);
  }

  function changeMode(next: AudioMode) {
    setMode(next);
    // The sound of the final video cannot be extracted
    if (next === "audio_extract" && target === "final") setTarget("each");
    setHasUnsavedChanges(true);
  }

  function changeTarget(next: string) {
    const existing = saved.find((other) => targetOf(other.params) === next);
    if (existing) show(existing);
    else setTarget(next);
    setHasUnsavedChanges(true);
  }

  function chooseFile(chosen: File | undefined) {
    if (!chosen) return;
    setFileError(null);
    if (maxMB !== undefined && chosen.size > maxMB * MB) {
      const details = { tool: "audio_replace", value: Math.ceil((chosen.size / MB) * 10) / 10, max: maxMB };
      return setFileError(errorText("LIMIT_EXCEEDED", details));
    }
    upload.mutate(chosen, {
      onSuccess: (audio) => {
        setFile(audio);
        setHasUnsavedChanges(true);
      },
      onError: (error) => setFileError(audioErrorText(error)),
    });
  }

  const showError = (error: unknown) => {
    if (isConflict(error)) return;
    const { title, description } = getErrorMessage("project-update", error);
    toast({ title, description, variant: "destructive" });
  };

  async function save(andThen?: () => void) {
    if (!(await confirmChange())) return;
    // The whole list goes at once: the new tool and the ones that it replaces
    const tools = withAudioTool(project.tools, tool) as ProjectToolResponse[];
    saveTools.mutate({ tools, projectVersion: project.version }, {
      onSuccess: () => {
        changeOpen(false);
        andThen?.();
      },
      onError: showError,
    });
  }

  async function remove(id: string) {
    if (!(await confirmChange())) return;
    deleteTool.mutate({ toolId: id, projectVersion: project.version }, { onError: showError });
  }

  const previewTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    if (preview.waiting === "") clearTimeout(previewTimer.current);
  }, [preview.waiting]);
  useEffect(() => () => clearTimeout(previewTimer.current), []);

  // The answer arrives in an event, like the ones of the other tools
  function requestPreview() {
    if (!currentImage) return;
    preview.setWaiting("audio");
    previewTimer.current = setTimeout(() => {
      preview.setWaiting("");
      toast({ title: RUN_TEXTS.previewFailed, description: AUDIO_TEXTS.previewTimeout, variant: "destructive" });
    }, PREVIEW_TIMEOUT_MS);
    previewVideo.mutate({ imageId: currentImage._id, projectVersion: project.version }, {
      onError: (error) => {
        preview.setWaiting("");
        const { title, description } = getErrorMessage("project-process", error);
        toast({ title, description, variant: "destructive" });
      },
    });
  }

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger asChild>
        <Button
          variant={saved.length > 0 ? "default" : "outline"}
          className="size-8"
          title={AUDIO_TEXTS.title}
          disabled={disabled || !canEdit || preview.waiting !== ""}
        >
          {preview.waiting === "audio" ? <LoaderCircle className="animate-spin" /> : <Volume2 className="h-3.5 w-3.5" />}
          <span className="sr-only">{AUDIO_TEXTS.title}</span>
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{AUDIO_TEXTS.title}</DialogTitle>
          <DialogDescription>{AUDIO_TEXTS.description}</DialogDescription>
        </DialogHeader>

        <div className="max-h-[60vh] space-y-4 overflow-y-auto p-1 text-sm">
          {saved.length > 0 && (
            <div>
              <p className="font-medium">{AUDIO_TEXTS.saved}</p>
              <ul>
                {saved.map((other) => (
                  <li key={other._id} className="flex items-center justify-between gap-2 py-1">
                    <span className="break-all">{describe(other)}</span>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7"
                      disabled={saving}
                      aria-label={`${AUDIO_TEXTS.remove} ${describe(other)}`}
                      onClick={() => remove(other._id)}
                    >
                      {AUDIO_TEXTS.remove}
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <fieldset>
            <legend className="mb-1 font-medium">{AUDIO_TEXTS.mode}</legend>
            <div className="flex flex-wrap gap-4">
              {AUDIO_MODES.map((value) => (
                <label key={value} className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="audio-mode"
                    value={value}
                    checked={mode === value}
                    onChange={() => changeMode(value)}
                  />
                  {AUDIO_TEXTS.modes[value]}
                </label>
              ))}
            </div>
          </fieldset>

          <div>
            <Label htmlFor="audio-target">{AUDIO_TEXTS.target}</Label>
            <select
              id="audio-target"
              className="mt-1 w-full rounded border bg-background p-2 text-sm"
              value={target}
              onChange={(event) => changeTarget(event.target.value)}
            >
              <option value="each">{AUDIO_TEXTS.each}</option>
              {hasFinal && mode !== "audio_extract" && <option value="final">{AUDIO_TEXTS.final}</option>}
              {videos.map((video) => (
                <option key={video._id} value={video._id}>
                  {hasNoSound(video) ? `${video.name} (${AUDIO_TEXTS.silentMark})` : video.name}
                </option>
              ))}
            </select>
          </div>

          {mode === "audio_replace" && (
            <div>
              <p id="audio-file" className="font-medium">{AUDIO_TEXTS.file(maxMB)}</p>
              <div className="mt-1 flex items-center justify-between gap-2">
                <span className="break-all" aria-live="polite">
                  {upload.isPending ? AUDIO_TEXTS.uploading : file?.name ?? AUDIO_TEXTS.noFile}
                </span>
                <Button
                  size="sm"
                  variant="outline"
                  aria-describedby="audio-file"
                  disabled={upload.isPending}
                  onClick={() => input.current?.click()}
                >
                  {AUDIO_TEXTS.choose}
                </Button>
                <input
                  ref={input}
                  type="file"
                  className="hidden"
                  accept=".mp3,.m4a,audio/mpeg,audio/mp4"
                  onChange={(event) => {
                    chooseFile(event.target.files?.[0]);
                    event.target.value = ""; // the same file can be chosen again
                  }}
                />
              </div>
              {fileError && <p role="alert" className="text-destructive">{fileError}</p>}
            </div>
          )}

          {silent.length > 0 && <p>{AUDIO_TEXTS.silent(silent.map((video) => video.name))}</p>}
          <div role="status">
            {replaced.length > 0 && <p>{AUDIO_TEXTS.replaces(replaced.map(describe))}</p>}
            {failure && <p className="text-destructive">{failure}</p>}
          </div>
        </div>

        <DialogFooter>
          {searchParams.get("view") === "carousel" && isVideo(currentImage ?? undefined) && (
            <Button variant="outline" onClick={() => save(requestPreview)} disabled={blocked || saving}>
              {AUDIO_TEXTS.preview}
            </Button>
          )}
          <Button variant="outline" onClick={() => changeOpen(false)}>{AUDIO_TEXTS.cancel}</Button>
          <Button onClick={() => save()} disabled={blocked || saving}>{AUDIO_TEXTS.save}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
