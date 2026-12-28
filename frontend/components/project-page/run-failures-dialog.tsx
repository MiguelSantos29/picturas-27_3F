import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { errorText, refundText, RUN_TEXTS } from "@/lib/error-messages";
import type { ProjectRun } from "@/lib/projects";

// The only notice about the failures of a run (REQ-F3-COM-039)
export function RunFailuresDialog({
  run,
  onClose,
  onSeeResults,
}: {
  run: ProjectRun | null;
  onClose: (runId: string) => void;
  onSeeResults: () => void;
}) {
  if (!run) return null;
  const refund = refundText(run.refunded);
  const hasResults = run.status === "completed_with_failures";

  return (
    <AlertDialog open>
      <AlertDialogContent onEscapeKeyDown={() => onClose(run.runId)}>
        <AlertDialogHeader>
          <AlertDialogTitle>
            {hasResults ? RUN_TEXTS.withFailures : RUN_TEXTS.failed}
          </AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="max-h-[50vh] overflow-y-auto space-y-2">
              <ul className="space-y-1">
                {run.failed.map(({ imgId, name, code }) => (
                  <li key={imgId ?? "run"} className="break-words">
                    {name && <b>{name}: </b>}
                    {errorText(code)}
                  </li>
                ))}
              </ul>
              {refund && <p>{refund}</p>}
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel onClick={() => onClose(run.runId)}>
            {RUN_TEXTS.close}
          </AlertDialogCancel>
          {hasResults && (
            <AlertDialogAction
              onClick={() => {
                onClose(run.runId);
                onSeeResults();
              }}
            >
              {RUN_TEXTS.seeResults}
            </AlertDialogAction>
          )}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
