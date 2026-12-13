export interface ViewportScrollInput {
  baseTop: number;
  lineHeight: number;
  lineStep: number;
  activeCaretTop: number;
  prevScrollOffset: number;
}

export interface ViewportScrollResult {
  viewportHeight: number;
  scrollOffset: number;
}

/**
 * Computes the exact 3-line viewport height and row-snapped scroll offset,
 * aligning smoothly across responsive font/breakpoint shifts and wrapped long custom tokens.
 */
export function computeViewportScrollState({
  baseTop,
  lineHeight,
  lineStep,
  activeCaretTop,
  prevScrollOffset,
}: ViewportScrollInput): ViewportScrollResult {
  const safeLineHeight = Math.max(16, Math.round(lineHeight));
  const safeStep = Math.max(safeLineHeight, Math.round(lineStep));
  const viewportHeight = safeLineHeight + safeStep * 2;

  const rowIndex = Math.max(
    0,
    Math.round((activeCaretTop - baseTop) / safeStep)
  );
  if (rowIndex <= 1) {
    return { viewportHeight, scrollOffset: 0 };
  }

  const prevRow = Math.max(0, Math.round(prevScrollOffset / safeStep));
  const relativeRow = rowIndex - prevRow;

  // Keep active typing line centered on row 1 (middle of the 3-line viewport)
  // whenever advancing past row 2, moving back above top, or after breakpoint resize.
  if (relativeRow >= 2 || relativeRow < 0 || Math.abs(relativeRow - 1) > 0) {
    return {
      viewportHeight,
      scrollOffset: Math.max(0, (rowIndex - 1) * safeStep),
    };
  }

  return {
    viewportHeight,
    scrollOffset: prevRow * safeStep,
  };
}
