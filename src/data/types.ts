/**
 * Cleaned data shapes. Pages consume these, never the raw API types.
 * See AGENT-PLAN.md for the rules behind each field.
 */
import type { Alert, Machine, MachineTelemetry, Zone } from "../types";

export type Severity = Alert["severity"] | "other";
/** "unknown" = the API sent a health value we don't recognize */
export type Health = Zone["health"] | "unknown";
/** our own calculation never produces "unknown" */
export type DerivedHealth = Zone["health"];
/** "unknown" = the API sent a status we don't recognize */
export type MachineStatus = Machine["status"] | "unknown";

/** Id of the synthetic zone holding machines whose zone isn't in the zone list. */
export const UNASSIGNED_ZONE_ID = "__unassigned";

/**
 * A real problem we found in an alert: the main field shows what we used,
 * this keeps what was actually received. Format quirks that lose no
 * information (machine_name, zoneName sent as the zone id) are not recorded.
 */
export interface AlertIssue {
  field: string;
  kind: "missing" | "conflict" | "invalid";
  received: unknown;
  used: string | null;
  note: string;
}

export interface CleanAlert {
  id: string;
  machineId: string;
  machineName: string;
  zoneId: string;
  zoneName: string;
  severity: Severity;
  message: string;
  /** null = missing or implausible ("Time unknown") */
  timestamp: Date | null;
  acknowledged: boolean;
  source: "api" | "live";
  issues: AlertIssue[];
}

/** A problem with a zone or the dataset as a whole, not a single alert. */
export interface DataIssue {
  field: string;
  received: unknown;
  used: unknown;
  note: string;
}

export interface TelemetryReading {
  telemetry: MachineTelemetry;
  /** client clock (ms) when received, not the payload's timestamp */
  receivedAt: number;
}

/** Telemetry where any value may be missing/invalid (null → shown as "—"). */
export type TelemetryValues = { [K in keyof MachineTelemetry]: number | null };

export interface CleanZone {
  id: string;
  name: string;
  health: Health;
  /** null when the API value was missing or invalid */
  reportedMachineCount: number | null;
  issues: DataIssue[];
}

export interface CleanMachine {
  id: string;
  name: string;
  /** kept as a string: an unrecognized type just gets a generic label */
  type: string;
  /** UNASSIGNED_ZONE_ID if missing or not in the zone list */
  zoneId: string;
  status: MachineStatus;
  /** REST telemetry, kept as the baseline */
  restTelemetry: TelemetryValues;
  /** null = missing or unparseable ("Time unknown") */
  lastUpdated: Date | null;
  issues: DataIssue[];
}

export interface MachineView extends CleanMachine {
  /** latest live reading this session, if any */
  live: TelemetryReading | null;
  /** live reading if we have one, else REST */
  currentTelemetry: TelemetryValues;
}

export interface AlertCounts {
  critical: number;
  warning: number;
  info: number;
  other: number;
  total: number;
}

export interface ZoneView {
  id: string;
  name: string;
  /** main field: health as reported by the API ("unknown" if unrecognized) */
  health: Health;
  /** our calculation from machine status + open alerts */
  derivedHealth: DerivedHealth;
  /** true for the synthetic "Unassigned" zone */
  unassigned: boolean;
  derivedHealthReasons: string[];
  healthMismatch: boolean;
  machines: MachineView[];
  /** main field: counted from the machine list */
  machineCount: number;
  /** what GET /api/zones claimed (null if missing/invalid) */
  reportedMachineCount: number | null;
  /** unacknowledged alerts by severity */
  openAlerts: AlertCounts;
  issues: DataIssue[];
}

export type FeedStatus = "connecting" | "connected" | "stale" | "disconnected";
