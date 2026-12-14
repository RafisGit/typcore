import { LESSON_MIN_ACCURACY, TUTORIAL_LESSONS } from "./tutorial-curriculum.ts";

export const TUTORIAL_PROGRESS_STORAGE_KEY = "typcore-learn-progress-v1";
export const TUTORIAL_STRICT_MODE_STORAGE_KEY = "typcore-learn-strict-mode";

export interface LessonProgressRecord {
  lessonId: number;
  completed: boolean;
  bestWpm: number;
  bestAccuracy: number;
  attempts: number;
  lastAttemptAt: string;
}

export interface TutorialProgressState {
  lessons: Record<number, LessonProgressRecord>;
  freeMode: boolean;
  currentLessonId: number;
}

export function createEmptyTutorialProgress(): TutorialProgressState {
  return {
    lessons: {},
    freeMode: false,
    currentLessonId: 1,
  };
}

function clampInt(value: unknown, min: number, max: number, fallback = min): number {
  const num = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.max(min, Math.min(max, Math.round(num)));
}

function normalizeIsoDate(value: unknown): string {
  if (typeof value === "string") {
    const parsed = Date.parse(value);
    if (Number.isFinite(parsed)) {
      return new Date(parsed).toISOString();
    }
  }
  return new Date(0).toISOString();
}

export function sanitizeTutorialProgress(raw: unknown): TutorialProgressState {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return createEmptyTutorialProgress();
  }

  const input = raw as Record<string, unknown>;
  const cleanLessons: Record<number, LessonProgressRecord> = {};

  if (
    input.lessons &&
    typeof input.lessons === "object" &&
    !Array.isArray(input.lessons)
  ) {
    const rawLessons = input.lessons as Record<string, unknown>;
    for (const def of TUTORIAL_LESSONS) {
      const entry = rawLessons[String(def.id)];
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) {
        continue;
      }
      const rec = entry as Record<string, unknown>;
      const attempts = clampInt(rec.attempts, 0, 100_000, 0);
      const bestWpm = clampInt(rec.bestWpm, 0, 350, 0);
      const bestAccuracy = clampInt(rec.bestAccuracy, 0, 100, 0);
      const completed = Boolean(rec.completed);

      if (attempts > 0 || completed || bestWpm > 0 || bestAccuracy > 0) {
        cleanLessons[def.id] = {
          lessonId: def.id,
          completed,
          bestWpm,
          bestAccuracy,
          attempts: Math.max(attempts, completed ? 1 : 0),
          lastAttemptAt: normalizeIsoDate(rec.lastAttemptAt),
        };
      }
    }
  }

  const requestedLesson = clampInt(input.currentLessonId, 1, 12, 1);

  return {
    lessons: cleanLessons,
    freeMode: Boolean(input.freeMode),
    currentLessonId: requestedLesson,
  };
}

export function mergeTutorialProgress(
  primary: TutorialProgressState,
  secondary: TutorialProgressState
): TutorialProgressState {
  const mergedLessons: Record<number, LessonProgressRecord> = {};

  for (const def of TUTORIAL_LESSONS) {
    const a = primary.lessons[def.id];
    const b = secondary.lessons[def.id];
    if (!a && !b) continue;

    if (!a && b) {
      mergedLessons[def.id] = { ...b };
      continue;
    }
    if (a && !b) {
      mergedLessons[def.id] = { ...a };
      continue;
    }

    if (a && b) {
      const aTime = Date.parse(a.lastAttemptAt) || 0;
      const bTime = Date.parse(b.lastAttemptAt) || 0;
      mergedLessons[def.id] = {
        lessonId: def.id,
        completed: a.completed || b.completed,
        bestWpm: Math.max(a.bestWpm, b.bestWpm),
        bestAccuracy: Math.max(a.bestAccuracy, b.bestAccuracy),
        attempts: Math.max(a.attempts, b.attempts),
        lastAttemptAt: aTime >= bTime ? a.lastAttemptAt : b.lastAttemptAt,
      };
    }
  }

  const primaryIsUntouched =
    Object.keys(primary.lessons).length === 0 &&
    !primary.freeMode &&
    primary.currentLessonId === 1;
  const secondaryHasProgress =
    Object.keys(secondary.lessons).length > 0 ||
    secondary.freeMode ||
    secondary.currentLessonId > 1;

  return {
    lessons: mergedLessons,
    freeMode: primary.freeMode || secondary.freeMode,
    currentLessonId:
      primaryIsUntouched && secondaryHasProgress
        ? clampInt(secondary.currentLessonId, 1, 12, 1)
        : clampInt(primary.currentLessonId || secondary.currentLessonId, 1, 12, 1),
  };
}

export function recordLessonAttempt(
  state: TutorialProgressState,
  attempt: {
    lessonId: number;
    wpm: number;
    accuracy: number;
    minAccuracy?: number;
    nowIso?: string;
  }
): {
  nextState: TutorialProgressState;
  passed: boolean;
  firstCompletion: boolean;
} {
  const lessonId = clampInt(attempt.lessonId, 1, 12, 1);
  const minAcc = attempt.minAccuracy ?? LESSON_MIN_ACCURACY;
  const safeWpm = clampInt(attempt.wpm, 0, 350, 0);
  const safeAccuracy = clampInt(attempt.accuracy, 0, 100, 0);
  const passed = safeAccuracy >= minAcc;

  const existing = state.lessons[lessonId];
  const wasCompleted = Boolean(existing?.completed);
  const nowIso = attempt.nowIso ?? new Date().toISOString();

  const updatedRecord: LessonProgressRecord = {
    lessonId,
    completed: wasCompleted || passed,
    bestWpm: Math.max(existing?.bestWpm ?? 0, passed ? safeWpm : existing?.bestWpm ?? 0),
    bestAccuracy: Math.max(existing?.bestAccuracy ?? 0, safeAccuracy),
    attempts: (existing?.attempts ?? 0) + 1,
    lastAttemptAt: nowIso,
  };

  return {
    nextState: {
      ...state,
      currentLessonId: lessonId,
      lessons: {
        ...state.lessons,
        [lessonId]: updatedRecord,
      },
    },
    passed,
    firstCompletion: !wasCompleted && passed,
  };
}

export function isLessonUnlocked(
  state: TutorialProgressState,
  lessonId: number
): boolean {
  if (lessonId <= 1 || state.freeMode) return true;
  if (state.lessons[lessonId]?.completed) return true;
  return Boolean(state.lessons[lessonId - 1]?.completed);
}

export function getNextUnlockedLessonId(state: TutorialProgressState): number {
  for (const def of TUTORIAL_LESSONS) {
    if (!state.lessons[def.id]?.completed) {
      return def.id;
    }
  }
  return TUTORIAL_LESSONS[TUTORIAL_LESSONS.length - 1].id;
}

export function loadLocalTutorialProgress(): TutorialProgressState {
  if (typeof window === "undefined") {
    return createEmptyTutorialProgress();
  }
  try {
    const raw = window.localStorage.getItem(TUTORIAL_PROGRESS_STORAGE_KEY);
    if (!raw) return createEmptyTutorialProgress();
    return sanitizeTutorialProgress(JSON.parse(raw));
  } catch {
    return createEmptyTutorialProgress();
  }
}

export function saveLocalTutorialProgress(state: TutorialProgressState): void {
  if (typeof window === "undefined") return;
  try {
    const sanitized = sanitizeTutorialProgress(state);
    window.localStorage.setItem(
      TUTORIAL_PROGRESS_STORAGE_KEY,
      JSON.stringify(sanitized)
    );
  } catch {
    // Ignore storage quota or private browsing failures
  }
}

export interface TutorialProgressDatabaseClient {
  user: {
    findUnique: (args: {
      where: { id: string };
      select: { preferencesJson: true };
    }) => Promise<{ preferencesJson: unknown } | null>;
    update: (args: {
      where: { id: string };
      data: { preferencesJson: object };
      select: { preferencesJson: true };
    }) => Promise<{ preferencesJson: unknown }>;
  };
}

export function extractTutorialProgressFromPreferences(
  preferencesJson: unknown
): TutorialProgressState {
  if (
    !preferencesJson ||
    typeof preferencesJson !== "object" ||
    Array.isArray(preferencesJson)
  ) {
    return createEmptyTutorialProgress();
  }
  const prefs = preferencesJson as Record<string, unknown>;
  return sanitizeTutorialProgress(prefs.tutorialProgress);
}

export async function getUserTutorialProgress(
  db: TutorialProgressDatabaseClient,
  userId: string
): Promise<TutorialProgressState | null> {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { preferencesJson: true },
  });
  if (!user) return null;
  return extractTutorialProgressFromPreferences(user.preferencesJson);
}

export async function saveUserTutorialProgress(
  db: TutorialProgressDatabaseClient,
  userId: string,
  incoming: TutorialProgressState
): Promise<TutorialProgressState | null> {
  const user = await db.user.findUnique({
    where: { id: userId },
    select: { preferencesJson: true },
  });
  if (!user) return null;

  const existingPrefs =
    user.preferencesJson &&
    typeof user.preferencesJson === "object" &&
    !Array.isArray(user.preferencesJson)
      ? (user.preferencesJson as Record<string, unknown>)
      : {};

  const serverProgress = extractTutorialProgressFromPreferences(existingPrefs);
  const sanitizedIncoming = sanitizeTutorialProgress(incoming);
  const merged = mergeTutorialProgress(sanitizedIncoming, serverProgress);

  await db.user.update({
    where: { id: userId },
    data: {
      preferencesJson: {
        ...existingPrefs,
        tutorialProgress: merged,
      },
    },
    select: { preferencesJson: true },
  });

  return merged;
}

export function loadLocalTutorialStrictMode(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(TUTORIAL_STRICT_MODE_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

export function saveLocalTutorialStrictMode(enabled: boolean): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      TUTORIAL_STRICT_MODE_STORAGE_KEY,
      enabled ? "true" : "false"
    );
  } catch {
    // Ignore storage quota or private browsing failures
  }
}

export interface PerLessonHistoryRow {
  lessonId: number;
  title: string;
  shortTitle: string;
  focusLabel: string;
  completed: boolean;
  unlocked: boolean;
  bestWpm: number;
  bestAccuracy: number;
  attempts: number;
  lastAttemptAt: string | null;
}

export function buildPerLessonHistoryRows(
  state: TutorialProgressState
): PerLessonHistoryRow[] {
  return TUTORIAL_LESSONS.map((lesson) => {
    const rec = state.lessons[lesson.id];
    const unlocked = isLessonUnlocked(state, lesson.id);
    const focusLabel =
      lesson.kind === "keys"
        ? lesson.focusChars.join(" ")
        : lesson.id === 12
          ? "a – z"
          : `${lesson.wordLetterChars.slice(0, 6).join(" ")}${
              lesson.wordLetterChars.length > 6 ? " …" : ""
            }`;

    return {
      lessonId: lesson.id,
      title: lesson.title,
      shortTitle: lesson.shortTitle,
      focusLabel,
      completed: Boolean(rec?.completed),
      unlocked,
      bestWpm: rec?.bestWpm ?? 0,
      bestAccuracy: rec?.bestAccuracy ?? 0,
      attempts: rec?.attempts ?? 0,
      lastAttemptAt:
        rec && rec.attempts > 0 && rec.lastAttemptAt !== new Date(0).toISOString()
          ? rec.lastAttemptAt
          : null,
    };
  });
}
