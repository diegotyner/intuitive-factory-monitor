/**
 * Pure: untrusted zone / machine payloads → CleanZone / CleanMachine.
 * Same principles as normalizeAlert (AGENT-PLAN.md):
 *  - never overwrite silently: anything corrected keeps the received value in `issues`
 *  - fail safe: unrecognized health/status → "unknown" (shown, sorted as needing attention)
 *  - nothing disappears: machines with an unknown zone go to the "Unassigned" zone
 */
import type { MachineTelemetry } from "../types";
import {
  UNASSIGNED_ZONE_ID,
  type CleanMachine,
  type CleanZone,
  type DataIssue,
  type Health,
  type MachineStatus,
  type TelemetryValues,
} from "./types";

const HEALTHS: readonly string[] = ["healthy", "degraded", "faulted"];
const STATUSES: readonly string[] = ["running", "idle", "error", "maintenance"];
const METRICS: readonly (keyof MachineTelemetry)[] = ["temperature", "vibration", "throughput", "powerDraw"];

function str(v: unknown): string | null {
  return typeof v === "string" && v.trim() !== "" ? v.trim() : null;
}
function isRecord(v: unknown): v is Record<string, unknown> {
  return !!v && typeof v === "object" && !Array.isArray(v);
}

/** Returns null for records that can't be used at all (not an object, no id). */
export function normalizeZone(raw: unknown): CleanZone | null {
  if (!isRecord(raw)) return null;
  const id = str(raw.id);
  if (!id) return null;
  const issues: DataIssue[] = [];

  const reportedName = str(raw.name);
  const name = reportedName ?? id;
  if (!reportedName) issues.push({ field: "name", received: raw.name, used: name, note: `Zone "${id}" has no name; showing its id` });

  const healthRaw = typeof raw.health === "string" ? raw.health.trim().toLowerCase() : null;
  let health: Health;
  if (healthRaw && HEALTHS.includes(healthRaw)) {
    health = healthRaw as Health;
  } else {
    health = "unknown";
    issues.push({ field: "health", received: raw.health, used: "unknown", note: `${name} reported an unrecognized health ${JSON.stringify(raw.health) ?? "(missing)"}` });
  }

  let reportedMachineCount: number | null = null;
  if (typeof raw.machineCount === "number" && Number.isInteger(raw.machineCount) && raw.machineCount >= 0) {
    reportedMachineCount = raw.machineCount;
  } else {
    issues.push({ field: "machineCount", received: raw.machineCount, used: null, note: `${name} reported an invalid machine count` });
  }

  return { id, name, health, reportedMachineCount, issues };
}

/**
 * @param knownZoneIds zone ids from the zone list, or null while zones haven't loaded
 *   (the "unknown zone" check is skipped until then).
 */
export function normalizeMachine(raw: unknown, knownZoneIds: ReadonlySet<string> | null): CleanMachine | null {
  if (!isRecord(raw)) return null;
  const id = str(raw.id);
  if (!id) return null;
  const issues: DataIssue[] = [];

  const reportedName = str(raw.name);
  const name = reportedName ?? id;
  if (!reportedName) issues.push({ field: "name", received: raw.name, used: name, note: `Machine "${id}" has no name; showing its id` });

  const type = str(raw.type) ?? "unknown";
  if (!str(raw.type)) issues.push({ field: "type", received: raw.type, used: type, note: `${name} has no machine type` });

  const reportedZoneId = str(raw.zoneId);
  let zoneId = reportedZoneId ?? UNASSIGNED_ZONE_ID;
  if (!reportedZoneId) {
    issues.push({ field: "zoneId", received: raw.zoneId, used: UNASSIGNED_ZONE_ID, note: `${name} has no zone; shown under Unassigned` });
  } else if (knownZoneIds && !knownZoneIds.has(reportedZoneId)) {
    zoneId = UNASSIGNED_ZONE_ID;
    issues.push({ field: "zoneId", received: reportedZoneId, used: UNASSIGNED_ZONE_ID, note: `${name} is in zone "${reportedZoneId}", which isn't in the zone list; shown under Unassigned` });
  }

  const statusRaw = typeof raw.status === "string" ? raw.status.trim().toLowerCase() : null;
  let status: MachineStatus;
  if (statusRaw && STATUSES.includes(statusRaw)) {
    status = statusRaw as MachineStatus;
  } else {
    status = "unknown";
    issues.push({ field: "status", received: raw.status, used: "unknown", note: `${name} reported an unrecognized status ${JSON.stringify(raw.status) ?? "(missing)"}` });
  }

  const t = isRecord(raw.telemetry) ? raw.telemetry : {};
  const restTelemetry = {} as TelemetryValues;
  const badMetrics: string[] = [];
  for (const k of METRICS) {
    const v = t[k];
    if (typeof v === "number" && Number.isFinite(v)) restTelemetry[k] = v;
    else {
      restTelemetry[k] = null;
      badMetrics.push(k);
    }
  }
  if (badMetrics.length) {
    issues.push({
      field: "telemetry",
      received: isRecord(raw.telemetry) ? Object.fromEntries(badMetrics.map((k) => [k, t[k]])) : raw.telemetry,
      used: null,
      note: `${name} has missing or invalid telemetry: ${badMetrics.join(", ")}`,
    });
  }

  let lastUpdated: Date | null = null;
  const rawUpdated = str(raw.lastUpdated);
  const parsed = rawUpdated ? Date.parse(rawUpdated) : NaN;
  if (!Number.isNaN(parsed)) lastUpdated = new Date(parsed);
  else issues.push({ field: "lastUpdated", received: raw.lastUpdated, used: null, note: `${name} has a missing or unreadable last-updated time` });

  return { id, name, type, zoneId, status, restTelemetry, lastUpdated, issues };
}

/**
 * Normalize a whole list: skips unusable records and duplicate ids (keeping the
 * first), and reports both as dataset issues.
 */
export function normalizeList<T extends { id: string }>(
  rawList: unknown,
  normalize: (raw: unknown) => T | null,
  label: string
): { items: T[]; issues: DataIssue[] } {
  const issues: DataIssue[] = [];
  if (rawList === undefined) return { items: [], issues };
  if (!Array.isArray(rawList)) {
    return { items: [], issues: [{ field: label, received: rawList, used: [], note: `The ${label} response was not a list` }] };
  }
  const byId = new Map<string, T>();
  const duplicates: string[] = [];
  let unreadable = 0;
  for (const raw of rawList) {
    const item = normalize(raw);
    if (!item) unreadable++;
    else if (byId.has(item.id)) duplicates.push(item.id);
    else byId.set(item.id, item);
  }
  if (unreadable) issues.push({ field: label, received: unreadable, used: null, note: `${unreadable} ${label} record(s) were unreadable (no id) and skipped` });
  if (duplicates.length) issues.push({ field: `${label}.id`, received: duplicates, used: null, note: `Duplicate ${label} ids (kept the first): ${duplicates.join(", ")}` });
  return { items: [...byId.values()], issues };
}
