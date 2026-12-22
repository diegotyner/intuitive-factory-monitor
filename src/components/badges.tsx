/**
 * Status vocabulary shared by every page: icon + text + color, never color alone.
 */
import {
  Badge,
  Box,
  Button,
  HStack,
  Icon,
  List,
  ListItem,
  Popover,
  PopoverArrow,
  PopoverBody,
  PopoverCloseButton,
  PopoverContent,
  PopoverHeader,
  PopoverTrigger,
  Text,
  type BadgeProps,
} from "@chakra-ui/react";
import type { ComponentType } from "react";
import type { AlertIssue, DataIssue, Health, MachineStatus, Severity } from "../data/types";
import {
  CheckCircleIcon,
  InfoCircleIcon,
  OctagonIcon,
  PauseCircleIcon,
  QuestionDiamondIcon,
  WarningTriangleIcon,
  WrenchIcon,
} from "./icons";

interface StatusStyle {
  label: string;
  color: string; // chakra color scheme
  icon: ComponentType;
}

export const HEALTH_STYLE: Record<Health, StatusStyle> = {
  faulted: { label: "Faulted", color: "red", icon: OctagonIcon },
  degraded: { label: "Degraded", color: "orange", icon: WarningTriangleIcon },
  healthy: { label: "Healthy", color: "green", icon: CheckCircleIcon },
  // API sent a value we don't recognize: shown, never hidden (gray, distinct from purple "Unclassified").
  unknown: { label: "Unknown", color: "gray", icon: QuestionDiamondIcon },
};

/** Display order, worst first. Every list of statuses in the UI uses these. */
export const HEALTH_ORDER: Health[] = ["faulted", "unknown", "degraded", "healthy"];
export const MACHINE_STATUS_ORDER: MachineStatus[] = ["error", "unknown", "maintenance", "idle", "running"];

export const SEVERITY_STYLE: Record<Severity, StatusStyle> = {
  other: { label: "Unclassified", color: "purple", icon: QuestionDiamondIcon },
  critical: { label: "Critical", color: "red", icon: OctagonIcon },
  warning: { label: "Warning", color: "orange", icon: WarningTriangleIcon },
  info: { label: "Info", color: "blue", icon: InfoCircleIcon },
};

export const MACHINE_STATUS_STYLE: Record<MachineStatus, StatusStyle> = {
  unknown: { label: "Unknown", color: "gray", icon: QuestionDiamondIcon },
  error: { label: "Error", color: "red", icon: OctagonIcon },
  maintenance: { label: "Maintenance", color: "orange", icon: WrenchIcon },
  idle: { label: "Idle", color: "gray", icon: PauseCircleIcon },
  running: { label: "Running", color: "green", icon: CheckCircleIcon },
};

type BadgeSize = "sm" | "md" | "lg";
const BADGE_FONT: Record<BadgeSize, string> = { sm: "xs", md: "sm", lg: "md" };

function StatusBadge({ style, size = "md", ...rest }: { style: StatusStyle; size?: BadgeSize } & Omit<BadgeProps, "size">) {
  const fontSize = BADGE_FONT[size];
  return (
    <Badge
      colorScheme={style.color}
      variant="subtle"
      display="inline-flex"
      alignItems="center"
      gap={1}
      px={2}
      py={0.5}
      borderRadius="md"
      fontSize={fontSize}
      textTransform="none"
      {...rest}
    >
      <Icon as={style.icon} boxSize="1em" />
      {style.label}
    </Badge>
  );
}

export function HealthBadge({ health, size }: { health: Health; size?: "sm" | "md" | "lg" }) {
  return <StatusBadge style={HEALTH_STYLE[health]} size={size} />;
}

export function SeverityBadge({ severity, size }: { severity: Severity; size?: "sm" | "md" | "lg" }) {
  return <StatusBadge style={SEVERITY_STYLE[severity]} size={size} />;
}

export function MachineStatusBadge({ status, size }: { status: MachineStatus; size?: "sm" | "md" | "lg" }) {
  return <StatusBadge style={MACHINE_STATUS_STYLE[status]} size={size} />;
}

/**
 * Small "data corrected" badge; click to see what was received vs what we show.
 * Renders nothing when there are no issues.
 */
export function DataIssueBadge({
  issues,
  label = "Data check",
}: {
  issues: (AlertIssue | DataIssue)[];
  label?: string;
}) {
  if (!issues.length) return null;
  return (
    <Popover placement="bottom-end" isLazy>
      <PopoverTrigger>
        <Button
          size="xs"
          variant="outline"
          colorScheme="purple"
          leftIcon={<Icon as={QuestionDiamondIcon} />}
          onClick={(e) => e.stopPropagation()}
          aria-label={`${issues.length} data ${issues.length === 1 ? "issue" : "issues"}: show details`}
        >
          {label}
          {issues.length > 1 ? ` (${issues.length})` : ""}
        </Button>
      </PopoverTrigger>
      <PopoverContent w="sm" onClick={(e) => e.stopPropagation()}>
        <PopoverArrow />
        <PopoverCloseButton />
        <PopoverHeader fontWeight="semibold" fontSize="sm">
          Data looked wrong. We corrected what we could
        </PopoverHeader>
        <PopoverBody>
          <List spacing={2} fontSize="sm">
            {issues.map((i, n) => (
              <ListItem key={n}>
                <Text>{i.note}</Text>
                <Text color="gray.500" fontSize="xs">
                  Received: <code>{JSON.stringify(i.received) ?? "nothing"}</code>
                </Text>
              </ListItem>
            ))}
          </List>
        </PopoverBody>
      </PopoverContent>
    </Popover>
  );
}

/** Compact "2 critical · 1 warning" counts with icons. Shows "None" when empty. */
export function AlertCountChips({
  counts,
  size = "sm",
}: {
  counts: Record<Severity, number>;
  size?: "sm" | "md";
}) {
  const order: Severity[] = ["other", "critical", "warning", "info"];
  const shown = order.filter((s) => counts[s] > 0);
  if (!shown.length) return <Text fontSize={size} color="gray.500">No open alerts</Text>;
  return (
    <HStack spacing={2} wrap="wrap">
      {shown.map((s) => (
        <Box key={s} as="span" display="inline-flex" alignItems="center" gap={1} fontSize={size} color={`${SEVERITY_STYLE[s].color}.700`}>
          <Icon as={SEVERITY_STYLE[s].icon} />
          <Text as="span" fontWeight="semibold">{counts[s]}</Text>
          <Text as="span">{SEVERITY_STYLE[s].label.toLowerCase()}</Text>
        </Box>
      ))}
    </HStack>
  );
}
