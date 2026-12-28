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
import { operationsText, RUN_TEXTS } from "@/lib/error-messages";

// What the run costs, before anything is charged (REQ-F3-COM-006). `available` is null
// for who has no daily limit.
export function ConfirmRunDialog({
  open,
  operations,
  available,
  onClose,
  onConfirm,
}: {
  open: boolean;
  operations: number;
  available: number | null;
  onClose: () => void;
  onConfirm: () => void;
}) {
  return (
    <AlertDialog open={open} onOpenChange={(next) => !next && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{RUN_TEXTS.applyTitle}</AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div>
              <p>{operationsText(operations)}</p>
              {available !== null && <p>{RUN_TEXTS.available(available)}</p>}
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>{RUN_TEXTS.goBack}</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm}>{RUN_TEXTS.apply}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
