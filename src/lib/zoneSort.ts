import type { Health, ZoneView } from "../data/types";

/** "unknown" ranks with faulted: if we can't tell a zone's health, someone should look. */
const HEALTH_RANK: Record<Health, number> = { faulted: 2, unknown: 2, degraded: 1, healthy: 0 };

/**
 * Most urgent first (DRAFT): reported health, then our derived health
 * (so a "degraded" zone whose data says "faulted" ranks above other degraded
 * zones), then open critical, then open total, then name.
 */
export function compareZonesByUrgency(a: ZoneView, b: ZoneView): number {
  return (
    HEALTH_RANK[b.health] - HEALTH_RANK[a.health] ||
    HEALTH_RANK[b.derivedHealth] - HEALTH_RANK[a.derivedHealth] ||
    b.openAlerts.critical + b.openAlerts.other - (a.openAlerts.critical + a.openAlerts.other) ||
    b.openAlerts.total - a.openAlerts.total ||
    a.name.localeCompare(b.name)
  );
}

/** Decided: "needs attention" follows the SERVER's health (so it always agrees with zone badges). */
export function needsAttention(z: ZoneView): boolean {
  return z.health !== "healthy";
}

/** Server says healthy, but machine/alert data disagrees: listed separately as a flag. */
export function isFlagged(z: ZoneView): boolean {
  return z.health === "healthy" && z.healthMismatch;
}
