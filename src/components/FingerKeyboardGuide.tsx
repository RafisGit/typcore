"use client";

import {
  forwardRef,
  memo,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  FINGER_METADATA,
  QWERTY_KEYBOARD_ROWS,
  getFingerInstruction,
} from "@/lib/tutorial-curriculum";
import { HandPlacementVisual } from "./HandPlacementVisual";

export interface PressedKeyFlash {
  char: string;
  hadError: boolean;
  seq: number;
}

export interface GuideTypoCue {
  message: string;
  isErrorStop: boolean;
}

interface FingerKeyboardGuideProps {
  allowedChars: readonly string[];
  /** Next expected character ('a'..'z', ';', ',', '.', ' ', or 'Backspace') */
  nextChar: string | null;
  /** Physical key feedback flash */
  pressedFlash: PressedKeyFlash | null;
  /** Optional concise typo position cue while typing or stopped in Strict Mode */
  typoCue?: GuideTypoCue | null;
  /** True while the lesson prompt is actively finished */
  isFinished?: boolean;
}

function getRowIndentClass(rowIndex: number): string {
  if (rowIndex === 1) return "sm:pl-4";
  if (rowIndex === 2) return "sm:pl-8";
  return "";
}

export const FingerKeyboardGuide = memo(function FingerKeyboardGuide({
  allowedChars,
  nextChar,
  pressedFlash,
  typoCue = null,
  isFinished = false,
}: FingerKeyboardGuideProps) {
  const allowedSet = useMemo(
    () => new Set(allowedChars.map((c) => c.toLowerCase())),
    [allowedChars]
  );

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

  const pressedFinger = pressedInstruction?.finger ?? null;
  const pressedHadError = Boolean(pressedFlash?.hadError);
  const flashChar = pressedFlash?.char.toLowerCase() ?? null;

  // Scope target and press props per hand so idle hand SVG stays memoized
  const leftTarget =
    targetInstruction &&
    (targetInstruction.hand === "left" || targetInstruction.hand === "both")
      ? targetInstruction
      : null;
  const rightTarget =
    targetInstruction &&
    (targetInstruction.hand === "right" || targetInstruction.hand === "both")
      ? targetInstruction
      : null;
  const leftPressed =
    pressedFinger &&
    (FINGER_METADATA[pressedFinger].hand === "left" ||
      FINGER_METADATA[pressedFinger].hand === "both")
      ? pressedFinger
      : null;
  const rightPressed =
    pressedFinger &&
    (FINGER_METADATA[pressedFinger].hand === "right" ||
      FINGER_METADATA[pressedFinger].hand === "both")
      ? pressedFinger
      : null;

  return (
    <section
      aria-label="Interactive finger placement keyboard and hand guide"
      data-testid="finger-keyboard-guide"
      className="w-full max-w-4xl rounded-2xl border border-theme-border bg-bg-card p-3.5 transition-colors duration-200 sm:p-5"
    >
      {/* Single quiet target finger cue + exact typo position hint when active */}
      <div
        data-testid="finger-instruction-callout"
        className="mb-3.5 flex min-h-[24px] flex-wrap items-center justify-center gap-x-2 gap-y-1 font-mono text-xs text-text-untyped"
      >
        {isFinished ? (
          <span className="text-text-typed">drill complete</span>
        ) : typoCue?.isErrorStop ? (
          <>
            <span
              className="inline-block h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: "var(--color-error)" }}
            />
            <span
              data-testid="exact-typo-cue"
              className="font-medium text-error"
            >
              {typoCue.message}
            </span>
          </>
        ) : targetInstruction ? (
          <>
            <span
              className="inline-block h-2.5 w-2.5 shrink-0 rounded-full"
              style={{
                backgroundColor:
                  FINGER_METADATA[targetInstruction.finger].swatchHex,
              }}
            />
            <span className="font-medium text-text-active">
              {targetInstruction.instruction}
            </span>
            {typoCue && (
              <span
                data-testid="exact-typo-cue"
                className="rounded-md bg-error/15 px-1.5 py-0.5 text-[11px] font-medium text-error"
              >
                {typoCue.message}
              </span>
            )}
          </>
        ) : (
          <span className="text-text-typed">drill complete</span>
        )}
      </div>

      {/* Left Hand + Compact QWERTY Keyboard + Right Hand */}
      <div className="grid grid-cols-2 items-center gap-3 lg:grid-cols-[136px_minmax(0,1fr)_136px] lg:gap-4">
        <div className="order-2 flex justify-center lg:order-1">
          <HandPlacementVisual
            hand="left"
            targetInstruction={leftTarget}
            pressedFinger={leftPressed}
            pressedHadError={leftPressed !== null && pressedHadError}
            isFinished={isFinished}
          />
        </div>

        <div className="order-1 col-span-2 flex flex-col items-center gap-1.5 select-none sm:gap-2 lg:order-2 lg:col-span-1">
          {QWERTY_KEYBOARD_ROWS.slice(0, 3).map((row, rowIdx) => (
            <div
              key={rowIdx}
              className={`flex w-full max-w-[536px] items-center justify-center gap-1 sm:gap-1.5 ${getRowIndentClass(
                rowIdx
              )}`}
            >
              {row.map((keySpec) => {
                const charLower = keySpec.char.toLowerCase();
                const isInLesson =
                  !keySpec.isOutsideCurriculum && allowedSet.has(charLower);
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
                    style={{
                      borderColor: isNextTarget
                        ? "var(--color-accent)"
                        : flashError
                          ? "var(--color-error)"
                          : isFlashing
                            ? fingerColor
                            : undefined,
                    }}
                    className={`relative flex h-9 min-w-0 flex-1 max-w-[44px] flex-col items-center justify-center rounded-lg border font-mono text-xs transition-all duration-100 sm:h-11 sm:text-sm ${
                      isNextTarget
                        ? "z-10 scale-[1.06] bg-bg-card-alt font-bold text-text-active ring-2 ring-accent/65 shadow-accent-glow"
                        : flashError
                          ? "scale-95 bg-error/25 text-error"
                          : isFlashing
                            ? "scale-95 bg-accent/15 text-text-active"
                            : isInLesson
                              ? "border-theme-border bg-bg-main/80 text-text-active/90"
                              : "border-theme-border/45 bg-bg-main/30 text-text-untyped opacity-35"
                    }`}
                  >
                    <span className="leading-none">{keySpec.label}</span>

                    {/* Home-row anchor markers on F & J */}
                    {keySpec.isAnchor && (
                      <span
                        aria-hidden="true"
                        className="mt-1 h-[2px] w-2.5 rounded-full"
                        style={{
                          backgroundColor: isNextTarget
                            ? "var(--color-caret)"
                            : "var(--color-text-untyped)",
                          opacity: isNextTarget ? 1 : 0.6,
                        }}
                      />
                    )}
                  </div>
                );
              })}

              {rowIdx === 0 && (
                <div
                  data-testid="guide-key-Backspace"
                  data-target={
                    !isFinished && normalizedNext === "Backspace" ? "true" : "false"
                  }
                  className={`relative hidden h-9 w-11 shrink-0 items-center justify-center rounded-lg border font-mono text-[10px] transition-all duration-100 sm:flex sm:h-11 ${
                    !isFinished && normalizedNext === "Backspace"
                      ? "border-error bg-error/20 font-bold text-error ring-2 ring-error/50"
                      : flashChar === "backspace"
                        ? "scale-95 border-accent bg-bg-card-alt text-text-active"
                        : "border-theme-border/60 bg-bg-main/40 text-text-untyped opacity-55"
                  }`}
                >
                  <span>bksp</span>
                </div>
              )}
            </div>
          ))}

          {/* Spacebar */}
          <div className="mt-0.5 flex w-full max-w-[536px] items-center justify-center">
            {(() => {
              const isSpaceTarget = !isFinished && normalizedNext === " ";
              const isSpaceFlash = flashChar === " ";
              const spaceError = Boolean(isSpaceFlash && pressedHadError);

              return (
                <div
                  data-testid="guide-key-space"
                  data-target={isSpaceTarget ? "true" : "false"}
                  style={{
                    borderColor: isSpaceTarget
                      ? "var(--color-accent)"
                      : spaceError
                        ? "var(--color-error)"
                        : undefined,
                  }}
                  className={`flex h-8 w-full max-w-[230px] items-center justify-center rounded-lg border font-mono text-[10px] tracking-widest transition-all duration-100 sm:h-9 ${
                    isSpaceTarget
                      ? "scale-[1.03] bg-bg-card-alt font-bold text-text-active ring-2 ring-accent/65 shadow-accent-glow"
                      : spaceError
                        ? "scale-95 bg-error/25 text-error"
                        : isSpaceFlash
                          ? "scale-95 bg-accent/15 text-text-active"
                          : "border-theme-border/75 bg-bg-main/60 text-text-untyped"
                  }`}
                >
                  SPACE
                </div>
              );
            })()}
          </div>
        </div>

        <div className="order-3 flex justify-center lg:order-3">
          <HandPlacementVisual
            hand="right"
            targetInstruction={rightTarget}
            pressedFinger={rightPressed}
            pressedHadError={rightPressed !== null && pressedHadError}
            isFinished={isFinished}
          />
        </div>
      </div>
    </section>
  );
});

export interface LiveKeyboardGuideHandle {
  step: (
    nextChar: string | null,
    flash?: { char: string; hadError: boolean },
    typoCue?: GuideTypoCue | null
  ) => void;
  reset: (nextChar: string | null) => void;
}

interface LiveFingerKeyboardGuideProps {
  allowedChars: readonly string[];
  initialNextChar: string | null;
  isFinished?: boolean;
}

/**
 * Isolates keystroke-level nextChar, typo position cue & press flash state so
 * LearnWorkspace, the 12-lesson stepper, and word nodes avoid per-keystroke React re-renders.
 */
export const LiveFingerKeyboardGuide = forwardRef<
  LiveKeyboardGuideHandle,
  LiveFingerKeyboardGuideProps
>(function LiveFingerKeyboardGuide(
  { allowedChars, initialNextChar, isFinished = false },
  ref
) {
  const [nextChar, setNextChar] = useState<string | null>(initialNextChar);
  const [pressedFlash, setPressedFlash] = useState<PressedKeyFlash | null>(null);
  const [typoCue, setTypoCue] = useState<GuideTypoCue | null>(null);
  const flashTimerRef = useRef<number | null>(null);
  const flashSeqRef = useRef<number>(0);

  useEffect(() => {
    return () => {
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
      }
    };
  }, []);

  useImperativeHandle(
    ref,
    () => ({
      step(next, flash, nextTypoCue) {
        if (next !== undefined) {
          setNextChar(next);
        }
        if (nextTypoCue !== undefined) {
          setTypoCue(nextTypoCue);
        }
        if (flash) {
          flashSeqRef.current += 1;
          const seq = flashSeqRef.current;
          setPressedFlash({ char: flash.char, hadError: flash.hadError, seq });
          if (flashTimerRef.current !== null) {
            window.clearTimeout(flashTimerRef.current);
          }
          flashTimerRef.current = window.setTimeout(() => {
            setPressedFlash((curr) => (curr && curr.seq === seq ? null : curr));
          }, 150);
        }
      },
      reset(next) {
        if (flashTimerRef.current !== null) {
          window.clearTimeout(flashTimerRef.current);
          flashTimerRef.current = null;
        }
        setPressedFlash(null);
        setTypoCue(null);
        setNextChar(next);
      },
    }),
    []
  );

  return (
    <FingerKeyboardGuide
      allowedChars={allowedChars}
      nextChar={nextChar}
      pressedFlash={pressedFlash}
      typoCue={typoCue}
      isFinished={isFinished}
    />
  );
});
