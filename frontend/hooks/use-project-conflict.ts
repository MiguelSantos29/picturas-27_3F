import { useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { useToast } from "@/hooks/use-toast";
import { CONFLICT_TEXTS, isVersionConflict } from "@/lib/error-messages";
import { useSession } from "@/providers/session-provider";

/**
 * Somebody else changed the project (docs/F3-contratos.md, section 5.3). The function says so,
 * reads the project again and returns true; with any other error it returns false.
 */
export function useProjectConflict(projectId: string) {
  const qc = useQueryClient();
  const { toast } = useToast();
  const session = useSession();
  const searchParams = useSearchParams();
  const ownerId = searchParams.get("owner") ?? session.user._id;
  const shareId = searchParams.get("share") ?? undefined;

  return (error: unknown) => {
    if (!isVersionConflict(error)) return false;
    toast({ ...CONFLICT_TEXTS, variant: "destructive" });
    qc.invalidateQueries({
      queryKey: ["project", session.user._id, projectId, session.token, ownerId, shareId],
      refetchType: "all",
    });
    return true;
  };
}
