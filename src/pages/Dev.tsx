/**
 * Dev-only data inspector. Not part of the operator UI: shows what the data
 * layer consumes (raw) and produces (clean), plus controls to exercise it.
 * Only routed when import.meta.env.DEV.
 */
import {
  Badge,
  Box,
  Button,
  ButtonGroup,
  Code,
  Container,
  Heading,
  HStack,
  ListItem,
  SimpleGrid,
  Stat,
  StatHelpText,
  StatLabel,
  StatNumber,
  Tab,
  Table,
  TabList,
  TabPanel,
  TabPanels,
  Tabs,
  Tbody,
  Td,
  Text,
  Th,
  Thead,
  Tr,
  UnorderedList,
  useToast,
  VStack,
} from "@chakra-ui/react";
import { useQueryClient } from "@tanstack/react-query";
import { Fragment, useState, useSyncExternalStore } from "react";
import { liveStore } from "../data/liveStore";
import type { CleanAlert, DataIssue } from "../data/types";
import { useFeedStatus } from "../data/useFeedStatus";
import { useFloorData } from "../data/useFloorData";
import { useAcknowledgeAlert } from "../hooks/useAcknowledgeAlert";
import { useAlerts } from "../hooks/useAlerts";
import { useFactoryStatus } from "../hooks/useFactoryStatus";
import { useMachines } from "../hooks/useMachines";
import { useZones } from "../hooks/useZones";
import { mockWebSocket } from "../mocks/websocket";

const ago = (ms: number | null | undefined) =>
  ms === null || ms === undefined ? "never" : `${Math.round(ms / 1000)}s ago`;
const since = (t: number | null | undefined, now: number) => (t ? ago(now - t) : "never");

function Json({ value }: { value: unknown }) {
  return (
    <Code as="pre" display="block" whiteSpace="pre-wrap" fontSize="xs" p={2} maxH="400px" overflow="auto">
      {JSON.stringify(value, null, 2)}
    </Code>
  );
}

function IssueList({ issues }: { issues: { note: string; field: string; received: unknown }[] }) {
  if (!issues.length) return <Text color="gray.500" fontSize="sm">No issues</Text>;
  return (
    <UnorderedList fontSize="sm" spacing={1}>
      {issues.map((i, n) => (
        <ListItem key={n}>
          <Code fontSize="xs">{i.field}</Code> {i.note}{" "}
          <Text as="span" color="gray.500">(received: {JSON.stringify(i.received)})</Text>
        </ListItem>
      ))}
    </UnorderedList>
  );
}

// ---------------------------------------------------------------- controls

function Controls() {
  const queryClient = useQueryClient();
  const toast = useToast();

  const setScenario = (name: string) => {
    const fn = (window as unknown as { __setAlertScenario?: (s: string) => void }).__setAlertScenario;
    fn?.(name);
    queryClient.invalidateQueries({ queryKey: ["alerts"] });
    toast({ title: `Alert scenario: ${name}`, status: "info", duration: 1500 });
  };

  return (
    <HStack spacing={6} wrap="wrap">
      <HStack>
        <Text fontSize="sm" fontWeight="bold">Alert scenario</Text>
        <ButtonGroup size="xs" isAttached variant="outline">
          <Button onClick={() => setScenario("default")}>default (6)</Button>
          <Button onClick={() => setScenario("stress")}>stress (50)</Button>
          <Button onClick={() => setScenario("empty")}>empty (0)</Button>
        </ButtonGroup>
      </HStack>
      <HStack>
        <Text fontSize="sm" fontWeight="bold">Mock socket</Text>
        <ButtonGroup size="xs" isAttached variant="outline">
          {/* Stops the mock's timers: no close event, so the feed goes stale → disconnected by timer. */}
          <Button onClick={() => mockWebSocket.disconnect()}>silence feed</Button>
          <Button onClick={() => mockWebSocket.connect()}>resume feed</Button>
        </ButtonGroup>
      </HStack>
      <Button size="xs" variant="outline" onClick={() => queryClient.invalidateQueries()}>
        refetch all REST
      </Button>
    </HStack>
  );
}

// ---------------------------------------------------------------- overview

function Overview() {
  const data = useFloorData();
  const feed = useFeedStatus();
  const { totals } = data;
  const feedColor = { connecting: "blue", connected: "green", stale: "orange", disconnected: "red" }[feed.feed];

  return (
    <VStack align="stretch" spacing={6}>
      <SimpleGrid columns={{ base: 2, md: 4 }} spacing={4}>
        <Stat>
          <StatLabel>Live feed</StatLabel>
          <StatNumber><Badge colorScheme={feedColor} fontSize="md">{feed.feed}</Badge></StatNumber>
          <StatHelpText>last message {ago(feed.feedAgeMs)}</StatHelpText>
        </Stat>
        <Stat>
          <StatLabel>REST API</StatLabel>
          <StatNumber><Badge colorScheme={feed.api === "ok" ? "green" : feed.api === "error" ? "red" : "blue"} fontSize="md">{feed.api}</Badge></StatNumber>
          <StatHelpText>alerts fetched {ago(feed.alertsAgeMs)}</StatHelpText>
        </Stat>
        <Stat>
          <StatLabel>Backend says floor connected</StatLabel>
          <StatNumber>{String(feed.floorConnected)}</StatNumber>
          <StatHelpText>from /api/factory/status</StatHelpText>
        </Stat>
        <Stat>
          <StatLabel>Loading</StatLabel>
          <StatNumber>{String(data.isLoading)}</StatNumber>
          <StatHelpText>pending acks: {data.pendingAckIds.size}</StatHelpText>
        </Stat>
      </SimpleGrid>

      <Box>
        <Heading size="sm" mb={2}>Last successful load</Heading>
        <Table size="sm" variant="simple" maxW="md">
          <Tbody>
            {(["alerts", "zones", "machines", "status"] as const).map((k) => (
              <Tr key={k}><Td>{k}</Td><Td>{since(data.sync[k], feed.now)}</Td><Td color="red.500">{data.errors[k]?.message}</Td></Tr>
            ))}
            <Tr><Td>live</Td><Td>{since(data.sync.live, feed.now)}</Td><Td /></Tr>
          </Tbody>
        </Table>
      </Box>

      <Box>
        <Heading size="sm" mb={2}>Totals (counted from lists)</Heading>
        <Json value={totals} />
      </Box>

      <Box>
        <Heading size="sm" mb={2}>Dataset issues ({data.datasetIssues.length})</Heading>
        <IssueList issues={data.datasetIssues as DataIssue[]} />
      </Box>
    </VStack>
  );
}

// ---------------------------------------------------------------- alerts

function AlertsTab() {
  const data = useFloorData();
  const alertsQ = useAlerts();
  const live = useSyncExternalStore(liveStore.subscribe, liveStore.getSnapshot);
  const ack = useAcknowledgeAlert();
  const toast = useToast();
  const [open, setOpen] = useState<string | null>(null);

  const rawFor = (a: CleanAlert): unknown => {
    if (a.source === "api") return (alertsQ.data as unknown[] | undefined)?.find((r) => (r as { id?: unknown })?.id === a.id);
    return live.alerts.find((r) => (r.raw as { id?: unknown })?.id === a.id)?.raw;
  };

  const acknowledge = (a: CleanAlert) =>
    ack.mutate(a.id, {
      onError: (e) => toast({ title: "Acknowledge failed, rolled back", description: String(e), status: "error" }),
    });

  const withIssues = data.alerts.filter((a) => a.issues.length).length;

  return (
    <VStack align="stretch" spacing={2}>
      <Text fontSize="sm">
        {data.alerts.length} alerts ({data.alerts.filter((a) => a.source === "live").length} live) · {withIssues} with issues ·
        order is unsorted (REST order, then live newest first). Click a row for issues + raw payload.
      </Text>
      <Box overflowX="auto">
        <Table size="sm">
          <Thead>
            <Tr><Th>id</Th><Th>src</Th><Th>severity</Th><Th>machine</Th><Th>zone</Th><Th>timestamp</Th><Th>ack</Th><Th>issues</Th><Th /></Tr>
          </Thead>
          <Tbody>
            {data.alerts.map((a) => (
              <Fragment key={a.id}>
                <Tr onClick={() => setOpen(open === a.id ? null : a.id)} cursor="pointer" _hover={{ bg: "gray.100" }}>
                  <Td><Code fontSize="xs">{a.id}</Code></Td>
                  <Td>{a.source}</Td>
                  <Td>{a.severity}</Td>
                  <Td>{a.machineName}</Td>
                  <Td>{a.zoneName}</Td>
                  <Td>{a.timestamp?.toISOString() ?? <Text as="span" color="orange.500">Time unknown</Text>}</Td>
                  <Td>{a.acknowledged ? (data.pendingAckIds.has(a.id) ? "pending…" : "yes") : "no"}</Td>
                  <Td>{a.issues.length ? <Badge colorScheme="orange">{a.issues.length}</Badge> : null}</Td>
                  <Td>
                    {!a.acknowledged && (
                      <Button size="xs" onClick={(e) => { e.stopPropagation(); acknowledge(a); }}>ack</Button>
                    )}
                  </Td>
                </Tr>
                {open === a.id && (
                  <Tr>
                    <Td colSpan={9} bg="gray.50">
                      <SimpleGrid columns={{ base: 1, md: 3 }} spacing={4}>
                        <Box><Heading size="xs" mb={1}>Issues</Heading><IssueList issues={a.issues} /></Box>
                        <Box><Heading size="xs" mb={1}>Raw payload</Heading><Json value={rawFor(a)} /></Box>
                        <Box><Heading size="xs" mb={1}>Clean</Heading><Json value={a} /></Box>
                      </SimpleGrid>
                    </Td>
                  </Tr>
                )}
              </Fragment>
            ))}
          </Tbody>
        </Table>
      </Box>
    </VStack>
  );
}

// ---------------------------------------------------------------- zones + machines

function ZonesTab() {
  const data = useFloorData();
  return (
    <Box overflowX="auto">
      <Table size="sm">
        <Thead>
          <Tr><Th>zone</Th><Th>health (API)</Th><Th>derived</Th><Th>reasons</Th><Th>machines (list / reported)</Th><Th>open alerts c/w/i/o</Th><Th>issues</Th></Tr>
        </Thead>
        <Tbody>
          {data.zones.map((z) => (
            <Tr key={z.id} verticalAlign="top">
              <Td>{z.name}<br /><Code fontSize="xs">{z.id}</Code></Td>
              <Td>{z.health}</Td>
              <Td>{z.derivedHealth} {z.healthMismatch && <Badge colorScheme="orange">mismatch</Badge>}</Td>
              <Td fontSize="xs">{z.derivedHealthReasons.join("; ") || "—"}</Td>
              <Td>{z.machineCount} / {z.reportedMachineCount}</Td>
              <Td>{z.openAlerts.critical}/{z.openAlerts.warning}/{z.openAlerts.info}/{z.openAlerts.other}</Td>
              <Td><IssueList issues={z.issues} /></Td>
            </Tr>
          ))}
        </Tbody>
      </Table>
    </Box>
  );
}

function MachinesTab() {
  const data = useFloorData();
  const { now } = useFeedStatus();
  const fmt = (n: number | null) => (n === null ? "—" : n.toFixed(1));
  return (
    <Box overflowX="auto">
      <Table size="sm">
        <Thead>
          <Tr><Th>machine</Th><Th>zone</Th><Th>status</Th><Th>temp (rest → live)</Th><Th>vib</Th><Th>thru</Th><Th>power</Th><Th>live reading</Th></Tr>
        </Thead>
        <Tbody>
          {data.machines.map((m) => {
            const cell = (k: keyof typeof m.restTelemetry) =>
              m.live ? `${fmt(m.restTelemetry[k])} → ${fmt(m.live.telemetry[k])}` : fmt(m.restTelemetry[k]);
            return (
              <Tr key={m.id}>
                <Td>{m.name}<br /><Code fontSize="xs">{m.id}</Code></Td>
                <Td>{m.zoneId}</Td>
                <Td>{m.status}</Td>
                <Td>{cell("temperature")}</Td>
                <Td>{cell("vibration")}</Td>
                <Td>{cell("throughput")}</Td>
                <Td>{cell("powerDraw")}</Td>
                <Td>{m.live ? since(m.live.receivedAt, now) : "none yet"}</Td>
              </Tr>
            );
          })}
        </Tbody>
      </Table>
    </Box>
  );
}

// ---------------------------------------------------------------- raw

function LiveLogTab() {
  const live = useSyncExternalStore(liveStore.subscribe, liveStore.getSnapshot);
  return (
    <VStack align="stretch" spacing={2}>
      <Text fontSize="sm">
        Last {live.log.length} socket messages (newest first) · {live.alerts.length} live alerts held · dropped: {live.droppedMessages}
      </Text>
      <Json value={live.log.map((l) => ({ receivedAt: new Date(l.receivedAt).toISOString(), ...l.message }))} />
    </VStack>
  );
}

function RawRestTab() {
  const zonesQ = useZones();
  const statusQ = useFactoryStatus();
  const alertsQ = useAlerts();
  const machinesQ = useMachines(zonesQ.data?.map((z) => z.id));
  return (
    <SimpleGrid columns={{ base: 1, lg: 2 }} spacing={4}>
      <Box><Heading size="xs" mb={1}>GET /api/factory/status</Heading><Json value={statusQ.data} /></Box>
      <Box><Heading size="xs" mb={1}>GET /api/zones</Heading><Json value={zonesQ.data} /></Box>
      <Box><Heading size="xs" mb={1}>GET /api/alerts</Heading><Json value={alertsQ.data} /></Box>
      <Box><Heading size="xs" mb={1}>GET /api/zones/:id/machines (all zones)</Heading><Json value={machinesQ.data} /></Box>
    </SimpleGrid>
  );
}

// ---------------------------------------------------------------- page

export function Dev() {
  return (
    <Container maxW="container.xl" py={6}>
      <VStack align="stretch" spacing={4}>
        <HStack justify="space-between">
          <Heading size="md">Data inspector <Badge>dev only</Badge></Heading>
        </HStack>
        <Controls />
        <Tabs size="sm" variant="enclosed" isLazy>
          <TabList>
            <Tab>Overview</Tab>
            <Tab>Alerts</Tab>
            <Tab>Zones</Tab>
            <Tab>Machines</Tab>
            <Tab>Live log</Tab>
            <Tab>Raw REST</Tab>
          </TabList>
          <TabPanels>
            <TabPanel px={0}><Overview /></TabPanel>
            <TabPanel px={0}><AlertsTab /></TabPanel>
            <TabPanel px={0}><ZonesTab /></TabPanel>
            <TabPanel px={0}><MachinesTab /></TabPanel>
            <TabPanel px={0}><LiveLogTab /></TabPanel>
            <TabPanel px={0}><RawRestTab /></TabPanel>
          </TabPanels>
        </Tabs>
      </VStack>
    </Container>
  );
}
