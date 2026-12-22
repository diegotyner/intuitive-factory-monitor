/**
 * Zone detail, the operator's page for one zone, DRAFT.
 * Health + why → machines (status + live telemetry + freshness) → this zone's alerts.
 */
import {
  Box,
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  Button,
  Collapse,
  Container,
  Flex,
  Heading,
  HStack,
  Icon,
  SimpleGrid,
  Stack,
  Text,
} from "@chakra-ui/react";
import { useState } from "react";
import { Link as RouterLink, useParams } from "react-router-dom";
import { AlertList } from "../components/AlertList";
import { DataIssueBadge, HealthBadge } from "../components/badges";
import { InfoCircleIcon, WarningTriangleIcon } from "../components/icons";
import { MachineCard } from "../components/MachineCard";
import { EmptyBlock, ErrorBlock, LoadingBlock } from "../components/states";
import { countOpen } from "../data/deriveZones";
import { useNow } from "../data/useFeedStatus";
import type { MachineView } from "../data/types";
import { useFloorData } from "../data/useFloorData";
import { sortAlerts } from "../lib/alertSort";
import { plural } from "../lib/format";

const STATUS_ORDER: Record<MachineView["status"], number> = { error: 0, unknown: 1, maintenance: 2, idle: 3, running: 4 };

export function ZoneDetail() {
  const { zoneId } = useParams();
  const data = useFloorData();
  const now = useNow(1000);
  const [showAcked, setShowAcked] = useState(false);

  const crumbs = (name?: string) => (
    <Breadcrumb fontSize="sm" color="gray.600" mb={2}>
      <BreadcrumbItem>
        <BreadcrumbLink as={RouterLink} to="/">Overview</BreadcrumbLink>
      </BreadcrumbItem>
      <BreadcrumbItem isCurrentPage>
        <Text>{name ?? zoneId}</Text>
      </BreadcrumbItem>
    </Breadcrumb>
  );

  if (data.isLoading) {
    return (
      <Container maxW="container.xl" py={6}>
        {crumbs()}
        <LoadingBlock lines={4} height="90px" />
      </Container>
    );
  }

  const zone = data.zones.find((z) => z.id === zoneId);
  if (!zone) {
    return (
      <Container maxW="container.xl" py={6}>
        {crumbs()}
        {data.errors.zones ? (
          <ErrorBlock title="Couldn't load zones" detail={data.errors.zones.message} />
        ) : (
          <EmptyBlock
            title="Zone not found"
            detail={`There is no zone "${zoneId}". It may have been renamed or removed.`}
            icon={InfoCircleIcon}
            color="gray"
            action={<Button as={RouterLink} to="/" size="sm">Back to overview</Button>}
          />
        )}
      </Container>
    );
  }

  const machines = [...zone.machines].sort(
    (a, b) => STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || a.name.localeCompare(b.name)
  );
  const zoneAlerts = sortAlerts(data.alerts.filter((a) => a.zoneId === zone.id));
  const open = zoneAlerts.filter((a) => !a.acknowledged);
  const acked = zoneAlerts.filter((a) => a.acknowledged);
  const zoneIssues = zone.issues.filter((i) => i.field !== "health");

  return (
    <Container maxW="container.xl" py={6}>
      {crumbs(zone.name)}
      <Stack spacing={6}>
        <Box>
          <Flex justify="space-between" align="center" wrap="wrap" gap={3}>
            <HStack spacing={3}>
              <Heading size="lg">{zone.name}</Heading>
              <HealthBadge health={zone.health} size="lg" />
            </HStack>
            <HStack>
              <DataIssueBadge issues={zoneIssues} />
              <Button as={RouterLink} to={`/alerts?zone=${zone.id}`} size="sm" variant="outline">
                Open in Alerts
              </Button>
            </HStack>
          </Flex>
          <Text color="gray.600" mt={1}>
            {plural(zone.machineCount, "machine")} · {plural(zone.openAlerts.total, "open alert")}
          </Text>

          {zone.healthMismatch ? (
            <HStack mt={3} p={3} bg="orange.50" borderWidth="1px" borderColor="orange.200" borderRadius="md" align="start">
              <Icon as={WarningTriangleIcon} color="orange.600" mt={0.5} />
              <Text fontSize="sm" color="orange.900">
                Server reports <b>{zone.health}</b>, but floor data suggests <b>{zone.derivedHealth}</b>:{" "}
                {zone.derivedHealthReasons.join("; ")}.
              </Text>
            </HStack>
          ) : (
            zone.derivedHealthReasons.length > 0 && (
              <Text mt={2} fontSize="sm" color="gray.700">Why: {zone.derivedHealthReasons.join("; ")}.</Text>
            )
          )}
        </Box>

        <Box>
          <Heading size="md" mb={3}>Machines</Heading>
          {machines.length ? (
            <SimpleGrid columns={{ base: 1, md: 2, xl: 3 }} spacing={3}>
              {machines.map((m) => (
                <MachineCard
                  key={m.id}
                  machine={m}
                  now={now}
                  openAlerts={countOpen(zoneAlerts.filter((a) => a.machineId === m.id))}
                />
              ))}
            </SimpleGrid>
          ) : (
            <EmptyBlock title="No machines in this zone" color="gray" icon={InfoCircleIcon} />
          )}
        </Box>

        <Box>
          <Heading size="md" mb={3}>Alerts in {zone.name} ({open.length} open)</Heading>
          {open.length ? (
            <AlertList alerts={open} showZone={false} pendingAckIds={data.pendingAckIds} />
          ) : (
            <EmptyBlock title="No open alerts in this zone" detail="New alerts appear here automatically." />
          )}
          {acked.length > 0 && (
            <Box mt={3}>
              <Button variant="ghost" size="sm" px={0} onClick={() => setShowAcked((v) => !v)} aria-expanded={showAcked}>
                {showAcked ? "▾" : "▸"} Acknowledged ({acked.length})
              </Button>
              <Collapse in={showAcked} animateOpacity>
                <Box mt={2}>
                  <AlertList alerts={acked} showZone={false} pendingAckIds={data.pendingAckIds} />
                </Box>
              </Collapse>
            </Box>
          )}
        </Box>
      </Stack>
    </Container>
  );
}
