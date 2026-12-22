# Agent Plan — Data Layer

Working plan for the AI-assisted implementation. The original human plan lives in `PLAN.md` and is kept unchanged.

**Scope of this phase: data layer only.** No views, components, or routes until the data layer is done and reviewed.

---

## Principles

1. **Never overwrite silently.** Main fields hold the value we display; anything we corrected keeps what was originally received in an `issues` record.
2. **Lists are the source of truth for structure.** The machine list decides a machine's name and zone; the zone list decides zone names. Names/zones copied into an alert are only a fallback.
3. **Fail safe.** When data is ambiguous, prefer the interpretation that surfaces a problem rather than hides one.
4. **Same pipeline for REST and live.** REST alerts and socket alerts go through the same normalizer so they look identical.
5. **The client is a cache over the backend.** REST is the source of truth; live data is layered on top. Nothing is persisted (no localStorage) in v1.

---

## Cleaned alert

```ts
interface CleanAlert {
  id: string;
  machineId: string;
  machineName: string;   // machine list; falls back to alert's own value
  zoneId: string;        // the machine's zone; falls back to alert's own value
  zoneName: string;      // zone list
  severity: "critical" | "warning" | "info" | "other"; // "other" = unrecognized
  message: string;
  timestamp: Date | null;   // null → "Time unknown"
  acknowledged: boolean;
  source: "api" | "live";
  issues: AlertIssue[];     // empty = clean
}

interface AlertIssue {
  field: string;            // "zoneName", "timestamp", "severity", ...
  kind: "missing" | "conflict" | "invalid";
  received: unknown;        // what the alert actually said
  used: string | null;      // what we display instead
  note: string;             // human-readable explanation
}
```

### Rules

| Situation | Main field | Recorded issue |
|---|---|---|
| `machine_name` instead of `machineName` (alt-004) | Read it as `machineName` | None — format quirk, silently merged |
| Live alert `zoneName` is the zone id | Zone list name | None — format quirk, silently merged |
| Alert's zone/name disagrees with lists (alt-006) | Lists win | `conflict`, keeps received value |
| Machine not in machine list | Alert's own name/zone, or `Unknown machine (id)` | `invalid` |
| Timestamp missing, unparseable, before 2000, or >5 min in future (alt-005) | `null` ("Time unknown") | `invalid`/`missing`, keeps received value |
| Unrecognized severity | `"other"` | `invalid`, keeps received value |
| Missing message | `"(no message provided)"` | `missing` |
| `acknowledged` missing / not boolean | `false` (unacknowledged) | `invalid` |
| Missing id | Generated from machine + timestamp + message | `missing` |
| Record not an object (null, string…) | Skipped | Counted in a dataset-level warning |

**Deferred to UX phase:** how issues are displayed (assumed: small badge, expands on click), sort position of `timestamp: null` and `"other"` severity.

---

## Zones, machines, totals

| Value | Main field | Kept alongside |
|---|---|---|
| Zone health | API value | `derivedHealth` + reasons; mismatch recorded as an issue |
| Zone machine count | Counted from machine list | `reportedMachineCount`; mismatch recorded |
| Factory machine / zone totals | Counted from lists | `/status` values; mismatch recorded |
| Machine telemetry | Live reading if received, else REST | REST baseline + live reading with client receive time |
| Machine status | REST (socket never sends status) | — |

**Derived health rule:**
- **faulted:** any machine in `error`, or any unacknowledged critical alert
- **degraded:** any machine in `maintenance`, or any unacknowledged warning
- **healthy:** otherwise (idle machines and info alerts don't count)

---

## Merging and refreshing

- Alerts merged into one list keyed by `id`. If REST and live share an id, **REST wins**.
- Live alerts kept **in memory only**, capped at the **500 newest**.
- Polling: alerts **15s**; zones + machines **60s**; factory status **30s** (existing).
- When the feed recovers from stale/disconnected → refetch all REST data to cover the gap.
- Telemetry: latest reading per machine; subscribers notified at most every ~500ms to avoid constant re-rendering.

## Feed status

| State | Meaning |
|---|---|
| connecting | Just started, nothing received yet (first 10s) |
| connected | Message received within the last 10s |
| stale | Silent 10–30s |
| disconnected | Silent ≥30s, or socket reported closed |

Also exposed: last successful fetch time per REST source, API reachability, and the backend's own `connected` flag.

## Acknowledging

- `POST /api/alerts/:id/acknowledge` for **all** alerts.
- Optimistic: flips immediately, **rolls back on failure**, error surfaced to the caller.
- **Known consequence:** live alerts aren't stored by the mock, so acknowledging them always fails (404) and rolls back. Shown honestly, documented in NOTES.md.

---

## File layout

```
src/data/
  types.ts           CleanAlert, AlertIssue, ZoneView, MachineView, FeedStatus
  normalizeAlert.ts  pure: raw alert + lookups → CleanAlert
  deriveZones.ts     pure: derived health + reasons, counts, telemetry overlay
  liveStore.ts       socket → memory: live alerts (cap 500), latest telemetry, last-message time
  useFloorData.ts    the one hook pages use: zones, machines, alerts, totals, dataset issues
  useFeedStatus.ts   connecting / connected / stale / disconnected (ticks each second)
src/hooks/
  useMachines.ts          new: machines for all zones
  useAcknowledgeAlert.ts  optimistic update + rollback
  useAlerts, useZones     add polling intervals
  useFactoryWebSocket     fix stale-callback bug
```

## Verification

- **Vitest** unit tests for the pure functions:
  - each known bad alert (alt-004, alt-005, alt-006), unknown severity, live zoneName, unknown machine, missing id, non-object record
  - derived health, list-based counts, mismatch issues
- `npm run build` passes.
- Dev route to inspect the data: **next phase**, after the data layer is reviewed.

## Build order

1. Vitest setup
2. `types.ts`
3. `normalizeAlert.ts` + tests
4. `deriveZones.ts` + tests
5. Hook fixes (`useFactoryWebSocket`, polling, `useMachines`, `useAcknowledgeAlert`)
6. `liveStore.ts`, `useFeedStatus.ts`
7. `useFloorData.ts`
8. Build passes → commit

---

## For NOTES.md (mock limitations found)

- Mock API keeps state in page memory: acks reset on reload.
- Socket alerts are never stored by the mock → can't be acknowledged; dropped from REST.
- Socket alerts are generated per tab: two tabs see different live alerts.
- `/status.connected` is always `true`; uptime is hardcoded.
- Socket never sends status/health changes or close events.
- Data timestamps are from 2025-09-14 → relative "x ago" times would be meaningless.
