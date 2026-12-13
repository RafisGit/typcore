"use client";

import { memo } from "react";
import {
  FINGER_METADATA,
  type FingerId,
  type FingerInstruction,
} from "@/lib/tutorial-curriculum";

export interface HandPlacementVisualProps {
  hand: "left" | "right";
  targetInstruction: FingerInstruction | null;
  pressedFinger: FingerId | null;
  pressedHadError: boolean;
  isFinished?: boolean;
}

interface FingerGeometry {
  id: FingerId;
  homeKey: string;
  x: number;
  y: number;
  width: number;
  height: number;
  rx: number;
  rotateDeg?: number;
  rotateOrigin?: string;
  isThumb?: boolean;
  isIndex?: boolean;
}

const LEFT_HAND_GEOMETRY: readonly FingerGeometry[] = [
  { id: "left-pinky", homeKey: "A", x: 16, y: 56, width: 22, height: 58, rx: 11 },
  { id: "left-ring", homeKey: "S", x: 44, y: 34, width: 24, height: 76, rx: 12 },
  { id: "left-middle", homeKey: "D", x: 74, y: 24, width: 24, height: 84, rx: 12 },
  {
    id: "left-index",
    homeKey: "F",
    x: 104,
    y: 36,
    width: 24,
    height: 74,
    rx: 12,
    isIndex: true,
  },
  {
    id: "thumbs",
    homeKey: "SPC",
    x: 132,
    y: 112,
    width: 24,
    height: 50,
    rx: 12,
    rotateDeg: 34,
    rotateOrigin: "144 137",
    isThumb: true,
  },
];

const RIGHT_HAND_GEOMETRY: readonly FingerGeometry[] = [
  {
    id: "thumbs",
    homeKey: "SPC",
    x: 28,
    y: 112,
    width: 24,
    height: 50,
    rx: 12,
    rotateDeg: -34,
    rotateOrigin: "40 137",
    isThumb: true,
  },
  {
    id: "right-index",
    homeKey: "J",
    x: 56,
    y: 36,
    width: 24,
    height: 74,
    rx: 12,
    isIndex: true,
  },
  { id: "right-middle", homeKey: "K", x: 86, y: 24, width: 24, height: 84, rx: 12 },
  { id: "right-ring", homeKey: "L", x: 116, y: 34, width: 24, height: 76, rx: 12 },
  { id: "right-pinky", homeKey: ";", x: 146, y: 56, width: 22, height: 58, rx: 11 },
];

function getFingerMotionTransform(params: {
  hand: "left" | "right";
  fingerId: FingerId;
  isTarget: boolean;
  isPressed: boolean;
  targetInstruction: FingerInstruction | null;
}): string | undefined {
  const { hand, fingerId, isTarget, isPressed, targetInstruction } = params;

  if (isPressed) return "translate(0px, 3px)";
  if (!isTarget || !targetInstruction) return undefined;

  let dx = 0;
  let dy = 0;
  if (targetInstruction.row === "top") dy = -5;
  else if (targetInstruction.row === "bottom") dy = 4;
  else if (targetInstruction.row === "backspace") {
    dx = 3;
    dy = -5;
  } else if (targetInstruction.row === "space") {
    dy = 2;
  }

  if (targetInstruction.isReach) {
    if (fingerId === "left-index" && hand === "left") dx = 4;
    else if (fingerId === "right-index" && hand === "right") dx = -4;
  }

  return dx === 0 && dy === 0 ? undefined : `translate(${dx}px, ${dy}px)`;
}

export const HandPlacementVisual = memo(function HandPlacementVisual({
  hand,
  targetInstruction,
  pressedFinger,
  pressedHadError,
  isFinished = false,
}: HandPlacementVisualProps) {
  const fingers = hand === "left" ? LEFT_HAND_GEOMETRY : RIGHT_HAND_GEOMETRY;
  const activeHandOwnsTarget =
    !isFinished &&
    targetInstruction !== null &&
    (targetInstruction.hand === hand || targetInstruction.hand === "both");
  const activeTargetFinger = activeHandOwnsTarget
    ? targetInstruction?.finger ?? null
    : null;

  const activePressedFinger =
    pressedFinger &&
    (FINGER_METADATA[pressedFinger].hand === hand ||
      FINGER_METADATA[pressedFinger].hand === "both")
      ? pressedFinger
      : null;

  const palmPath =
    hand === "left"
      ? "M 18 106 Q 70 96 126 106 L 134 146 Q 126 174 82 174 L 54 174 Q 20 172 18 136 Z"
      : "M 58 106 Q 114 96 166 106 L 166 136 Q 164 172 130 174 L 102 174 Q 58 174 50 146 Z";

  return (
    <div
      data-testid={`hand-visual-${hand}`}
      data-active-finger={activeTargetFinger ?? "none"}
      className="flex w-full max-w-[144px] flex-col items-center gap-1 select-none"
    >
      <svg
        role="img"
        aria-label={`${hand === "left" ? "Left" : "Right"} hand finger guide${
          activeHandOwnsTarget && targetInstruction
            ? ` — ${targetInstruction.instruction}`
            : ""
        }`}
        viewBox="0 0 184 186"
        className="h-auto w-full overflow-visible"
      >
        <path
          d={palmPath}
          fill="var(--bg-main)"
          stroke="var(--color-border)"
          strokeWidth="1.5"
        />

        <text
          x={hand === "left" ? 72 : 112}
          y={150}
          textAnchor="middle"
          fill="var(--color-text-untyped)"
          fontSize="8.5"
          fontFamily="var(--font-jetbrains-mono), monospace"
          opacity={activeHandOwnsTarget ? 0.85 : 0.45}
        >
          {hand === "left" ? "F" : "J"}
        </text>

        {fingers.map((finger) => {
          const swatch = FINGER_METADATA[finger.id].swatchHex;
          const isTarget = activeTargetFinger === finger.id;
          const isPressed = activePressedFinger === finger.id;
          const isErrorFlash = isPressed && pressedHadError;
          const motionTransform = getFingerMotionTransform({
            hand,
            fingerId: finger.id,
            isTarget,
            isPressed,
            targetInstruction,
          });

          const tipHeight = finger.isThumb ? 15 : 17;
          const tipY = finger.y + 3;
          const centerX = finger.x + finger.width / 2;
          const tipCenterY = tipY + tipHeight / 2 + 1;

          const bodyFill = isErrorFlash
            ? "color-mix(in srgb, var(--color-error) 28%, var(--bg-card-alt))"
            : isTarget
              ? "color-mix(in srgb, var(--color-accent) 22%, var(--bg-card-alt))"
              : isPressed
                ? "color-mix(in srgb, var(--color-text-typed) 16%, var(--bg-card-alt))"
                : "var(--bg-main)";

          const borderStroke = isErrorFlash
            ? "var(--color-error)"
            : isTarget
              ? "var(--color-accent)"
              : isPressed
                ? swatch
                : "var(--color-border)";

          const baseRotate = finger.rotateDeg
            ? `rotate(${finger.rotateDeg} ${finger.rotateOrigin})`
            : undefined;

          return (
            <g
              key={`${hand}-${finger.id}`}
              data-testid={`hand-finger-${hand}-${finger.id}`}
              data-target={isTarget ? "true" : "false"}
              data-pressed={isPressed ? "true" : "false"}
              transform={baseRotate}
            >
              <g
                style={{
                  transform: motionTransform,
                  transition: "transform 130ms cubic-bezier(0.22, 1, 0.36, 1)",
                }}
              >
                {isTarget && (
                  <rect
                    x={finger.x - 3}
                    y={finger.y - 3}
                    width={finger.width + 6}
                    height={finger.height + 6}
                    rx={finger.rx + 3}
                    fill="none"
                    stroke="var(--color-caret)"
                    strokeWidth="1.8"
                    className="animate-pulse"
                    opacity={0.7}
                  />
                )}

                <rect
                  x={finger.x}
                  y={finger.y}
                  width={finger.width}
                  height={finger.height}
                  rx={finger.rx}
                  fill={bodyFill}
                  stroke={borderStroke}
                  strokeWidth={isTarget || isErrorFlash ? 2.1 : 1.35}
                  style={
                    isTarget
                      ? { filter: "drop-shadow(0 0 7px var(--color-accent))" }
                      : undefined
                  }
                />

                {/* Quiet fingertip dot/cap matching finger identity cleanly */}
                <rect
                  x={finger.x + 3}
                  y={tipY}
                  width={finger.width - 6}
                  height={tipHeight}
                  rx={(finger.width - 6) / 2}
                  fill={isErrorFlash ? "var(--color-error)" : swatch}
                  opacity={isTarget || isPressed ? 0.96 : 0.28}
                />

                {/* Home-row F & J tactile anchor ridges */}
                {finger.isIndex && (
                  <rect
                    x={centerX - 5}
                    y={tipY + tipHeight + 4}
                    width={10}
                    height={2}
                    rx={1}
                    fill={isTarget ? "var(--color-caret)" : "var(--color-text-untyped)"}
                    opacity={isTarget ? 0.95 : 0.55}
                  />
                )}

                {(isTarget || isErrorFlash) && (
                  <text
                    x={centerX}
                    y={tipCenterY + 2}
                    textAnchor="middle"
                    fill={isErrorFlash ? "#ffffff" : "#0b0f17"}
                    fontSize={finger.isThumb ? "6.5" : "8.5"}
                    fontWeight="700"
                    fontFamily="var(--font-jetbrains-mono), monospace"
                  >
                    {isTarget && targetInstruction && !finger.isThumb
                      ? targetInstruction.keyLabel === "Backspace"
                        ? "⌫"
                        : targetInstruction.keyLabel
                      : finger.homeKey}
                  </text>
                )}
              </g>
            </g>
          );
        })}
      </svg>

      <span className="font-mono text-[10px] text-text-untyped">
        {hand === "left" ? "left hand" : "right hand"}
      </span>
    </div>
  );
});
