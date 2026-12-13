"use client";

import {
  FINGER_METADATA,
  type FingerId,
  type FingerInstruction,
} from "@/lib/tutorial-curriculum";

export interface HandPlacementVisualProps {
  hand: "left" | "right";
  /** Fingers belonging to keys taught in the active lesson */
  lessonFingers: ReadonlySet<FingerId>;
  /** Active target finger instruction (if any) */
  targetInstruction: FingerInstruction | null;
  /** Temporarily flashed finger from physical key press */
  pressedFinger: FingerId | null;
  /** Whether the pressed physical key resulted in an error */
  pressedHadError: boolean;
  /** True when the lesson run is finished */
  isFinished?: boolean;
}

interface FingerGeometry {
  id: FingerId;
  shortName: string;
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
  {
    id: "left-pinky",
    shortName: "Pinky",
    homeKey: "A",
    x: 16,
    y: 56,
    width: 22,
    height: 58,
    rx: 11,
  },
  {
    id: "left-ring",
    shortName: "Ring",
    homeKey: "S",
    x: 44,
    y: 34,
    width: 24,
    height: 76,
    rx: 12,
  },
  {
    id: "left-middle",
    shortName: "Mid",
    homeKey: "D",
    x: 74,
    y: 24,
    width: 24,
    height: 84,
    rx: 12,
  },
  {
    id: "left-index",
    shortName: "Index",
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
    shortName: "Thumb",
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
    shortName: "Thumb",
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
    shortName: "Index",
    homeKey: "J",
    x: 56,
    y: 36,
    width: 24,
    height: 74,
    rx: 12,
    isIndex: true,
  },
  {
    id: "right-middle",
    shortName: "Mid",
    homeKey: "K",
    x: 86,
    y: 24,
    width: 24,
    height: 84,
    rx: 12,
  },
  {
    id: "right-ring",
    shortName: "Ring",
    homeKey: "L",
    x: 116,
    y: 34,
    width: 24,
    height: 76,
    rx: 12,
  },
  {
    id: "right-pinky",
    shortName: "Pinky",
    homeKey: ";",
    x: 146,
    y: 56,
    width: 22,
    height: 58,
    rx: 11,
  },
];

function getFingerMotionTransform(params: {
  hand: "left" | "right";
  fingerId: FingerId;
  isTarget: boolean;
  isPressed: boolean;
  targetInstruction: FingerInstruction | null;
}): string | undefined {
  const { hand, fingerId, isTarget, isPressed, targetInstruction } = params;

  if (isPressed) {
    return "translate(0px, 3px)";
  }

  if (!isTarget || !targetInstruction) {
    return undefined;
  }

  let dx = 0;
  let dy = 0;

  if (targetInstruction.row === "top") {
    dy = -5;
  } else if (targetInstruction.row === "bottom") {
    dy = 4;
  } else if (targetInstruction.row === "backspace") {
    dx = 3;
    dy = -5;
  } else if (targetInstruction.row === "space") {
    dy = 2;
  }

  if (targetInstruction.isReach) {
    if (fingerId === "left-index" && hand === "left") {
      dx = 4;
    } else if (fingerId === "right-index" && hand === "right") {
      dx = -4;
    }
  }

  if (dx === 0 && dy === 0) return undefined;
  return `translate(${dx}px, ${dy}px)`;
}

function getHandStatusBadge(
  hand: "left" | "right",
  instruction: FingerInstruction | null,
  isFinished: boolean
): { text: string; tone: "active" | "reach" | "anchor" | "idle" } {
  if (isFinished || !instruction) {
    return {
      text: hand === "left" ? "rest: A S D F" : "rest: J K L ;",
      tone: "idle",
    };
  }

  const appliesToHand =
    instruction.hand === hand || instruction.hand === "both";
  if (!appliesToHand) {
    return {
      text: hand === "left" ? "rest: A S D F" : "rest: J K L ;",
      tone: "idle",
    };
  }

  if (instruction.row === "backspace") {
    return { text: "BKSP ↗ Pinky", tone: "reach" };
  }
  if (instruction.row === "space") {
    return { text: "SPACE · Thumb", tone: "active" };
  }
  if (instruction.isAnchor) {
    return { text: `ANCHOR ▬ ${instruction.keyLabel}`, tone: "anchor" };
  }
  if (instruction.isReach) {
    const arrow = hand === "left" ? "↗" : "↖";
    return {
      text: `REACH ${arrow} ${instruction.keyLabel}`,
      tone: "reach",
    };
  }
  if (instruction.row === "top") {
    return { text: `TOP ↑ ${instruction.keyLabel}`, tone: "active" };
  }
  if (instruction.row === "bottom") {
    return { text: `BOTTOM ↓ ${instruction.keyLabel}`, tone: "active" };
  }

  return { text: `HOME · ${instruction.keyLabel}`, tone: "active" };
}

export function HandPlacementVisual({
  hand,
  lessonFingers,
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

  const badge = getHandStatusBadge(hand, targetInstruction, isFinished);
  const palmPath =
    hand === "left"
      ? "M 18 106 Q 70 96 126 106 L 134 146 Q 126 174 82 174 L 54 174 Q 20 172 18 136 Z"
      : "M 58 106 Q 114 96 166 106 L 166 136 Q 164 172 130 174 L 102 174 Q 58 174 50 146 Z";

  return (
    <div
      data-testid={`hand-visual-${hand}`}
      data-active-finger={activeTargetFinger ?? "none"}
      className={`flex w-full max-w-[168px] flex-col items-center rounded-xl border px-2 py-2.5 transition-colors duration-150 ${
        activeHandOwnsTarget
          ? "border-accent/55 bg-bg-card-alt/65"
          : "border-theme-border/80 bg-bg-main/55"
      }`}
    >
      <div className="mb-1 flex w-full items-center justify-between px-1 font-mono text-[10px]">
        <span className="font-semibold tracking-wider text-text-untyped uppercase">
          {hand === "left" ? "left hand" : "right hand"}
        </span>
        {activeHandOwnsTarget && targetInstruction && (
          <span
            data-testid={`hand-${hand}-active-key`}
            className="rounded border border-accent/50 bg-accent/15 px-1.5 py-px text-[9px] font-bold text-accent"
          >
            {targetInstruction.keyLabel}
          </span>
        )}
      </div>

      {/* Fixed-height row / reach indicator pill prevents layout shifts */}
      <div className="mb-1 flex h-5 w-full items-center justify-center">
        <span
          data-testid={`hand-${hand}-status`}
          className={`inline-flex items-center rounded-md px-2 py-0.5 font-mono text-[9px] leading-none transition-colors ${
            badge.tone === "reach"
              ? "border border-secondary/45 bg-secondary/15 font-semibold text-secondary"
              : badge.tone === "anchor"
                ? "border border-accent/50 bg-accent/15 font-semibold text-accent"
                : badge.tone === "active"
                  ? "border border-accent/40 bg-accent/10 font-medium text-text-active"
                  : "text-text-untyped/80"
          }`}
        >
          {badge.text}
        </span>
      </div>

      <svg
        role="img"
        aria-label={`${hand === "left" ? "Left" : "Right"} hand finger placement diagram${
          activeHandOwnsTarget && targetInstruction
            ? ` — ${targetInstruction.instruction}`
            : ""
        }`}
        viewBox="0 0 184 186"
        className="h-auto w-full max-w-[152px] overflow-visible select-none"
      >
        {/* Palm silhouette */}
        <path
          d={palmPath}
          fill="var(--bg-card)"
          stroke="var(--color-border)"
          strokeWidth="1.6"
        />

        {/* Subtle wrist anchor band */}
        <rect
          x={hand === "left" ? 42 : 66}
          y={174}
          width={76}
          height={6}
          rx={3}
          fill="var(--bg-card-alt)"
          stroke="var(--color-border)"
          strokeWidth="1.2"
        />

        {/* Home row anchor label inside palm */}
        <text
          x={hand === "left" ? 72 : 112}
          y={152}
          textAnchor="middle"
          fill="var(--color-text-untyped)"
          fontSize="8.5"
          fontFamily="var(--font-jetbrains-mono), monospace"
          opacity={activeHandOwnsTarget ? 0.95 : 0.6}
        >
          {hand === "left" ? "F · HOME" : "J · HOME"}
        </text>

        {/* Five Fingers */}
        {fingers.map((finger) => {
          const swatch = FINGER_METADATA[finger.id].swatchHex;
          const isInLesson = lessonFingers.has(finger.id);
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
                ? "color-mix(in srgb, var(--color-text-typed) 18%, var(--bg-card-alt))"
                : isInLesson
                  ? "var(--bg-card-alt)"
                  : "var(--bg-main)";

          const borderStroke = isErrorFlash
            ? "var(--color-error)"
            : isTarget
              ? "var(--color-accent)"
              : isPressed
                ? swatch
                : isInLesson
                  ? "var(--color-border)"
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
              style={{
                opacity: isTarget || isPressed || isInLesson ? 1 : 0.45,
                transition: "opacity 120ms ease",
              }}
            >
              <g
                style={{
                  transform: motionTransform,
                  transition: "transform 130ms cubic-bezier(0.22, 1, 0.36, 1)",
                }}
              >
                {/* Pulsing target caret/accent aura around active finger */}
                {isTarget && (
                  <rect
                    x={finger.x - 3}
                    y={finger.y - 3}
                    width={finger.width + 6}
                    height={finger.height + 6}
                    rx={finger.rx + 3}
                    fill="none"
                    stroke="var(--color-caret)"
                    strokeWidth="2"
                    className="animate-pulse"
                    opacity={0.75}
                  />
                )}

                {/* Error ring flash on mistype */}
                {isErrorFlash && (
                  <rect
                    x={finger.x - 2.5}
                    y={finger.y - 2.5}
                    width={finger.width + 5}
                    height={finger.height + 5}
                    rx={finger.rx + 2}
                    fill="none"
                    stroke="var(--color-error)"
                    strokeWidth="2"
                  />
                )}

                {/* Finger body capsule */}
                <rect
                  x={finger.x}
                  y={finger.y}
                  width={finger.width}
                  height={finger.height}
                  rx={finger.rx}
                  fill={bodyFill}
                  stroke={borderStroke}
                  strokeWidth={isTarget || isErrorFlash ? 2.2 : 1.5}
                  style={
                    isTarget
                      ? { filter: "drop-shadow(0 0 8px var(--color-accent))" }
                      : undefined
                  }
                />

                {/* Color-coded fingertip pad synced to legend & keyboard */}
                <rect
                  x={finger.x + 3}
                  y={tipY}
                  width={finger.width - 6}
                  height={tipHeight}
                  rx={(finger.width - 6) / 2}
                  fill={isErrorFlash ? "var(--color-error)" : swatch}
                  opacity={isTarget || isPressed ? 0.96 : isInLesson ? 0.82 : 0.42}
                />

                {/* Home-row anchor tactile ridge inside Index fingers (F & J) */}
                {finger.isIndex && (
                  <rect
                    x={centerX - 5}
                    y={tipY + tipHeight + 4}
                    width={10}
                    height={2.2}
                    rx={1.1}
                    fill={isTarget ? "var(--color-caret)" : swatch}
                    opacity={0.95}
                  />
                )}

                {/* Resting key / active key glyph on fingertip */}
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
              </g>
            </g>
          );
        })}
      </svg>
    </div>
  );
}
