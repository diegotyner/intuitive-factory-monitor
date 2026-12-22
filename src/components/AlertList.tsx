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

interface RowOptions {
  showZone: boolean;
  showMachine: boolean;
  /** single-line rows for dense views (Overview) */
  compact: boolean;
}

function AlertRow({
  alert,
  pending,
  onAck,
  now,
  showZone,
  showMachine,
  compact,
}: {
  alert: CleanAlert;
  pending: boolean;
  onAck: (a: CleanAlert) => void;
  now: number;
} & RowOptions) {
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
      py={compact ? 1 : 2}
      gap={3}
      align={{ base: "start", md: "center" }}
      direction={{ base: "column", md: "row" }}
      opacity={open ? 1 : 0.7}
    >
      <Box minW={compact ? "110px" : "120px"}>
        <SeverityBadge severity={alert.severity} size="sm" />
      </Box>

      <Flex
        direction={compact ? { base: "column", lg: "row" } : "column"}
        align={compact ? { base: "start", lg: "baseline" } : "start"}
        gap={compact ? { base: 0, lg: 2 } : 0}
        flex="1"
        minW={0}
      >
        <HStack spacing={2} minW={0}>
          <Text fontWeight={open ? "semibold" : "normal"} noOfLines={compact ? 1 : 2} fontSize={compact ? "sm" : "md"}>
            {alert.message}
          </Text>
          {isNew && <Badge colorScheme="blue" variant="solid" fontSize="2xs">New</Badge>}
        </HStack>
        {(showMachine || showZone) && (
          <Text fontSize="sm" color="gray.600" whiteSpace="nowrap">
            {showMachine && alert.machineName}
            {showMachine && showZone && " · "}
            {showZone && (
              <Link as={RouterLink} to={`/zones/${alert.zoneId}`} color="blue.700">
                {alert.zoneName}
              </Link>
            )}
          </Text>
        )}
      </Flex>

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
        <Box minW={compact ? "110px" : "130px"} textAlign="right">
          {open ? (
            <Button size={compact ? "xs" : "sm"} colorScheme={style.color} variant="outline" onClick={() => onAck(alert)}>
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
  pendingAckIds,
  showZone = true,
  showMachine = true,
  compact = false,
}: {
  alerts: CleanAlert[];
  pendingAckIds: ReadonlySet<string>;
} & Partial<RowOptions>) {
  const onAck = useAcknowledgeWithFeedback();
  const now = useNow(15_000); // only drives the "New" tag; no need to tick every second
  return (
    <VStack align="stretch" spacing={compact ? 1.5 : 2}>
      {alerts.map((a) => (
        <AlertRow
          key={a.id}
          alert={a}
          pending={pendingAckIds.has(a.id)}
          onAck={onAck}
          now={now}
          showZone={showZone}
          showMachine={showMachine}
          compact={compact}
        />
      ))}
    </VStack>
  );
}
