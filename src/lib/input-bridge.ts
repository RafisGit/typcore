import type { KeyInputAction } from "./typing-engine.ts";

export const HIDDEN_INPUT_SENTINEL = "_";
export const MAX_MOBILE_BATCH_CHARS = 64;

export function keyboardEventToAction(e: {
  key: string;
  ctrlKey: boolean;
  altKey: boolean;
  metaKey: boolean;
  isComposing?: boolean;
  hasAltGraph: boolean;
}): KeyInputAction | null {
  if (e.isComposing || e.key === "Process") return null;

  if (e.key === "Backspace") {
    return {
      type: "backspace",
      wholeWord: e.ctrlKey || e.altKey,
    };
  }

  if (e.key === " ") {
    return { type: "space" };
  }

  const isPrintable =
    e.key.length === 1 &&
    !e.ctrlKey &&
    !e.metaKey &&
    (!e.altKey || e.hasAltGraph);

  return isPrintable ? { type: "char", char: e.key } : null;
}

/**
 * Removes the non-empty hidden-input sentinel character(s) inserted to keep
 * mobile virtual keyboards (Android Gboard / iOS) capable of emitting Backspace,
 * falling back cleanly to composition data when sentinel was overwritten.
 */
export function extractCommittedInputText(
  rawValue: string,
  sentinel = HIDDEN_INPUT_SENTINEL,
  fallbackData?: string | null
): string {
  if (rawValue === sentinel) return "";
  let cleaned = rawValue;
  if (sentinel) {
    if (cleaned.startsWith(sentinel)) {
      cleaned = cleaned.slice(sentinel.length);
    } else if (cleaned.endsWith(sentinel)) {
      cleaned = cleaned.slice(0, -sentinel.length);
    } else if (cleaned.includes(sentinel)) {
      cleaned = cleaned.split(sentinel).join("");
    }
  }
  return cleaned || fallbackData || "";
}

export function shouldDeferInputForComposition(
  isComposingState: boolean,
  eventIsComposing: boolean,
  inputType: string
): boolean {
  return (
    isComposingState ||
    eventIsComposing ||
    inputType === "insertCompositionText"
  );
}

export type BeforeInputDirective =
  | "block_paste"
  | "backspace_char"
  | "backspace_word"
  | "allow";

export function classifyBeforeInput(
  inputType: string,
  isComposing: boolean
): BeforeInputDirective {
  if (inputType === "insertFromPaste" || inputType === "insertFromDrop") {
    return "block_paste";
  }
  if (!isComposing) {
    if (inputType === "deleteWordBackward") return "backspace_word";
    if (inputType === "deleteContentBackward") return "backspace_char";
  }
  return "allow";
}

export type InputChangeDirective =
  | { kind: "defer" }
  | { kind: "ignore" }
  | { kind: "backspace"; wholeWord: boolean }
  | { kind: "commit"; text: string };

export function classifyInputChange(params: {
  rawValue: string;
  inputType: string;
  isComposingState: boolean;
  eventIsComposing: boolean;
  fallbackData?: string | null;
  sentinel?: string;
}): InputChangeDirective {
  const {
    rawValue,
    inputType,
    isComposingState,
    eventIsComposing,
    fallbackData,
    sentinel = HIDDEN_INPUT_SENTINEL,
  } = params;

  if (
    shouldDeferInputForComposition(isComposingState, eventIsComposing, inputType)
  ) {
    return { kind: "defer" };
  }

  if (inputType === "insertFromPaste" || inputType === "insertFromDrop") {
    return { kind: "ignore" };
  }

  if (
    inputType === "deleteContentBackward" ||
    inputType === "deleteWordBackward" ||
    rawValue === ""
  ) {
    return {
      kind: "backspace",
      wholeWord: inputType === "deleteWordBackward",
    };
  }

  const text = extractCommittedInputText(rawValue, sentinel, fallbackData);
  if (!text || text.length > MAX_MOBILE_BATCH_CHARS) {
    return { kind: "ignore" };
  }

  return { kind: "commit", text };
}
