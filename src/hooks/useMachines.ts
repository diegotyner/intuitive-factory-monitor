import { useQueries } from "@tanstack/react-query";

/**
 * Machines for every zone (there is no "all machines" endpoint).
 * `data` stays undefined until every zone's request has succeeded, so callers
 * never see a partial machine list (which would make counts wrong).
 * Records are returned raw (unknown): the data layer validates them.
 */
export function useMachines(zoneIds: string[] | undefined) {
  return useQueries({
    queries: (zoneIds ?? []).map((zoneId) => ({
      queryKey: ["zones", zoneId, "machines"],
      queryFn: async (): Promise<unknown> => {
        const response = await fetch(`/api/zones/${encodeURIComponent(zoneId)}/machines`);
        if (!response.ok) throw new Error(`Failed to fetch machines for zone ${zoneId}`);
        return response.json();
      },
      // Machine status isn't pushed over the socket, so poll for changes.
      refetchInterval: 60000,
    })),
    combine: (results) => {
      const complete = zoneIds !== undefined && results.every((r) => r.data !== undefined);
      return {
        // A zone whose response isn't a list contributes its raw value, so the data layer can flag it.
        data: complete ? results.flatMap((r) => (Array.isArray(r.data) ? r.data : [r.data])) : undefined,
        isLoading: zoneIds === undefined || results.some((r) => r.isLoading),
        isError: results.some((r) => r.isError),
        error: results.find((r) => r.error)?.error ?? null,
        /** oldest successful fetch across zones (0 = not all loaded yet) */
        dataUpdatedAt: complete ? Math.min(...results.map((r) => r.dataUpdatedAt)) : 0,
      };
    },
  });
}
