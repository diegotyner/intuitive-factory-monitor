/**
 * Loading / error / empty states that tell the operator what happened and what to do.
 */
import { Box, Button, Heading, Icon, Skeleton, Stack, Text, VStack } from "@chakra-ui/react";
import type { ComponentType, ReactNode } from "react";
import { CheckCircleIcon, OctagonIcon } from "./icons";

export function LoadingBlock({ lines = 3, height = "60px" }: { lines?: number; height?: string }) {
  return (
    <Stack spacing={3} aria-busy="true" aria-label="Loading">
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton key={i} height={height} borderRadius="md" />
      ))}
    </Stack>
  );
}

export function ErrorBlock({
  title,
  detail,
  onRetry,
}: {
  title: string;
  detail?: string;
  onRetry?: () => void;
}) {
  return (
    <Box border="1px solid" borderColor="red.200" bg="red.50" borderRadius="md" p={4} role="alert">
      <VStack align="start" spacing={2}>
        <Heading size="sm" color="red.800" display="flex" alignItems="center" gap={2}>
          <Icon as={OctagonIcon} /> {title}
        </Heading>
        {detail && <Text fontSize="sm" color="red.900">{detail}</Text>}
        <Text fontSize="sm" color="red.900">
          We'll keep retrying automatically. If this persists, check the floor network or contact the control room.
        </Text>
        {onRetry && (
          <Button size="sm" colorScheme="red" variant="outline" onClick={onRetry}>
            Retry now
          </Button>
        )}
      </VStack>
    </Box>
  );
}

export function EmptyBlock({
  title,
  detail,
  icon = CheckCircleIcon,
  color = "green",
  action,
}: {
  title: string;
  detail?: ReactNode;
  icon?: ComponentType;
  color?: string;
  action?: ReactNode;
}) {
  return (
    <VStack spacing={2} py={10} textAlign="center" border="1px dashed" borderColor="gray.300" borderRadius="md" bg="white">
      <Icon as={icon} boxSize={10} color={`${color}.500`} />
      <Heading size="md">{title}</Heading>
      {detail && <Text color="gray.600" maxW="md">{detail}</Text>}
      {action}
    </VStack>
  );
}
