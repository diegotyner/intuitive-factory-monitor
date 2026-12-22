/**
 * Alert ordering (UX decisions):
 *  - "severity" (default): unrecognized > critical > warning > info, then newest first.
 *    Unrecognized severity goes to the top so a human classifies it.
 *  - "newest" / "oldest": by time only. "Time unknown" always sorts last.
 *  - ackedLast (default true): unacknowledged before acknowledged. Off when the
 *    operator chooses to mix acknowledged alerts into the list.
 */
import type { CleanAlert, Severity } from "../data/types";

export type AlertSort = "severity" | "newest" | "oldest";

export const SEVERITY_ORDER: Severity[] = ["other", "critical", "warning", "info"];
const RANK: Record<Severity, number> = { other: 0, critical: 1, warning: 2, info: 3 };

function byTime(a: CleanAlert, b: CleanAlert, newestFirst: boolean): number {
  const ta = a.timestamp?.getTime();
  const tb = b.timestamp?.getTime();
  if (ta === undefined && tb === undefined) return 0;
  if (ta === undefined) return 1; // unknown time last
  if (tb === undefined) return -1;
  return newestFirst ? tb - ta : ta - tb;
}

export function makeAlertComparator({ sort = "severity", ackedLast = true }: { sort?: AlertSort; ackedLast?: boolean } = {}) {
  return (a: CleanAlert, b: CleanAlert): number => {
    if (ackedLast && a.acknowledged !== b.acknowledged) return a.acknowledged ? 1 : -1;
    if (sort === "severity") {
      const sev = RANK[a.severity] - RANK[b.severity];
      if (sev !== 0) return sev;
    }
    return byTime(a, b, sort !== "oldest") || a.id.localeCompare(b.id);
  };
}

export const compareAlerts = makeAlertComparator();

export function sortAlerts(alerts: CleanAlert[], opts?: { sort?: AlertSort; ackedLast?: boolean }): CleanAlert[] {
  return [...alerts].sort(opts ? makeAlertComparator(opts) : compareAlerts);
}
