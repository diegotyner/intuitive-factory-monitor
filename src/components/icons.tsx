/**
 * Shape-coded status icons so health/severity never rely on color alone:
 * check = healthy, triangle = degraded/warning, octagon = faulted/critical,
 * circle-i = info, diamond-? = unrecognized.
 */
import { createIcon } from "@chakra-ui/react";

export const CheckCircleIcon = createIcon({
  displayName: "CheckCircleIcon",
  viewBox: "0 0 24 24",
  path: (
    <path
      fill="currentColor"
      d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm-1.2 14.2-4-4 1.4-1.4 2.6 2.6 5.6-5.6 1.4 1.4-7 7Z"
    />
  ),
});

export const WarningTriangleIcon = createIcon({
  displayName: "WarningTriangleIcon",
  viewBox: "0 0 24 24",
  path: <path fill="currentColor" d="M12 2 1 21h22L12 2Zm1 15h-2v-2h2v2Zm0-4h-2V9h2v4Z" />,
});

export const OctagonIcon = createIcon({
  displayName: "OctagonIcon",
  viewBox: "0 0 24 24",
  path: (
    <path
      fill="currentColor"
      d="M7.9 2h8.2L22 7.9v8.2L16.1 22H7.9L2 16.1V7.9L7.9 2Zm3.1 5v6h2V7h-2Zm0 8v2h2v-2h-2Z"
    />
  ),
});

export const InfoCircleIcon = createIcon({
  displayName: "InfoCircleIcon",
  viewBox: "0 0 24 24",
  path: (
    <path fill="currentColor" d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm1 15h-2v-6h2v6Zm0-8h-2V7h2v2Z" />
  ),
});

export const QuestionDiamondIcon = createIcon({
  displayName: "QuestionDiamondIcon",
  viewBox: "0 0 24 24",
  path: (
    <path
      fill="currentColor"
      d="M12 1 1 12l11 11 11-11L12 1Zm1 16h-2v-2h2v2Zm1.1-5.6-.7.7c-.6.6-.9 1-.9 1.9h-1.8v-.4c0-.8.3-1.5.9-2.1l1-1a1.5 1.5 0 1 0-2.5-1.1H8.3a3.5 3.5 0 1 1 5.8 2Z"
    />
  ),
});

export const WrenchIcon = createIcon({
  displayName: "WrenchIcon",
  viewBox: "0 0 24 24",
  path: (
    <path
      fill="currentColor"
      d="M22.7 19 13.6 9.9c.9-2.3.4-5-1.5-6.9-2-2-5-2.4-7.4-1.3L9 6 6 9 1.6 4.7C.4 7.1.9 10.1 2.9 12.1c1.9 1.9 4.6 2.4 6.9 1.5l9.1 9.1c.4.4 1 .4 1.4 0l2.3-2.3c.5-.4.5-1.1.1-1.4Z"
    />
  ),
});

export const PauseCircleIcon = createIcon({
  displayName: "PauseCircleIcon",
  viewBox: "0 0 24 24",
  path: (
    <path fill="currentColor" d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm-1 14H9V8h2v8Zm4 0h-2V8h2v8Z" />
  ),
});
