/**
 * UX-phase ordering decisions (DRAFT — see AGENT-PLAN.md "UI drafts"):
 *  - Unacknowledged before acknowledged.
 *  - Severity: other (unrecognized) > critical > warning > info.
 *    Unrecognized severity goes to the top so a human classifies it.
 *  - Newest first within a severity; "Time unknown" last within its severity.
 */
import type { CleanAlert, Severity } from "../data/types";

export const SEVERITY_ORDER: Severity[] = ["other", "critical", "warning", "info"];
const RANK: Record<Severity, number> = { other: 0, critical: 1, warning: 2, info: 3 };

export function compareAlerts(a: CleanAlert, b: CleanAlert): number {
  if (a.acknowledged !== b.acknowledged) return a.acknowledged ? 1 : -1;
  const sev = RANK[a.severity] - RANK[b.severity];
  if (sev !== 0) return sev;
  const ta = a.timestamp?.getTime() ?? -Infinity;
  const tb = b.timestamp?.getTime() ?? -Infinity;
  if (ta !== tb) return tb - ta;
  return a.id.localeCompare(b.id);
}

export function sortAlerts(alerts: CleanAlert[]): CleanAlert[] {
  return [...alerts].sort(compareAlerts);
}
