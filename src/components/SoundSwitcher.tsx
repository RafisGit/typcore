"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import {
  SOUND_MODE_OPTIONS,
  soundEngine,
  type SoundMode,
  type SoundModeOption,
} from "@/lib/sound";

interface SoundSwitcherProps {
  onSoundChanged?: () => void;
}

function getOptionLabel(mode: SoundMode): string {
  const match = SOUND_MODE_OPTIONS.find((item) => item.id === mode);
  return match?.label ?? "Thock";
}

export function SoundSwitcher({ onSoundChanged }: SoundSwitcherProps) {
  const soundMode = useSyncExternalStore(
    soundEngine.subscribeSoundMode,
    soundEngine.getSoundModeSnapshot,
    soundEngine.getServerSoundModeSnapshot
  );

  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    const handleOutsidePointerDown = (e: PointerEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
        onSoundChanged?.();
      }
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        setIsOpen(false);
        onSoundChanged?.();
      }
    };

    document.addEventListener("pointerdown", handleOutsidePointerDown);
    window.addEventListener("keydown", handleKeyDown, true);
    return () => {
      document.removeEventListener("pointerdown", handleOutsidePointerDown);
      window.removeEventListener("keydown", handleKeyDown, true);
    };
  }, [isOpen, onSoundChanged]);

  const isMuted = soundMode === "off";

  const handleSelectMode = (option: SoundModeOption) => {
    soundEngine.previewMode(option.id);
    setIsOpen(false);
    onSoundChanged?.();
  };

  return (
    <div ref={containerRef} className="relative inline-flex items-center">
      <button
        type="button"
        tabIndex={-1}
        data-testid="sound-toggle"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-label={`Sound profile: ${getOptionLabel(soundMode)}`}
        onPointerDown={(e) => {
          e.preventDefault();
          soundEngine.warmUp();
        }}
        onClick={() => setIsOpen((prev) => !prev)}
        className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 font-mono text-xs transition-colors cursor-pointer ${
          isMuted
            ? "text-text-untyped hover:bg-bg-card hover:text-text-active"
            : "text-text-active hover:bg-bg-card"
        }`}
      >
        {isMuted ? (
          <svg
            aria-hidden="true"
            viewBox="0 0 16 16"
            fill="none"
            className="h-3.5 w-3.5"
            stroke="currentColor"
            strokeWidth="1.5"
          >
            <path
              d="M2.5 6.25v3.5h2.4l3.35 2.75V3.5L4.9 6.25H2.5Z"
              strokeLinejoin="round"
            />
            <path d="m11.2 6 2.8 4M14 6l-2.8 4" strokeLinecap="round" />
          </svg>
        ) : (
          <svg
            aria-hidden="true"
            viewBox="0 0 16 16"
            fill="none"
            className="h-3.5 w-3.5 text-accent"
            stroke="currentColor"
            strokeWidth="1.5"
          >
            <path
              d="M2.5 6.25v3.5h2.4l3.35 2.75V3.5L4.9 6.25H2.5Z"
              strokeLinejoin="round"
            />
            <path
              d="M10.75 5.75a3.2 3.2 0 0 1 0 4.5M12.6 4.1a5.6 5.6 0 0 1 0 7.8"
              strokeLinecap="round"
            />
          </svg>
        )}

        <span className="hidden sm:inline lowercase">
          {isMuted ? "muted" : soundMode}
        </span>

        <svg
          aria-hidden="true"
          viewBox="0 0 16 16"
          fill="none"
          className={`h-3 w-3 text-text-untyped transition-transform duration-150 ${
            isOpen ? "rotate-180" : ""
          }`}
          stroke="currentColor"
          strokeWidth="1.6"
        >
          <path
            d="m4.25 6.25 3.75 3.5 3.75-3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>

      {isOpen && (
        <div
          role="listbox"
          aria-label="Select keyboard sound profile"
          data-testid="sound-menu"
          className="absolute right-0 top-full z-50 mt-2 w-52 rounded-xl border border-theme-border bg-bg-card p-1.5 shadow-2xl"
        >
          {SOUND_MODE_OPTIONS.map((option) => {
            const selected = option.id === soundMode;
            return (
              <button
                key={option.id}
                type="button"
                tabIndex={-1}
                role="option"
                aria-selected={selected}
                data-testid={`sound-option-${option.id}`}
                onPointerDown={(e) => e.preventDefault()}
                onClick={() => handleSelectMode(option)}
                className={`flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 font-mono text-xs transition-colors cursor-pointer ${
                  selected
                    ? "bg-bg-card-alt text-accent ring-1 ring-accent/45 font-semibold"
                    : "text-text-active hover:bg-bg-card-alt/65"
                }`}
              >
                <span className="flex flex-col items-start text-left">
                  <span className="leading-tight">{option.label}</span>
                  <span className="text-[10px] font-normal text-text-untyped">
                    {option.subtitle}
                  </span>
                </span>

                {selected && (
                  <svg
                    aria-hidden="true"
                    viewBox="0 0 16 16"
                    fill="none"
                    className="h-3.5 w-3.5 text-accent"
                    stroke="currentColor"
                    strokeWidth="2.2"
                  >
                    <path
                      d="M3.25 8.5 6.5 11.75 12.75 4.75"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
