/**
 * Active problems (FE-TICKET-active-problems).
 *
 * Operators control how they look at alerts. Every choice lives in the URL
 * (shareable, survives refresh), and a caption always states the current
 * grouping and sort in plain words.
 *
 *  - View:          Grouped (default) | Live feed (one list, as alerts come in)
 *  - Group by:      Severity (default) | Zone | Machine          (grouped view)
 *  - Sort:          Severity, then newest (default) | Newest | Oldest
 *  - Acknowledged:  Separate section (default) | Mixed in | Hidden
 *  - Filters:       severity, zone, text search
 *
 * Live feed doesn't move rows under the operator: if they've scrolled down, new
 * alerts wait behind a "N new alerts" bar until they choose to show them.
 */
import {
  Box,
  Button,
  ButtonGroup,
  Collapse,
  Container,
  Flex,
  Heading,
  HStack,
  Icon,
  Input,
  InputGroup,
  InputLeftElement,
  Select,
  Stack,
  Text,
  Wrap,
  WrapItem,
} from "@chakra-ui/react";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { AlertList } from "../components/AlertList";
import { AlertCountChips, HealthBadge, SEVERITY_STYLE } from "../components/badges";
import { InfoCircleIcon } from "../components/icons";
import { EmptyBlock, ErrorBlock, LoadingBlock } from "../components/states";
import { countOpen } from "../data/deriveZones";
import type { CleanAlert, Severity, ZoneView } from "../data/types";
import { useFloorData } from "../data/useFloorData";
import { groupAlerts, type AlertGroup, type AlertGrouping } from "../lib/alertGroups";
import { SEVERITY_ORDER, sortAlerts, type AlertSort } from "../lib/alertSort";
import { plural } from "../lib/format";

type View = "grouped" | "feed";
type AckedMode = "separate" | "mixed" | "hidden";

// ------------------------------------------------------------------ URL state

function pick<T extends string>(value: string | null, allowed: readonly T[], fallback: T): T {
  return allowed.includes(value as T) ? (value as T) : fallback;
}

function useAlertView() {
  const [params, setParams] = useSearchParams();
  const view = pick(params.get("view"), ["grouped", "feed"] as const, "grouped");
  const group = pick(params.get("group"), ["severity", "zone", "machine"] as const, "severity");
  // Live feed defaults to newest-first; grouped defaults to severity.
  const sort = pick(params.get("sort"), ["severity", "newest", "oldest"] as const, view === "feed" ? "newest" : "severity");
  const acked = pick(params.get("acked"), ["separate", "mixed", "hidden"] as const, "separate");
  const severities = new Set((params.get("severity") ?? "").split(",").filter(Boolean) as Severity[]);
  const zone = params.get("zone") ?? "";
  const q = params.get("q") ?? "";

  // Functional update: two quick changes in a row can't overwrite each other.
  const update = (patch: Record<string, string | null>) =>
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        for (const [k, v] of Object.entries(patch)) {
          if (v) next.set(k, v);
          else next.delete(k);
        }
        return next;
      },
      { replace: true }
    );

  return {
    view,
    group,
    sort,
    acked,
    severities,
    zone,
    q,
    setView: (v: View) => update({ view: v === "grouped" ? null : v, sort: null }),
    setGroup: (g: AlertGrouping) => update({ group: g === "severity" ? null : g }),
    setSort: (s: AlertSort) => update({ sort: s }),
    setAcked: (m: AckedMode) => update({ acked: m === "separate" ? null : m }),
    toggleSeverity: (s: Severity) => {
      const n = new Set(severities);
      if (n.has(s)) n.delete(s);
      else n.add(s);
      update({ severity: [...n].join(",") || null });
    },
    setZone: (z: string) => update({ zone: z || null }),
    setQ: (v: string) => update({ q: v || null }),
    clearFilters: () => update({ severity: null, zone: null, q: null }),
    filtersActive: severities.size > 0 || !!zone || !!q,
  };
}

// ------------------------------------------------------------------ live feed: hold new arrivals

/** New alerts are held back while the operator is scrolled down; shown immediately at the top. */
function useHoldNewArrivals(ids: string[], enabled: boolean) {
  const [seen, setSeen] = useState<Set<string> | null>(null);
  const key = ids.join("|");

  useEffect(() => {
    if (!enabled) {
      setSeen(null);
      return;
    }
    setSeen((prev) => {
      if (!prev) return ids.length ? new Set(ids) : null; // first snapshot
      const hasNew = ids.some((id) => !prev.has(id));
      return hasNew && window.scrollY < 80 ? new Set(ids) : prev; // at the top: just show them
    });
    // `key` stands in for `ids` (a new array each render) so this only runs when the ids change.
  }, [enabled, key]);

  const held = enabled && seen ? new Set(ids.filter((id) => !seen.has(id))) : new Set<string>();
  return { held, showAll: () => setSeen(new Set(ids)) };
}

// ------------------------------------------------------------------ small pieces

function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  isDisabled,
}: {
  label: string;
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
  isDisabled?: boolean;
}) {
  return (
    <HStack spacing={2} opacity={isDisabled ? 0.4 : 1}>
      <Text fontSize="xs" fontWeight="bold" color="gray.600" textTransform="uppercase" letterSpacing="wide">
        {label}
      </Text>
      <ButtonGroup size="xs" isAttached variant="outline" isDisabled={isDisabled} role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <Button
            key={o.value}
            onClick={() => onChange(o.value)}
            variant={value === o.value ? "solid" : "outline"}
            colorScheme={value === o.value ? "blue" : "gray"}
            role="radio"
            aria-checked={value === o.value}
          >
            {o.label}
          </Button>
        ))}
      </ButtonGroup>
    </HStack>
  );
}

const SORT_WORDS: Record<AlertSort, string> = {
  severity: "worst severity first, then newest",
  newest: "newest first",
  oldest: "oldest first",
};
const GROUP_WORDS: Record<AlertGrouping, string> = { severity: "severity", zone: "zone", machine: "machine" };
const ACKED_WORDS: Record<AckedMode, string> = {
  separate: "acknowledged shown separately below",
  mixed: "acknowledged mixed in (dimmed)",
  hidden: "acknowledged hidden",
};

function GroupHeading({ group }: { group: AlertGroup }) {
  const open = countOpen(group.alerts);
  if (group.severity) {
    const s = SEVERITY_STYLE[group.severity];
    return (
      <HStack mb={2} color={`${s.color}.700`}>
        <Icon as={s.icon} />
        <Text fontWeight="bold" fontSize="sm" textTransform="uppercase" letterSpacing="wide">
          {s.label} · {group.alerts.length}
        </Text>
      </HStack>
    );
  }
  return (
    <HStack mb={2} spacing={3} wrap="wrap">
      <Text fontWeight="bold">{group.label}</Text>
      {group.zone && <HealthBadge health={group.zone.health} size="sm" />}
      {group.zoneName && <Text fontSize="sm" color="gray.500">{group.zoneName}</Text>}
      <AlertCountChips counts={open} />
    </HStack>
  );
}

function GroupedList({
  alerts,
  by,
  zones,
  pendingAckIds,
}: {
  alerts: CleanAlert[];
  by: AlertGrouping;
  zones: ZoneView[];
  pendingAckIds: ReadonlySet<string>;
}) {
  const groups = groupAlerts(alerts, by, zones);
  return (
    <Stack spacing={4}>
      {groups.map((g) => (
        <Box key={g.key}>
          <GroupHeading group={g} />
          <AlertList alerts={g.alerts} pendingAckIds={pendingAckIds} showZone={by !== "zone"} showMachine={by !== "machine"} />
        </Box>
      ))}
    </Stack>
  );
}

// ------------------------------------------------------------------ page

function matchesText(a: CleanAlert, q: string) {
  const s = q.toLowerCase();
  return [a.message, a.machineName, a.zoneName, a.machineId].some((f) => f.toLowerCase().includes(s));
}

export function Alerts() {
  const data = useFloorData();
  const queryClient = useQueryClient();
  const v = useAlertView();
  const [showAckedSection, setShowAckedSection] = useState(false);

  // Zone + text filters first; severity chip counts are computed on that subset.
  const scoped = useMemo(
    () => data.alerts.filter((a) => (!v.zone || a.zoneId === v.zone) && (!v.q || matchesText(a, v.q))),
    [data.alerts, v.zone, v.q]
  );
  const filtered = useMemo(
    () => scoped.filter((a) => !v.severities.size || v.severities.has(a.severity)),
    [scoped, v.severities]
  );

  const mixed = v.acked === "mixed";
  const sorted = useMemo(() => sortAlerts(filtered, { sort: v.sort, ackedLast: !mixed }), [filtered, v.sort, mixed]);
  const openList = sorted.filter((a) => !a.acknowledged);
  const ackedList = sorted.filter((a) => a.acknowledged);
  const mainList = mixed ? sorted : openList;

  const isFeed = v.view === "feed";
  const { held, showAll } = useHoldNewArrivals(mainList.map((a) => a.id), isFeed);
  const visibleMain = isFeed ? mainList.filter((a) => !held.has(a.id)) : mainList;

  const openCountBySeverity = Object.fromEntries(
    SEVERITY_ORDER.map((s) => [s, scoped.filter((a) => !a.acknowledged && a.severity === s).length])
  ) as Record<Severity, number>;

  const header = (
    <Flex justify="space-between" align="baseline" wrap="wrap" gap={2}>
      <Heading size="lg">Alerts</Heading>
      <Text color="gray.600">
        {plural(data.totals.openAlerts.total, "open alert")} · {data.totals.acknowledgedAlerts} acknowledged · {data.alerts.length} total
      </Text>
    </Flex>
  );

  if (data.isLoading && !data.errors.alerts) {
    return (
      <Container maxW="container.xl" py={6}>
        {header}
        <Box mt={6}><LoadingBlock lines={5} /></Box>
      </Container>
    );
  }
  if (data.errors.alerts && !data.alerts.length) {
    return (
      <Container maxW="container.xl" py={6}>
        {header}
        <Box mt={6}>
          <ErrorBlock
            title="Couldn't load alerts"
            detail={`${data.errors.alerts.message}. Alerts may exist that aren't shown here.`}
            onRetry={() => queryClient.invalidateQueries({ queryKey: ["alerts"] })}
          />
        </Box>
      </Container>
    );
  }

  const nothingAtAll = data.alerts.length === 0;
  const caption = isFeed
    ? `Live feed · ${SORT_WORDS[v.sort]} · ${ACKED_WORDS[v.acked]}`
    : `Grouped by ${GROUP_WORDS[v.group]} · ${SORT_WORDS[v.sort]} within each group · ${ACKED_WORDS[v.acked]}`;

  return (
    <Container maxW="container.xl" py={6}>
      <Stack spacing={4}>
        {header}

        {data.errors.alerts && (
          <Text fontSize="sm" color="orange.700">
            Couldn't refresh alerts ({data.errors.alerts.message}). Showing the last list we received.
          </Text>
        )}

        {!nothingAtAll && (
          <Box bg="white" borderWidth="1px" borderRadius="lg" p={3}>
            <Stack spacing={3}>
              {/* Filters: what to include */}
              <Wrap spacing={3} align="center">
                <WrapItem>
                  <HStack spacing={2}>
                    {SEVERITY_ORDER.filter((s) => s !== "other" || openCountBySeverity.other > 0).map((s) => {
                      const on = v.severities.has(s);
                      return (
                        <Button
                          key={s}
                          size="sm"
                          variant={on ? "solid" : "outline"}
                          colorScheme={SEVERITY_STYLE[s].color}
                          leftIcon={<Icon as={SEVERITY_STYLE[s].icon} />}
                          onClick={() => v.toggleSeverity(s)}
                          aria-pressed={on}
                        >
                          {SEVERITY_STYLE[s].label} ({openCountBySeverity[s]})
                        </Button>
                      );
                    })}
                  </HStack>
                </WrapItem>
                <WrapItem>
                  <Select size="sm" value={v.zone} onChange={(e) => v.setZone(e.target.value)} w="200px" bg="white" aria-label="Filter by zone">
                    <option value="">All zones</option>
                    {data.zones.map((z) => (
                      <option key={z.id} value={z.id}>{z.name}</option>
                    ))}
                  </Select>
                </WrapItem>
                <WrapItem>
                  <InputGroup size="sm" w="240px">
                    <InputLeftElement pointerEvents="none" color="gray.400">⌕</InputLeftElement>
                    <Input placeholder="Search machine or message" value={v.q} onChange={(e) => v.setQ(e.target.value)} bg="white" aria-label="Search alerts" />
                  </InputGroup>
                </WrapItem>
                {v.filtersActive && (
                  <WrapItem>
                    <Button size="sm" variant="ghost" onClick={v.clearFilters}>Clear filters</Button>
                  </WrapItem>
                )}
              </Wrap>

              {/* View controls: how to look at it */}
              <Wrap spacing={5} align="center" pt={3} borderTopWidth="1px">
                <WrapItem>
                  <Segmented label="View" value={v.view} onChange={v.setView} options={[
                    { value: "grouped", label: "Grouped" },
                    { value: "feed", label: "Live feed" },
                  ]} />
                </WrapItem>
                <WrapItem>
                  <Segmented label="Group by" value={v.group} onChange={v.setGroup} isDisabled={isFeed} options={[
                    { value: "severity", label: "Severity" },
                    { value: "zone", label: "Zone" },
                    { value: "machine", label: "Machine" },
                  ]} />
                </WrapItem>
                <WrapItem>
                  <Segmented label="Sort" value={v.sort} onChange={v.setSort} options={[
                    { value: "severity", label: "Severity" },
                    { value: "newest", label: "Newest" },
                    { value: "oldest", label: "Oldest" },
                  ]} />
                </WrapItem>
                <WrapItem>
                  <Segmented label="Acknowledged" value={v.acked} onChange={v.setAcked} options={[
                    { value: "separate", label: "Separate" },
                    { value: "mixed", label: "Mixed in" },
                    { value: "hidden", label: "Hidden" },
                  ]} />
                </WrapItem>
              </Wrap>
              <Text fontSize="sm" color="gray.600" aria-live="polite">{caption}</Text>
            </Stack>
          </Box>
        )}

        {nothingAtAll ? (
          <EmptyBlock title="All clear" detail="There are no alerts on the floor right now. New alerts appear here automatically. No need to refresh." />
        ) : filtered.length === 0 ? (
          <EmptyBlock
            title="No alerts match these filters"
            detail={`${plural(data.alerts.length, "alert")} hidden by the current filters.`}
            icon={InfoCircleIcon}
            color="gray"
            action={<Button size="sm" onClick={v.clearFilters}>Clear filters</Button>}
          />
        ) : (
          <>
            <Box>
              <Heading size="md" mb={3}>
                {mixed ? `All alerts (${mainList.length})` : `Needs attention (${openList.length})`}
              </Heading>

              {isFeed && held.size > 0 && (
                <Box position="sticky" top={2} zIndex={2} mb={3} textAlign="center">
                  <Button size="sm" colorScheme="blue" boxShadow="md" onClick={() => { showAll(); window.scrollTo({ top: 0, behavior: "smooth" }); }}>
                    ↑ {plural(held.size, "new alert")}: show
                  </Button>
                </Box>
              )}

              {mainList.length === 0 ? (
                <EmptyBlock title="Nothing open" detail="Every alert in this view has been acknowledged." />
              ) : isFeed ? (
                <AlertList alerts={visibleMain} pendingAckIds={data.pendingAckIds} />
              ) : (
                <GroupedList alerts={mainList} by={v.group} zones={data.zones} pendingAckIds={data.pendingAckIds} />
              )}
            </Box>

            {v.acked === "separate" && ackedList.length > 0 && (
              <Box>
                <Button variant="ghost" size="sm" onClick={() => setShowAckedSection((s) => !s)} px={0} aria-expanded={showAckedSection}>
                  {showAckedSection ? "▾" : "▸"} Acknowledged ({ackedList.length})
                </Button>
                <Collapse in={showAckedSection} animateOpacity>
                  <Box mt={2}>
                    <AlertList alerts={ackedList} pendingAckIds={data.pendingAckIds} showZone={!v.zone} />
                  </Box>
                </Collapse>
              </Box>
            )}

            {v.acked === "hidden" && ackedList.length > 0 && (
              <Text fontSize="sm" color="gray.600">
                {plural(ackedList.length, "acknowledged alert")} hidden.{" "}
                <Button size="sm" variant="link" colorScheme="blue" onClick={() => v.setAcked("separate")}>Show</Button>
              </Text>
            )}
          </>
        )}
      </Stack>
    </Container>
  );
}
