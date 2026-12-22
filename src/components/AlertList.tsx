/**
 * Alert rows shared by Dashboard, Alerts and Zone Detail.
 * Open alerts: severity-colored left edge, bold message, Acknowledge button.
 * Acknowledged: muted, "Acknowledged" label, still visible.
 */
import { Badge, Box, Button, Flex, HStack, Icon, Link, Text, useToast, VStack } from "@chakra-ui/react";
import { Link as RouterLink } from "react-router-dom";
import type { CleanAlert } from "../data/types";
import { useNow } from "../data/useFeedStatus";
import { useAcknowledgeAlert } from "../hooks/useAcknowledgeAlert";
import { formatAlertTime, formatFullTime } from "../lib/format";
import { DataIssueBadge, SEVERITY_STYLE, SeverityBadge } from "./badges";
import { CheckCircleIcon } from "./icons";

/** Live alerts younger than this get a quiet "New" tag instead of animation. */
const NEW_MS = 60_000;

export function useAcknowledgeWithFeedback() {
  const ack = useAcknowledgeAlert();
  const toast = useToast();
  return (alert: CleanAlert) =>
    ack.mutate(alert.id, {
      onError: (err) =>
        toast({
          status: "error",
          title: "Couldn't acknowledge alert",
          description: `${alert.machineName}: "${alert.message}" is still open. ${
            alert.source === "live"
              ? "The server doesn't have this live alert yet."
              : "Please try again."
          } ${err instanceof Error ? err.message.replace(/^Couldn't acknowledge alert\s*/, "") : ""}`.trim(),
          duration: 8000,
          isClosable: true,
        }),
    });
}

function AlertRow({
  alert,
  showZone,
  pending,
  onAck,
  now,
}: {
  alert: CleanAlert;
  showZone: boolean;
  pending: boolean;
  onAck: (a: CleanAlert) => void;
  now: number;
}) {
  const style = SEVERITY_STYLE[alert.severity];
  const isNew = alert.source === "live" && alert.timestamp && now - alert.timestamp.getTime() < NEW_MS;
  const open = !alert.acknowledged;

  return (
    <Flex
      bg="white"
      borderWidth="1px"
      borderLeftWidth="4px"
      borderLeftColor={open ? `${style.color}.500` : "gray.200"}
      borderRadius="md"
      px={3}
      py={2}
      gap={3}
      align={{ base: "start", md: "center" }}
      direction={{ base: "column", md: "row" }}
      opacity={open ? 1 : 0.7}
    >
      <Box minW="120px">
        <SeverityBadge severity={alert.severity} size="sm" />
      </Box>

      <VStack align="start" spacing={0} flex="1" minW={0}>
        <HStack spacing={2}>
          <Text fontWeight={open ? "semibold" : "normal"} noOfLines={2}>
            {alert.message}
          </Text>
          {isNew && <Badge colorScheme="blue" variant="solid" fontSize="2xs">New</Badge>}
        </HStack>
        <Text fontSize="sm" color="gray.600">
          {alert.machineName}
          {showZone && (
            <>
              {" · "}
              <Link as={RouterLink} to={`/zones/${alert.zoneId}`} color="blue.700">
                {alert.zoneName}
              </Link>
            </>
          )}
        </Text>
      </VStack>

      <HStack spacing={3} flexShrink={0}>
        <DataIssueBadge issues={alert.issues} />
        <Text
          fontSize="sm"
          color={alert.timestamp ? "gray.600" : "purple.700"}
          title={formatFullTime(alert.timestamp)}
          minW="90px"
          textAlign="right"
        >
          {formatAlertTime(alert.timestamp, new Date(now))}
        </Text>
        <Box minW="130px" textAlign="right">
          {open ? (
            <Button size="sm" colorScheme={style.color} variant="outline" onClick={() => onAck(alert)}>
              Acknowledge
            </Button>
          ) : (
            <HStack spacing={1} justify="flex-end" color="gray.600" fontSize="sm">
              <Icon as={CheckCircleIcon} />
              <Text>{pending ? "Acknowledging…" : "Acknowledged"}</Text>
            </HStack>
          )}
        </Box>
      </HStack>
    </Flex>
  );
}

export function AlertList({
  alerts,
  showZone = true,
  pendingAckIds,
}: {
  alerts: CleanAlert[];
  showZone?: boolean;
  pendingAckIds: ReadonlySet<string>;
}) {
  const onAck = useAcknowledgeWithFeedback();
  const now = useNow(15_000); // only drives the "New" tag; no need to tick every second
  return (
    <VStack align="stretch" spacing={2}>
      {alerts.map((a) => (
        <AlertRow key={a.id} alert={a} showZone={showZone} pending={pendingAckIds.has(a.id)} onAck={onAck} now={now} />
      ))}
    </VStack>
  );
}
