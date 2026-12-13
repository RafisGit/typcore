import type { TestResult } from "./typing-engine";

interface ThemeColors {
  bg: string;
  subAlt: string;
  main: string;
  sub: string;
  text: string;
  error: string;
}

function readActiveThemeColors(): ThemeColors {
  const fallback: ThemeColors = {
    bg: "#1e1e24",
    subAlt: "#2c2b30",
    main: "#e2b714",
    sub: "#646669",
    text: "#d1d0c5",
    error: "#ca4754",
  };
  if (typeof window === "undefined") return fallback;

  const styles = getComputedStyle(document.documentElement);
  const pick = (name: string, def: string) =>
    styles.getPropertyValue(name).trim() || def;

  return {
    bg: pick("--bg-main", fallback.bg),
    subAlt: pick("--bg-card", fallback.subAlt),
    main: pick("--color-accent", fallback.main),
    sub: pick("--color-text-untyped", fallback.sub),
    text: pick("--color-text-active", fallback.text),
    error: pick("--color-error", fallback.error),
  };
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.closePath();
}

function formatModeText(result: TestResult): string {
  const { config } = result;
  if (config.mode === "time") return `time ${config.timeSeconds}s`;
  if (config.mode === "words") return `words ${config.wordCount}`;
  if (config.mode === "quote") return `quote (${config.quoteLength})`;
  return "custom text";
}

export async function renderResultShareCardBlob(
  result: TestResult
): Promise<Blob> {
  const width = 1200;
  const height = 630;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas 2D context is unavailable.");
  }

  const c = readActiveThemeColors();

  // Background
  ctx.fillStyle = c.bg;
  ctx.fillRect(0, 0, width, height);

  // Inner card container
  drawRoundedRect(ctx, 48, 48, width - 96, height - 96, 28);
  ctx.fillStyle = c.subAlt;
  ctx.fill();
  ctx.save();
  ctx.globalAlpha = 0.1;
  ctx.lineWidth = 2;
  ctx.strokeStyle = c.text;
  ctx.stroke();
  ctx.restore();

  // Brand header
  ctx.fillStyle = c.main;
  ctx.font = "700 32px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText("typcore", 96, 118);

  ctx.fillStyle = c.sub;
  ctx.font = "500 22px ui-monospace, SFMono-Regular, Menlo, monospace";
  const modeStr = `${formatModeText(result)} · ${result.elapsedSeconds.toFixed(1)}s`;
  const modeWidth = ctx.measureText(modeStr).width;
  ctx.fillText(modeStr, width - 96 - modeWidth, 116);

  // Hero WPM & Accuracy
  ctx.fillStyle = c.sub;
  ctx.font = "500 22px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText("wpm", 96, 198);
  ctx.fillStyle = c.main;
  ctx.font = "700 108px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText(String(result.netWpm), 96, 294);

  ctx.fillStyle = c.sub;
  ctx.font = "500 22px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText("accuracy", 96, 356);
  ctx.fillStyle = c.main;
  ctx.font = "700 72px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.fillText(`${result.accuracy}%`, 96, 424);

  // Sparkline telemetry plot on right side
  const plotX = 390;
  const plotY = 175;
  const plotW = 710;
  const plotH = 240;

  drawRoundedRect(ctx, plotX, plotY, plotW, plotH, 16);
  ctx.fillStyle = c.bg;
  ctx.fill();

  const points = result.telemetry;
  if (points.length >= 1) {
    const maxWpm = Math.max(
      20,
      ...points.map((p) => Math.max(p.wpm, p.rawWpm))
    );
    const padX = 28;
    const padY = 26;
    const innerW = plotW - padX * 2;
    const innerH = plotH - padY * 2;

    const getX = (idx: number) =>
      points.length === 1
        ? plotX + plotW / 2
        : plotX + padX + (idx / (points.length - 1)) * innerW;
    const getY = (val: number) =>
      plotY + padY + innerH - (val / maxWpm) * innerH;

    // Subtle horizontal gridlines adapted to light and dark themes
    ctx.save();
    ctx.globalAlpha = 0.08;
    ctx.strokeStyle = c.text;
    ctx.lineWidth = 1;
    for (let g = 0; g <= 3; g++) {
      const gy = plotY + padY + (g / 3) * innerH;
      ctx.beginPath();
      ctx.moveTo(plotX + padX, gy);
      ctx.lineTo(plotX + plotW - padX, gy);
      ctx.stroke();
    }
    ctx.restore();

    // Raw WPM dashed curve
    if (points.length >= 2) {
      ctx.save();
      ctx.setLineDash([8, 6]);
      ctx.strokeStyle = c.sub;
      ctx.lineWidth = 3;
      ctx.beginPath();
      points.forEach((p, idx) => {
        const px = getX(idx);
        const py = getY(p.rawWpm);
        if (idx === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      });
      ctx.stroke();
      ctx.restore();
    }

    // Net WPM primary curve
    ctx.strokeStyle = c.main;
    ctx.lineWidth = 4;
    ctx.beginPath();
    points.forEach((p, idx) => {
      const px = getX(idx);
      const py = getY(p.wpm);
      if (idx === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    });
    if (points.length === 1) {
      ctx.arc(getX(0), getY(points[0].wpm), 5, 0, Math.PI * 2);
      ctx.fillStyle = c.main;
      ctx.fill();
    } else {
      ctx.stroke();
    }

    // Error X markers
    ctx.strokeStyle = c.error;
    ctx.lineWidth = 3;
    points.forEach((p, idx) => {
      if (p.errorsCount <= 0) return;
      const px = getX(idx);
      const py = getY(p.wpm);
      ctx.beginPath();
      ctx.moveTo(px - 6, py - 6);
      ctx.lineTo(px + 6, py + 6);
      ctx.moveTo(px + 6, py - 6);
      ctx.lineTo(px - 6, py + 6);
      ctx.stroke();
    });
  }

  // Secondary bottom metrics strip
  const footerY = 492;
  const drawStat = (label: string, val: string, x: number) => {
    ctx.fillStyle = c.sub;
    ctx.font = "500 18px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(label, x, footerY);
    ctx.fillStyle = c.text;
    ctx.font = "700 32px ui-monospace, SFMono-Regular, Menlo, monospace";
    ctx.fillText(val, x, footerY + 40);
  };

  drawStat("raw wpm", String(result.rawWpm), 96);
  drawStat("consistency", `${result.consistency}%`, 250);
  const { correct, incorrect, extra, missed } = result.characters;
  const charValue = `${correct}/${incorrect}/${extra}/${missed}`;
  drawStat("characters (c/i/e/m)", charValue, 455);

  if (result.quoteAuthor) {
    ctx.fillStyle = c.sub;
    ctx.font = "500 18px ui-monospace, SFMono-Regular, Menlo, monospace";
    const charsRightEdge = 455 + Math.max(220, ctx.measureText(charValue).width);
    const maxAuthorWidth = Math.max(120, width - 96 - (charsRightEdge + 36));
    let attr = `— ${result.quoteAuthor}`;
    if (ctx.measureText(attr).width > maxAuthorWidth) {
      while (attr.length > 4 && ctx.measureText(`${attr}...`).width > maxAuthorWidth) {
        attr = attr.slice(0, -1);
      }
      attr = `${attr}...`;
    }
    const w = ctx.measureText(attr).width;
    ctx.fillText(attr, width - 96 - w, footerY + 40);
  }

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error("Failed to encode share card PNG."));
        return;
      }
      resolve(blob);
    }, "image/png");
  });
}
