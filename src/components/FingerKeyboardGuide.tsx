"use client";

import { useMemo } from "react";
import {
  FINGER_LEGEND_ORDER,
  FINGER_METADATA,
  QWERTY_KEYBOARD_ROWS,
  getFingerInstruction,
  getKeySpecForChar,
  type FingerId,
} from "@/lib/tutorial-curriculum";
import { HandPlacementVisual } from "./HandPlacementVisual";

export interface PressedKeyFlash {
  char: string;
  hadError: boolean;
  seq: number;
}

interface FingerKeyboardGuideProps {
  allowedChars: readonly string[];
  /** Newly taught/emphasized characters in this lesson */
  focusChars: readonly string[];
  /** Next expected character ('a'..'z', ';', ',', '.', ' ', or 'Backspace') */
  nextChar: string | null;
  /** Physical key feedback flash */
  pressedFlash: PressedKeyFlash | null;
  /** True while the lesson prompt is actively finished */
  isFinished?: boolean;
}

interface HandZoneItem {
  id: FingerId;
  shortLabel: string;
  hand: "left" | "right";
}

const LEFT_HAND_FINGERS: readonly HandZoneItem[] = [
  { id: "left-pinky", shortLabel: "Pinky", hand: "left" },
  { id: "left-ring", shortLabel: "Ring", hand: "left" },
  { id: "left-middle", shortLabel: "Mid", hand: "left" },
  { id: "left-index", shortLabel: "Index", hand: "left" },
  { id: "thumbs", shortLabel: "Thumb", hand: "left" },
];

const RIGHT_HAND_FINGERS: readonly HandZoneItem[] = [
  { id: "thumbs", shortLabel: "Thumb", hand: "right" },
  { id: "right-index", shortLabel: "Index", hand: "right" },
  { id: "right-middle", shortLabel: "Mid", hand: "right" },
  { id: "right-ring", shortLabel: "Ring", hand: "right" },
  { id: "right-pinky", shortLabel: "Pinky", hand: "right" },
];

const FINGER_KEY_LIST_LABEL: Record<FingerId, string> = {
  "left-pinky": "a, q, z",
  "left-ring": "s, w, x",
  "left-middle": "d, e, c",
  "left-index": "f, g, r, t, v, b",
  thumbs: "Space",
  "right-index": "j, h, u, y, n, m",
  "right-middle": "k, i, ,",
  "right-ring": "l, o, .",
  "right-pinky": ";, p",
};

function getRowIndentClass(rowIndex: number): string {
  if (rowIndex === 1) return "sm:pl-4";
  if (rowIndex === 2) return "sm:pl-8";
  return "";
}

function getRowLabel(row: string): string {
  if (row === "top") return "top row ↑";
  if (row === "home") return "home row";
  if (row === "bottom") return "bottom row ↓";
  if (row === "space") return "spacebar";
  return "correction";
}

export function FingerKeyboardGuide({
  allowedChars,
  focusChars,
  nextChar,
  pressedFlash,
  isFinished = false,
}: FingerKeyboardGuideProps) {
  const allowedSet = useMemo(
    () => new Set(allowedChars.map((c) => c.toLowerCase())),
    [allowedChars]
  );
  const focusSet = useMemo(
    () => new Set(focusChars.map((c) => c.toLowerCase())),
    [focusChars]
  );

  const lessonFingers = useMemo(() => {
    const fingers = new Set<FingerId>(["thumbs"]);
    for (const ch of allowedChars) {
      const spec = getKeySpecForChar(ch);
      if (spec) {
        fingers.add(spec.finger);
      }
    }
    return fingers;
  }, [allowedChars]);

  const normalizedNext =
    nextChar === null
      ? null
      : nextChar === "Backspace"
        ? "Backspace"
        : nextChar === " "
          ? " "
          : nextChar[0]?.toLowerCase() ?? null;

  const targetInstruction = useMemo(
    () => (isFinished ? null : getFingerInstruction(normalizedNext)),
    [isFinished, normalizedNext]
  );

  const pressedInstruction = useMemo(
    () => (pressedFlash ? getFingerInstruction(pressedFlash.char) : null),
    [pressedFlash]
  );

  const activeFinger = targetInstruction?.finger ?? null;
  const pressedFinger = pressedInstruction?.finger ?? null;
  const pressedHadError = Boolean(pressedFlash?.hadError);
  const flashChar = pressedFlash?.char.toLowerCase() ?? null;

  return (
    <section
      aria-label="Interactive finger placement keyboard and hand guide"
      data-testid="finger-keyboard-guide"
      className="w-full max-w-5xl rounded-2xl border border-theme-border bg-bg-card p-3.5 transition-colors duration-200 sm:p-5"
    >
      {/* Top guidance callout + left/right hand-zone indicator */}
      <div className="mb-4 flex flex-col justify-between gap-3 border-b border-theme-border pb-3.5 lg:flex-row lg:items-center">
        <div
          data-testid="finger-instruction-callout"
          className="flex min-h-[28px] flex-wrap items-center gap-2 font-mono text-xs sm:text-sm"
        >
          {targetInstruction ? (
            <>
              <span
                className="inline-block h-3 w-3 shrink-0 rounded-full ring-2 ring-theme-border"
                style={{
                  backgroundColor:
                    FINGER_METADATA[targetInstruction.finger].swatchHex,
                }}
              />
              <span className="font-semibold text-text-active">
                {targetInstruction.instruction}
              </span>
              <span className="rounded-md border border-theme-border bg-bg-main/70 px-2 py-0.5 text-[10px] text-text-untyped">
                {getRowLabel(targetInstruction.row)}
              </span>
              {targetInstruction.isAnchor && (
                <span className="rounded-md border border-accent/40 bg-accent/10 px-2 py-0.5 text-[10px] font-medium text-accent">
                  home anchor · tactile bump
                </span>
              )}
              {targetInstruction.isReach && (
                <span className="rounded-md border border-secondary/40 bg-secondary/10 px-2 py-0.5 text-[10px] font-medium text-secondary">
                  index reach key
                </span>
              )}
            </>
          ) : (
            <span className="font-medium text-text-typed">
              Lesson drill complete — review your accuracy &amp; speed above.
            </span>
          )}
        </div>

        {/* Left / Right 10-finger hand-zone indicator pills */}
        <div
          aria-label="Hand finger zones"
          className="flex flex-wrap items-center gap-3 font-mono text-[10px]"
        >
          <div className="flex items-center gap-1">
            <span className="mr-1 text-text-untyped">L:</span>
            {LEFT_HAND_FINGERS.map((f) => {
              const isActive = activeFinger === f.id;
              const isPressed = pressedFinger === f.id;
              const swatch = FINGER_METADATA[f.id].swatchHex;
              return (
                <span
                  key={`L-${f.id}`}
                  className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 transition-all duration-100 ${
                    isPressed && pressedHadError
                      ? "border-error bg-error/20 font-semibold text-error scale-105"
                      : isActive
                        ? "border-accent bg-bg-card-alt font-semibold text-text-active shadow-accent-glow scale-105"
                        : isPressed
                          ? "border-accent/60 bg-accent/15 text-text-active scale-95"
                          : "border-theme-border bg-bg-main/60 text-text-untyped opacity-75"
                  }`}
                >
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: swatch }}
                  />
                  <span>{f.shortLabel}</span>
                </span>
              );
            })}
          </div>

          <div className="flex items-center gap-1">
            <span className="mr-1 text-text-untyped">R:</span>
            {RIGHT_HAND_FINGERS.map((f) => {
              const isActive = activeFinger === f.id;
              const isPressed = pressedFinger === f.id;
              const swatch = FINGER_METADATA[f.id].swatchHex;
              return (
                <span
                  key={`R-${f.id}`}
                  className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 transition-all duration-100 ${
                    isPressed && pressedHadError
                      ? "border-error bg-error/20 font-semibold text-error scale-105"
                      : isActive
                        ? "border-accent bg-bg-card-alt font-semibold text-text-active shadow-accent-glow scale-105"
                        : isPressed
                          ? "border-accent/60 bg-accent/15 text-text-active scale-95"
                          : "border-theme-border bg-bg-main/60 text-text-untyped opacity-75"
                  }`}
                >
                  <span
                    className="h-1.5 w-1.5 rounded-full"
                    style={{ backgroundColor: swatch }}
                  />
                  <span>{f.shortLabel}</span>
                </span>
              );
            })}
          </div>
        </div>
      </div>

      {/* Main Responsive Stage: Left Hand + QWERTY Keyboard + Right Hand */}
      <div className="grid grid-cols-2 items-center gap-3 lg:grid-cols-[160px_minmax(0,1fr)_160px] lg:gap-4">
        <div className="order-2 flex justify-center lg:order-1">
          <HandPlacementVisual
            hand="left"
            lessonFingers={lessonFingers}
            targetInstruction={targetInstruction}
            pressedFinger={pressedFinger}
            pressedHadError={pressedHadError}
            isFinished={isFinished}
          />
        </div>

        {/* Center QWERTY Interactive Keyboard */}
        <div className="order-1 col-span-2 flex flex-col items-center gap-1.5 select-none sm:gap-2 lg:order-2 lg:col-span-1">
          {QWERTY_KEYBOARD_ROWS.slice(0, 3).map((row, rowIdx) => (
            <div
              key={rowIdx}
              className={`flex w-full max-w-[600px] items-center justify-center gap-1 sm:gap-1.5 ${getRowIndentClass(
                rowIdx
              )}`}
            >
              {row.map((keySpec) => {
                const charLower = keySpec.char.toLowerCase();
                const isInLesson =
                  !keySpec.isOutsideCurriculum && allowedSet.has(charLower);
                const isFocusKey =
                  !keySpec.isOutsideCurriculum && focusSet.has(charLower);
                const isNextTarget =
                  !isFinished && normalizedNext === charLower;
                const isFlashing = flashChar === charLower;
                const flashError = Boolean(isFlashing && pressedHadError);
                const fingerColor = FINGER_METADATA[keySpec.finger].swatchHex;

                return (
                  <div
                    key={keySpec.char}
                    data-testid={`guide-key-${keySpec.char}`}
                    data-in-lesson={isInLesson ? "true" : "false"}
                    data-target={isNextTarget ? "true" : "false"}
                    title={`${keySpec.label} — ${FINGER_METADATA[keySpec.finger].label}${
                      keySpec.isAnchor ? " (Home Anchor)" : ""
                    }${keySpec.isReach ? " (Reach Key)" : ""}`}
                    style={{
                      borderColor: isNextTarget
                        ? "var(--color-accent)"
                        : flashError
                          ? "var(--color-error)"
                          : isFlashing
                            ? fingerColor
                            : undefined,
                    }}
                    className={`relative flex h-10 min-w-0 flex-1 max-w-[52px] flex-col items-center justify-center rounded-lg border font-mono text-xs transition-all duration-100 sm:h-12 sm:text-sm ${
                      isNextTarget
                        ? "z-10 scale-[1.06] bg-bg-card-alt font-bold text-text-active ring-2 ring-accent/70 shadow-accent-glow"
                        : flashError
                          ? "scale-95 bg-error/25 text-error"
                          : isFlashing
                            ? "scale-95 bg-accent/20 text-text-active"
                            : isInLesson
                              ? isFocusKey
                                ? "border-theme-border bg-bg-card-alt text-text-active"
                                : "border-theme-border bg-bg-main/90 text-text-active/90"
                              : "border-theme-border/60 bg-bg-main/40 text-text-untyped opacity-35"
                    }`}
                  >
                    {/* Pulsing ring aura on the active target key */}
                    {isNextTarget && (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 rounded-lg ring-2 ring-accent/55 animate-pulse"
                      />
                    )}

                    {/* Top reach indicator dot on G, H, T, Y, B, N */}
                    {keySpec.isReach && (
                      <span
                        aria-hidden="true"
                        className="absolute right-1 top-1 h-1 w-1 rounded-full"
                        style={{
                          backgroundColor: isInLesson
                            ? fingerColor
                            : "var(--color-text-untyped)",
                          opacity: isInLesson ? 0.9 : 0.4,
                        }}
                      />
                    )}

                    <span className="leading-none">{keySpec.label}</span>

                    {/* Tactile home-row anchor bump on F and J */}
                    {keySpec.isAnchor && (
                      <span
                        aria-hidden="true"
                        className="mt-1 h-[2px] w-3 rounded-full"
                        style={{
                          backgroundColor: isNextTarget
                            ? "var(--color-caret)"
                            : fingerColor,
                        }}
                      />
                    )}

                    {/* Finger color assignment strip along key bottom */}
                    <span
                      aria-hidden="true"
                      className="absolute bottom-1 left-1.5 right-1.5 h-[3px] rounded-full transition-opacity"
                      style={{
                        backgroundColor: fingerColor,
                        opacity: isNextTarget ? 1 : isInLesson ? 0.72 : 0.22,
                      }}
                    />
                  </div>
                );
              })}

              {/* Compact Backspace keycap aligned at end of Top Row */}
              {rowIdx === 0 && (
                <div
                  data-testid="guide-key-Backspace"
                  data-target={
                    !isFinished && normalizedNext === "Backspace" ? "true" : "false"
                  }
                  title="Backspace — Right Pinky"
                  className={`relative hidden h-10 w-12 shrink-0 flex-col items-center justify-center rounded-lg border font-mono text-[10px] transition-all duration-100 sm:flex sm:h-12 ${
                    !isFinished && normalizedNext === "Backspace"
                      ? "border-error bg-error/20 font-bold text-error ring-2 ring-error/50 animate-pulse"
                      : flashChar === "backspace"
                        ? "scale-95 border-accent bg-bg-card-alt text-text-active"
                        : "border-theme-border/70 bg-bg-main/60 text-text-untyped opacity-65"
                  }`}
                >
                  <span>bksp</span>
                </div>
              )}
            </div>
          ))}

          {/* Spacebar Row */}
          <div className="mt-0.5 flex w-full max-w-[600px] items-center justify-center">
            {(() => {
              const isSpaceTarget = !isFinished && normalizedNext === " ";
              const isSpaceFlash = flashChar === " ";
              const spaceError = Boolean(isSpaceFlash && pressedHadError);
              const thumbColor = FINGER_METADATA.thumbs.swatchHex;

              return (
                <div
                  data-testid="guide-key-space"
                  data-target={isSpaceTarget ? "true" : "false"}
                  title="Spacebar — Use Either Thumb"
                  style={{
                    borderColor: isSpaceTarget
                      ? "var(--color-accent)"
                      : spaceError
                        ? "var(--color-error)"
                        : undefined,
                  }}
                  className={`relative flex h-9 w-full max-w-[270px] items-center justify-center rounded-lg border font-mono text-[11px] tracking-widest transition-all duration-100 sm:h-10 ${
                    isSpaceTarget
                      ? "scale-[1.03] bg-bg-card-alt font-bold text-text-active ring-2 ring-accent/70 shadow-accent-glow"
                      : spaceError
                        ? "scale-95 bg-error/25 text-error"
                        : isSpaceFlash
                          ? "scale-95 bg-accent/20 text-text-active"
                          : "border-theme-border bg-bg-main/80 text-text-untyped"
                  }`}
                >
                  {isSpaceTarget && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 rounded-lg ring-2 ring-accent/55 animate-pulse"
                    />
                  )}
                  <span>SPACE · THUMBS</span>
                  <span
                    aria-hidden="true"
                    className="absolute bottom-1 left-4 right-4 h-[3px] rounded-full"
                    style={{
                      backgroundColor: thumbColor,
                      opacity: isSpaceTarget ? 1 : 0.55,
                    }}
                  />
                </div>
              );
            })()}
          </div>
        </div>

        <div className="order-3 flex justify-center lg:order-3">
          <HandPlacementVisual
            hand="right"
            lessonFingers={lessonFingers}
            targetInstruction={targetInstruction}
            pressedFinger={pressedFinger}
            pressedHadError={pressedHadError}
            isFinished={isFinished}
          />
        </div>
      </div>

      {/* Color-coded finger legend & anchor/reach guide */}
      <div className="mt-4 flex flex-col gap-2 border-t border-theme-border pt-3 font-mono text-[10px] text-text-untyped">
        <div className="flex flex-wrap items-center justify-center gap-1.5 sm:gap-2">
          {FINGER_LEGEND_ORDER.map((fingerId) => {
            const meta = FINGER_METADATA[fingerId];
            const isActive = activeFinger === fingerId;
            return (
              <span
                key={fingerId}
                className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 transition-colors ${
                  isActive
                    ? "border-accent bg-bg-card-alt text-text-active font-semibold"
                    : "border-theme-border/80 bg-bg-main/50 text-text-untyped"
                }`}
              >
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: meta.swatchHex }}
                />
                <span>{meta.label}</span>
                <span className="opacity-70">({FINGER_KEY_LIST_LABEL[fingerId]})</span>
              </span>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-[10px] text-text-untyped/85">
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-[2px] w-3 rounded-full bg-accent" />
            <span>home row anchors: F &amp; J (tactile bumps)</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="inline-block h-1.5 w-1.5 rounded-full bg-secondary" />
            <span>index reach keys: G, H, T, Y, B, N</span>
          </span>
        </div>
      </div>
    </section>
  );
}
