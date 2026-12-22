/**
 * Active problems (FE-TICKET-active-problems), DRAFT.
 *
 *  - Open alerts first, grouped under severity headings (worst first), so on a
 *    50-alert night the criticals are the first thing on screen.
 *  - Acknowledged alerts stay visible in a collapsed section with a count.
 *  - Filters (severity, zone, search) live in the URL so zones can deep-link here.
 *  - Distinct states for loading, error, nothing at all, and nothing matching filters.
 */
import {
  Box,
  Button,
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
import { useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { AlertList } from "../components/AlertList";
import { SEVERITY_STYLE } from "../components/badges";
import { EmptyBlock, ErrorBlock, LoadingBlock } from "../components/states";
import type { CleanAlert, Severity } from "../data/types";
import { useFloorData } from "../data/useFloorData";
import { SEVERITY_ORDER, sortAlerts } from "../lib/alertSort";
import { plural } from "../lib/format";
import { InfoCircleIcon } from "../components/icons";

function useFilters() {
  const [params, setParams] = useSearchParams();
  const severities = new Set((params.get("severity") ?? "").split(",").filter(Boolean) as Severity[]);
  const zone = params.get("zone") ?? "";
  const q = params.get("q") ?? "";
  const update = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [k, v] of Object.entries(patch)) {
      if (v) next.set(k, v);
      else next.delete(k);
    }
    setParams(next, { replace: true });
  };
  return {
    severities,
    zone,
    q,
    toggleSeverity: (s: Severity) => {
      const n = new Set(severities);
      if (n.has(s)) n.delete(s);
      else n.add(s);
      update({ severity: [...n].join(",") || null });
    },
    setZone: (z: string) => update({ zone: z || null }),
    setQ: (v: string) => update({ q: v || null }),
    clear: () => setParams(new URLSearchParams(), { replace: true }),
    active: severities.size > 0 || !!zone || !!q,
  };
}

function matchesText(a: CleanAlert, q: string) {
  const s = q.toLowerCase();
  return [a.message, a.machineName, a.zoneName, a.machineId].some((f) => f.toLowerCase().includes(s));
}

export function Alerts() {
  const data = useFloorData();
  const queryClient = useQueryClient();
  const f = useFilters();
  const [showAcked, setShowAcked] = useState(false);

  // Zone + text filters first; severity counts are computed on that subset so the chips stay informative.
  const scoped = useMemo(
    () => data.alerts.filter((a) => (!f.zone || a.zoneId === f.zone) && (!f.q || matchesText(a, f.q))),
    [data.alerts, f.zone, f.q]
  );
  const visible = useMemo(
    () => sortAlerts(scoped.filter((a) => !f.severities.size || f.severities.has(a.severity))),
    [scoped, f.severities]
  );
  const open = visible.filter((a) => !a.acknowledged);
  const acked = visible.filter((a) => a.acknowledged);
  const openCountBySeverity = Object.fromEntries(
    SEVERITY_ORDER.map((s) => [s, scoped.filter((a) => !a.acknowledged && a.severity === s).length])
  ) as Record<Severity, number>;

  const header = (
    <Flex justify="space-between" align="baseline" wrap="wrap" gap={2}>
      <Heading size="lg">Alerts</Heading>
      <Text color="gray.600">
        {plural(data.totals.openAlerts.total, "open alert")} · {data.totals.acknowledgedAlerts} acknowledged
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

  return (
    <Container maxW="container.xl" py={6}>
      <Stack spacing={5}>
        {header}

        {data.errors.alerts && (
          <Text fontSize="sm" color="orange.700">
            Couldn't refresh alerts ({data.errors.alerts.message}). Showing the last list we received.
          </Text>
        )}

        {!nothingAtAll && (
          <Box bg="white" borderWidth="1px" borderRadius="lg" p={3}>
            <Wrap spacing={3} align="center">
              <WrapItem>
                <HStack spacing={2}>
                  {SEVERITY_ORDER.filter((s) => s !== "other" || openCountBySeverity.other > 0).map((s) => {
                    const on = f.severities.has(s);
                    return (
                      <Button
                        key={s}
                        size="sm"
                        variant={on ? "solid" : "outline"}
                        colorScheme={SEVERITY_STYLE[s].color}
                        leftIcon={<Icon as={SEVERITY_STYLE[s].icon} />}
                        onClick={() => f.toggleSeverity(s)}
                        aria-pressed={on}
                      >
                        {SEVERITY_STYLE[s].label} ({openCountBySeverity[s]})
                      </Button>
                    );
                  })}
                </HStack>
              </WrapItem>
              <WrapItem>
                <Select size="sm" value={f.zone} onChange={(e) => f.setZone(e.target.value)} w="220px" bg="white" aria-label="Filter by zone">
                  <option value="">All zones</option>
                  {data.zones.map((z) => (
                    <option key={z.id} value={z.id}>{z.name}</option>
                  ))}
                </Select>
              </WrapItem>
              <WrapItem>
                <InputGroup size="sm" w="260px">
                  <InputLeftElement pointerEvents="none" color="gray.400">⌕</InputLeftElement>
                  <Input
                    placeholder="Search machine or message"
                    value={f.q}
                    onChange={(e) => f.setQ(e.target.value)}
                    bg="white"
                    aria-label="Search alerts"
                  />
                </InputGroup>
              </WrapItem>
              {f.active && (
                <WrapItem>
                  <Button size="sm" variant="ghost" onClick={f.clear}>Clear filters</Button>
                </WrapItem>
              )}
            </Wrap>
          </Box>
        )}

        {nothingAtAll ? (
          <EmptyBlock
            title="All clear"
            detail="There are no alerts on the floor right now. New alerts appear here automatically. No need to refresh."
          />
        ) : visible.length === 0 ? (
          <EmptyBlock
            title="No alerts match these filters"
            detail={`${plural(data.alerts.length, "alert")} hidden by the current filters.`}
            icon={InfoCircleIcon}
            color="gray"
            action={<Button size="sm" onClick={f.clear}>Clear filters</Button>}
          />
        ) : (
          <>
            <Box>
              <Heading size="md" mb={3}>Needs attention ({open.length})</Heading>
              {open.length === 0 ? (
                <EmptyBlock title="Nothing open" detail="Every alert in this view has been acknowledged." />
              ) : (
                <Stack spacing={4}>
                  {SEVERITY_ORDER.map((s) => {
                    const group = open.filter((a) => a.severity === s);
                    if (!group.length) return null;
                    return (
                      <Box key={s}>
                        <HStack mb={2} color={`${SEVERITY_STYLE[s].color}.700`}>
                          <Icon as={SEVERITY_STYLE[s].icon} />
                          <Text fontWeight="bold" fontSize="sm" textTransform="uppercase" letterSpacing="wide">
                            {SEVERITY_STYLE[s].label} · {group.length}
                          </Text>
                        </HStack>
                        <AlertList alerts={group} pendingAckIds={data.pendingAckIds} showZone={!f.zone} />
                      </Box>
                    );
                  })}
                </Stack>
              )}
            </Box>

            {acked.length > 0 && (
              <Box>
                <Button variant="ghost" size="sm" onClick={() => setShowAcked((v) => !v)} px={0} aria-expanded={showAcked}>
                  {showAcked ? "▾" : "▸"} Acknowledged ({acked.length})
                </Button>
                <Collapse in={showAcked} animateOpacity>
                  <Box mt={2}>
                    <AlertList alerts={acked} pendingAckIds={data.pendingAckIds} showZone={!f.zone} />
                  </Box>
                </Collapse>
              </Box>
            )}
          </>
        )}
      </Stack>
    </Container>
  );
}
