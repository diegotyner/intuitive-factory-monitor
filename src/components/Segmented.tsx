/** Small labelled segmented control (radio group of buttons). */
import { Button, ButtonGroup, HStack, Text } from "@chakra-ui/react";

export function Segmented<T extends string>({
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
