import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { FileOutput, LoaderCircle } from "lucide-react";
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
  currentFormat,
  FORMAT_NAMES,
  IMAGE_FORMATS,
  PRESETS,
  QUALITIES,
  sameFormat,
  startingChoice,
  VIDEO_FORMATS,
} from "@/lib/convert";
import { CONVERT_TEXTS, errorCode, formatNumber, getErrorMessage } from "@/lib/error-messages";
import { useAddProjectTool, useUpdateProjectTool } from "@/lib/mutations/projects";
import { isVideo, type ProjectTool } from "@/lib/projects";
import { useEstimate } from "@/lib/queries/projects";
import type { ConvertToolParams, ImageFormat, Quality, VideoFormat } from "@/lib/tool-types";
import { useCanEditProject, useConfirmChange, useProjectInfo, useUnsavedChanges } from "@/providers/project-provider";
import { useSession } from "@/providers/session-provider";

// A choice with these problems would be refused when it is saved
const BLOCKS_SAVING = ["INVALID_CHAIN", "INVALID_PARAMETERS", "PROFILE_NOT_ALLOWED", "UNSUPPORTED_TARGET_FORMAT"];
const MB = 1024 * 1024;
const NONE = "none";

function Choice({ id, label, value, options, onChange }: {
  id: string;
  label: string;
  value: string;
  options: (readonly [value: string, text: string])[];
  onChange: (value: string) => void;
}) {
  return (
    <div>
      <Label htmlFor={id}>{label}</Label>
      <select
        id={id}
        className="mt-1 w-full rounded border bg-background p-2 text-sm"
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        {options.map(([option, text]) => <option key={option} value={option}>{text}</option>)}
      </select>
    </div>
  );
}

/** Chooses the format of the results. What happens to each video comes from the server. */
export default function ConvertTool({ disabled }: { disabled: boolean }) {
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
  const [params, setParams] = useState<ConvertToolParams>({});

  const saved = project.tools.find((tool) => tool.procedure === "convert");
  const hasVideos = project.imgs.some(isVideo);
  const hasImages = project.imgs.some((img) => !isVideo(img));
  const { video, image } = params;
  const complete = video !== undefined || image !== undefined;
  const tool: Omit<ProjectTool, "position"> = { procedure: "convert", params };
  const others = project.tools.filter((t) => t.procedure !== "convert");
  const estimate = useEstimate(ids, project.version, [...others, tool], open && complete);
  // While the next answer is on its way, the previous one is of another choice
  const current = !complete || estimate.isPlaceholderData || estimate.isError ? undefined : estimate.data;
  const failure = complete && estimate.isError ? getErrorMessage("project-update", estimate.error).description : null;
  const blocked = !complete || (failure !== null && BLOCKS_SAVING.includes(errorCode(estimate.error) ?? ""));
  const saving = addTool.isPending || updateTool.isPending;

  function changeOpen(next: boolean) {
    if (next) setParams(startingChoice(project.imgs, project.tools));
    setHasUnsavedChanges(false);
    setOpen(next);
  }

  function change(next: ConvertToolParams) {
    setParams(next);
    setHasUnsavedChanges(true);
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
      updateTool.mutate({ toolId: saved._id, toolParams: params, projectVersion: project.version }, result);
    } else {
      addTool.mutate({ tool: { ...tool, position: project.tools.length }, projectVersion: project.version }, result);
    }
  }

  const formats = (values: (VideoFormat | ImageFormat)[]) =>
    [[NONE, CONVERT_TEXTS.none] as const, ...values.map((value) => [value, FORMAT_NAMES[value]] as const)];
  const preset = (Object.keys(PRESETS) as (keyof typeof PRESETS)[])
    .find((name) => PRESETS[name].format === video?.format && PRESETS[name].quality === video?.quality);

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger asChild>
        <Button
          variant={saved ? "default" : "outline"}
          className="size-8"
          title={CONVERT_TEXTS.title}
          disabled={disabled || !canEdit || project.imgs.length === 0}
        >
          <FileOutput className="h-3.5 w-3.5" />
          <span className="sr-only">{CONVERT_TEXTS.title}</span>
        </Button>
      </DialogTrigger>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>{CONVERT_TEXTS.title}</DialogTitle>
          <DialogDescription>{CONVERT_TEXTS.description}</DialogDescription>
        </DialogHeader>

        <div className="max-h-[60vh] space-y-4 overflow-y-auto p-1 text-sm">
          {hasVideos && (
            <fieldset className="space-y-3">
              <legend className="mb-1 font-medium">{CONVERT_TEXTS.videos}</legend>
              <div className="flex items-center gap-2" role="group" aria-label={CONVERT_TEXTS.preset}>
                <span>{CONVERT_TEXTS.preset}</span>
                {(Object.keys(PRESETS) as (keyof typeof PRESETS)[]).map((name) => (
                  <Button
                    key={name}
                    size="sm"
                    variant={preset === name ? "default" : "outline"}
                    aria-pressed={preset === name}
                    onClick={() => change({ ...params, video: PRESETS[name] })}
                  >
                    {name}
                  </Button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-4">
                <Choice
                  id="convert-video-format"
                  label={CONVERT_TEXTS.format}
                  value={video?.format ?? NONE}
                  options={formats(VIDEO_FORMATS)}
                  onChange={(value) => change({
                    ...params,
                    video: value === NONE ? undefined : { format: value as VideoFormat, quality: video?.quality ?? "high" },
                  })}
                />
                {video && (
                  <Choice
                    id="convert-quality"
                    label={CONVERT_TEXTS.quality}
                    value={video.quality}
                    options={QUALITIES.map((value) => [value, CONVERT_TEXTS.qualities[value]] as const)}
                    onChange={(value) => change({ ...params, video: { ...video, quality: value as Quality } })}
                  />
                )}
              </div>
              {video && (
                <table className="w-full">
                  <thead className="text-left text-muted-foreground">
                    <tr>
                      <th className="p-2">{CONVERT_TEXTS.video}</th>
                      <th className="p-2">{CONVERT_TEXTS.current}</th>
                      <th className="p-2">{CONVERT_TEXTS.mode}</th>
                      <th className="p-2">{CONVERT_TEXTS.size}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {current?.videos?.map(({ imgId, mode, estimatedBytes }) => {
                      const original = project.imgs.find((img) => img._id === imgId);
                      return (
                        <tr key={imgId} className="border-t">
                          <td className="break-all p-2">{original?.name ?? CONVERT_TEXTS.final}</td>
                          <td className="p-2">{original ? currentFormat(original) : "—"}</td>
                          <td className="p-2">{CONVERT_TEXTS.modes[mode]}</td>
                          <td className="whitespace-nowrap p-2">{formatNumber(estimatedBytes / MB)} MB</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </fieldset>
          )}

          <div role="status">
            {failure && <p className="text-destructive">{failure}</p>}
            {complete && !failure && !current && <LoaderCircle className="size-4 animate-spin" />}
            {sameFormat(project.imgs, params, current?.videos).map((img) => (
              <p key={img._id} className="break-words">{CONVERT_TEXTS.sameFormat(img.name)}</p>
            ))}
          </div>

          {hasImages && (
            <fieldset>
              <legend className="mb-1 font-medium">{CONVERT_TEXTS.images}</legend>
              <Choice
                id="convert-image-format"
                label={CONVERT_TEXTS.format}
                value={image?.format ?? NONE}
                options={formats(IMAGE_FORMATS)}
                onChange={(value) => change({ ...params, image: value === NONE ? undefined : { format: value as ImageFormat } })}
              />
            </fieldset>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => changeOpen(false)}>{CONVERT_TEXTS.cancel}</Button>
          <Button onClick={save} disabled={blocked || saving}>{CONVERT_TEXTS.save}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
