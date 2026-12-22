import { useMutation, useMutationState, useQueryClient } from "@tanstack/react-query";

export const ACKNOWLEDGE_MUTATION_KEY = ["acknowledge-alert"] as const;

/**
 * Acknowledge an alert: POST for every alert (REST and live).
 *
 * Optimistic via "pending variables": while the request is in flight the alert id
 * is reported by usePendingAcknowledgements(), and the data layer shows it as
 * acknowledged. On failure it stops being pending → automatic rollback; the
 * error is on the mutation for the caller to surface (e.g. mutate(id, { onError })).
 *
 * On success we wait for the alerts refetch before the mutation settles, so the
 * alert never flickers back to unacknowledged between POST and refetch.
 *
 * Known: live alerts aren't stored by the mock API, so this 404s and rolls back.
 */
export function useAcknowledgeAlert() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: ACKNOWLEDGE_MUTATION_KEY,
    mutationFn: async (alertId: string) => {
      const response = await fetch(`/api/alerts/${encodeURIComponent(alertId)}/acknowledge`, {
        method: "POST",
      });
      if (!response.ok) throw new Error(`Couldn't acknowledge alert (HTTP ${response.status})`);
      return response.json();
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["alerts"] }),
  });
}

/** Alert ids with an acknowledge request currently in flight. */
export function usePendingAcknowledgements(): Set<string> {
  const ids = useMutationState({
    filters: { mutationKey: ACKNOWLEDGE_MUTATION_KEY, status: "pending" },
    select: (mutation) => mutation.state.variables as string,
  });
  return new Set(ids);
}
