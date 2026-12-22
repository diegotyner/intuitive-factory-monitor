/**
 * Pure: untrusted alert payload (REST or socket) + lookups → CleanAlert.
 *
 * Rules (AGENT-PLAN.md):
 *  - Machine list decides machine name + zone; zone list decides zone name.
 *  - Real problems are recorded in `issues` with the received value.
 *  - Format quirks with the same meaning are merged silently:
 *      `machine_name` used instead of `machineName`
 *      `zoneName` that is just the (correct) zone id
 *  - Ambiguity fails safe: unknown severity → "other", bad ack → unacknowledged.
 */
import type { Machine, Zone } from "../types";
import type { AlertIssue, CleanAlert, Severity } from "./types";

export interface Lookups {
  machinesById: ReadonlyMap<string, Machine>;
  zonesById: ReadonlyMap<string, Zone>;
  /** false until machines + zones have loaded; "unknown machine/zone" checks are skipped until then */
  ready: boolean;
}

export function buildLookups(machines: Machine[] | undefined, zones: Zone[] | undefined): Lookups {
  return {
    machinesById: new Map((machines ?? []).map((m) => [m.id, m])),
    zonesById: new Map((zones ?? []).map((z) => [z.id, z])),
    ready: machines !== undefined && zones !== undefined,
  };
}

const KNOWN_SEVERITIES: readonly string[] = ["critical", "warning", "info"];
/** Anything earlier is treated as bogus (catches epoch-ish values like 1969-12-31). */
export const MIN_VALID_TIME = Date.UTC(2000, 0, 1);
/** Tolerated clock skew before a timestamp counts as "in the future". */
export const FUTURE_TOLERANCE_MS = 5 * 60_000;

function str(v: unknown): string | null {
  return typeof v === "string" && v.trim() !== "" ? v.trim() : null;
}

export function normalizeAlert(
  raw: unknown,
  source: CleanAlert["source"],
  lookups: Lookups,
  now: number = Date.now()
): CleanAlert | null {
  // Not an object at all: caller skips it and counts it as unreadable.
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const r = raw as Record<string, unknown>;
  const issues: AlertIssue[] = [];
  const issue = (field: string, kind: AlertIssue["kind"], received: unknown, used: string | null, note: string) =>
    issues.push({ field, kind, received, used, note });

  // ---- machine ----
  const reportedMachineId = str(r.machineId);
  const machineId = reportedMachineId ?? "unknown";
  const machine = reportedMachineId ? lookups.machinesById.get(reportedMachineId) : undefined;
  if (!reportedMachineId) {
    issue("machineId", "missing", r.machineId, null, "Alert has no machine id");
  } else if (lookups.ready && !machine) {
    issue("machineId", "invalid", reportedMachineId, null, `Machine "${reportedMachineId}" is not in the machine list`);
  }

  // ---- machine name ----
  const camelName = str(r.machineName);
  const snakeName = str(r.machine_name); // format quirk: same meaning, merged silently
  let nameConflictRecorded = false;
  if (camelName && snakeName && camelName !== snakeName) {
    issue(
      "machineName",
      "conflict",
      { machineName: camelName, machine_name: snakeName },
      machine?.name ?? camelName,
      `Alert has two different machine names: "${camelName}" and "${snakeName}"`
    );
    nameConflictRecorded = true;
  }
  const reportedName = camelName ?? snakeName;
  let machineName: string;
  if (machine) {
    machineName = machine.name;
    if (!reportedName) {
      issue("machineName", "missing", undefined, machine.name, "Machine name missing; filled from the machine list");
    } else if (reportedName !== machine.name && !nameConflictRecorded) {
      issue(
        "machineName",
        "conflict",
        reportedName,
        machine.name,
        `Alert calls the machine "${reportedName}"; the machine list says "${machine.name}"`
      );
    }
  } else {
    machineName = reportedName ?? `Unknown machine (${machineId})`;
  }

  // ---- zone: the machine's zone wins over what the alert claims ----
  const reportedZoneId = str(r.zoneId);
  const zoneId = machine?.zoneId ?? reportedZoneId ?? "unknown";
  if (machine && reportedZoneId && reportedZoneId !== machine.zoneId) {
    issue(
      "zoneId",
      "conflict",
      reportedZoneId,
      machine.zoneId,
      `Alert says zone "${reportedZoneId}", but ${machine.name} is in "${machine.zoneId}"`
    );
  } else if (!machine && !reportedZoneId) {
    issue("zoneId", "missing", r.zoneId, null, "Alert has no zone and its machine is unknown");
  }
  const zone = lookups.zonesById.get(zoneId);
  if (lookups.ready && !zone && zoneId !== "unknown") {
    issue("zoneId", "invalid", zoneId, null, `Zone "${zoneId}" is not in the zone list`);
  }

  // ---- zone name ----
  const reportedZoneName = str(r.zoneName);
  const zoneName = zone?.name ?? reportedZoneName ?? zoneId;
  const zoneNameIsJustTheId =
    reportedZoneName !== null &&
    reportedZoneId !== null &&
    reportedZoneName.toLowerCase() === reportedZoneId.toLowerCase() &&
    reportedZoneId === zoneId; // only silent if that id is also the one we trust
  if (zone && !zoneNameIsJustTheId) {
    if (!reportedZoneName) {
      issue("zoneName", "missing", r.zoneName, zone.name, "Zone name missing; filled from the zone list");
    } else if (reportedZoneName !== zone.name) {
      issue(
        "zoneName",
        "conflict",
        reportedZoneName,
        zone.name,
        `Alert labels the zone "${reportedZoneName}"; ${machineName} is in "${zone.name}"`
      );
    }
  }

  // ---- severity ----
  const sevRaw = typeof r.severity === "string" ? r.severity.trim().toLowerCase() : null;
  let severity: Severity;
  if (sevRaw && KNOWN_SEVERITIES.includes(sevRaw)) {
    severity = sevRaw as Severity;
  } else {
    severity = "other";
    issue(
      "severity",
      r.severity === undefined || r.severity === null ? "missing" : "invalid",
      r.severity,
      "other",
      `Unrecognized severity ${JSON.stringify(r.severity) ?? "undefined"}`
    );
  }

  // ---- timestamp ----
  let timestamp: Date | null = null;
  const rawTimestamp = str(r.timestamp);
  if (!rawTimestamp) {
    issue("timestamp", "missing", r.timestamp, null, "Alert has no timestamp");
  } else {
    const t = Date.parse(rawTimestamp);
    if (Number.isNaN(t)) {
      issue("timestamp", "invalid", rawTimestamp, null, `Unreadable timestamp "${rawTimestamp}"`);
    } else if (t < MIN_VALID_TIME) {
      issue("timestamp", "invalid", rawTimestamp, null, `Timestamp ${rawTimestamp} is implausibly old`);
    } else if (t > now + FUTURE_TOLERANCE_MS) {
      issue("timestamp", "invalid", rawTimestamp, null, `Timestamp ${rawTimestamp} is in the future`);
    } else {
      timestamp = new Date(t);
    }
  }

  // ---- message ----
  const reportedMessage = str(r.message);
  const message = reportedMessage ?? "(no message provided)";
  if (!reportedMessage) issue("message", "missing", r.message, message, "Alert has no message");

  // ---- acknowledged: fail safe to unacknowledged ----
  let acknowledged = false;
  if (typeof r.acknowledged === "boolean") {
    acknowledged = r.acknowledged;
  } else {
    issue(
      "acknowledged",
      r.acknowledged === undefined ? "missing" : "invalid",
      r.acknowledged,
      "false",
      "Acknowledged flag missing or not true/false; treated as unacknowledged"
    );
  }

  // ---- id ----
  let id = str(r.id);
  if (!id) {
    id = `generated:${machineId}:${rawTimestamp ?? ""}:${message}`;
    issue("id", "missing", r.id, id, "Alert has no id; generated one from machine, time and message");
  }

  return {
    id,
    machineId,
    machineName,
    zoneId,
    zoneName,
    severity,
    message,
    timestamp,
    acknowledged,
    source,
    issues,
  };
}
