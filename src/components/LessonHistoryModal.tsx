"use client";

import { useEffect, useMemo } from "react";
import {
  buildPerLessonHistoryRows,
  type TutorialProgressState,
} from "@/lib/tutorial-progress";

interface LessonHistoryModalProps {
  isOpen: boolean;
  progress: TutorialProgressState;
  activeLessonId: number;
  isSignedIn: boolean;
  onSelectLesson: (lessonId: number) => void;
  onClose: () => void;
}

export function LessonHistoryModal({
  isOpen,
  progress,
  activeLessonId,
  isSignedIn,
  onSelectLesson,
  onClose,
}: LessonHistoryModalProps) {
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        onClose();
      }
    };

    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [isOpen, onClose]);

  const rows = useMemo(
    () => buildPerLessonHistoryRows(progress),
    [progress]
  );

  if (!isOpen) return null;

  const completedCount = rows.filter((r) => r.completed).length;
  const practicedRows = rows.filter((r) => r.attempts > 0);
  const topWpm = practicedRows.reduce(
    (max, r) => Math.max(max, r.bestWpm),
    0
  );
  const avgBestAccuracy =
    practicedRows.length > 0
      ? Math.round(
          practicedRows.reduce((sum, r) => sum + r.bestAccuracy, 0) /
            practicedRows.length
        )
      : 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="lesson-history-title"
      data-testid="lesson-history-modal"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
    >
      <div className="flex max-h-[85vh] w-full max-w-2xl flex-col rounded-2xl border border-theme-border bg-bg-card p-5 shadow-2xl transition-colors duration-200 sm:p-6">
        <div className="flex items-start justify-between gap-4 border-b border-theme-border pb-4">
          <div>
            <h2
              id="lesson-history-title"
              className="font-mono text-base font-bold text-text-active"
            >
              lesson progress &amp; bests
            </h2>
            <p className="mt-1 font-mono text-xs text-text-untyped">
              {completedCount} / 12 completed · peak {topWpm > 0 ? `${topWpm} WPM` : "—"} · avg best acc {avgBestAccuracy > 0 ? `${avgBestAccuracy}%` : "—"}
            </p>
          </div>

          <button
            type="button"
            data-testid="close-lesson-history"
            onClick={onClose}
            aria-label="Close lesson history"
            className="rounded-lg border border-theme-border bg-bg-card-alt px-2.5 py-1 font-mono text-xs text-text-untyped transition-colors hover:border-accent/50 hover:text-text-active cursor-pointer"
          >
            esc
          </button>
        </div>

        <div className="mt-3 overflow-y-auto pr-1">
          <table
            data-testid="lesson-history-table"
            className="w-full border-collapse text-left font-mono text-xs"
          >
            <thead>
              <tr className="border-b border-theme-border text-text-untyped">
                <th className="py-2 pr-3 font-normal">#</th>
                <th className="py-2 pr-3 font-normal">lesson</th>
                <th className="py-2 pr-3 font-normal">status</th>
                <th className="py-2 pr-3 text-right font-normal">best wpm</th>
                <th className="py-2 pr-3 text-right font-normal">best acc</th>
                <th className="py-2 text-right font-normal">runs</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-theme-border tabular-nums">
              {rows.map((row) => {
                const isActive = row.lessonId === activeLessonId;
                return (
                  <tr
                    key={row.lessonId}
                    data-testid={`lesson-history-row-${row.lessonId}`}
                    className={
                      isActive ? "bg-accent/10" : "hover:bg-bg-card-alt/55"
                    }
                  >
                    <td className="py-2.5 pr-3 font-bold text-text-untyped">
                      {String(row.lessonId).padStart(2, "0")}
                    </td>
                    <td className="py-2.5 pr-3">
                      {row.unlocked ? (
                        <button
                          type="button"
                          onClick={() => {
                            onSelectLesson(row.lessonId);
                            onClose();
                          }}
                          className="text-left transition-colors hover:text-accent cursor-pointer"
                        >
                          <span className="block font-medium text-text-active">
                            {row.title}
                          </span>
                          <span className="block text-[10px] text-text-untyped">
                            {row.focusLabel}
                          </span>
                        </button>
                      ) : (
                        <div>
                          <span className="block text-text-untyped">
                            {row.title}
                          </span>
                          <span className="block text-[10px] text-text-untyped/75">
                            {row.focusLabel}
                          </span>
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 pr-3">
                      {row.completed ? (
                        <span className="inline-flex items-center rounded-md bg-accent/15 px-2 py-0.5 text-[10px] font-semibold text-accent">
                          ✓ passed
                        </span>
                      ) : row.unlocked ? (
                        <span className="text-[11px] text-text-untyped">
                          {row.attempts > 0 ? "in progress" : "ready"}
                        </span>
                      ) : (
                        <span className="text-[11px] text-text-untyped/70">
                          🔒 locked
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 pr-3 text-right font-semibold text-accent">
                      {row.bestWpm > 0 ? row.bestWpm : "—"}
                    </td>
                    <td className="py-2.5 pr-3 text-right text-text-active">
                      {row.bestAccuracy > 0 ? `${row.bestAccuracy}%` : "—"}
                    </td>
                    <td className="py-2.5 text-right text-text-untyped">
                      {row.attempts > 0 ? row.attempts : "—"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-theme-border pt-3 font-mono text-[11px] text-text-untyped">
          <span>
            {isSignedIn
              ? "Synced with your TypCore account & browser storage"
              : "Saved in local browser storage · sign in to sync across devices"}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg bg-bg-card-alt px-3 py-1.5 font-medium text-text-active transition-colors hover:text-accent cursor-pointer"
          >
            done
          </button>
        </div>
      </div>
    </div>
  );
}
