"use client";

import Image from "next/image";
import Script from "next/script";
import { useEffect, useRef, useSyncExternalStore } from "react";
import {
  getAdPlacementDimensions,
  getServerHideAdsWhileTyping,
  readHideAdsWhileTyping,
  resolveAdSlotState,
  subscribeHideAdsWhileTyping,
  writeHideAdsWhileTyping,
  type AdPlacement,
  type AdsEnvConfig,
} from "@/lib/ads";

interface AdSlotProps {
  placement: AdPlacement;
  isTypingActive?: boolean;
  onFocusRestore?: () => void;
  envOverride?: AdsEnvConfig;
  className?: string;
}

declare global {
  interface Window {
    adsbygoogle?: unknown[];
  }
}

export function AdSlot({
  placement,
  isTypingActive = false,
  onFocusRestore,
  envOverride,
  className = "",
}: AdSlotProps) {
  const insRef = useRef<HTMLModElement | null>(null);
  const pushedKeyRef = useRef<string | null>(null);

  const hideWhileTyping = useSyncExternalStore(
    subscribeHideAdsWhileTyping,
    readHideAdsWhileTyping,
    getServerHideAdsWhileTyping
  );

  const resolved = resolveAdSlotState({
    placement,
    isTypingActive,
    hideWhileTyping,
    env: envOverride,
  });

  useEffect(() => {
    if (
      resolved.mode !== "adsense" ||
      !resolved.clientId ||
      !resolved.slotId
    ) {
      return;
    }

    const pushKey = `${resolved.placement}:${resolved.clientId}:${resolved.slotId}`;
    if (pushedKeyRef.current === pushKey) return;
    if (insRef.current?.dataset.adsbygoogleStatus === "done") return;

    try {
      window.adsbygoogle = window.adsbygoogle || [];
      window.adsbygoogle.push({});
      pushedKeyRef.current = pushKey;
    } catch {
      // Ignore script initialization errors when blocked by extensions or offline
    }
  }, [resolved.clientId, resolved.mode, resolved.placement, resolved.slotId]);

  if (!resolved.enabled) {
    return null;
  }

  const dims = getAdPlacementDimensions(placement);

  return (
    <>
      {resolved.mode === "adsense" && resolved.clientId && (
        <Script
          id="typcore-adsense-sdk"
          src={`https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${encodeURIComponent(
            resolved.clientId
          )}`}
          strategy="afterInteractive"
          crossOrigin="anonymous"
        />
      )}

      <aside
        tabIndex={-1}
        aria-label="Sponsored placement"
        aria-hidden={resolved.isSuppressed ? true : undefined}
        data-testid={`ad-slot-${placement}`}
        data-ad-mode={resolved.mode}
        data-ad-suppressed={resolved.isSuppressed ? "true" : "false"}
        className={`${dims.containerClassName} ${className} relative flex flex-col justify-center rounded-xl border border-theme-border bg-bg-card/85 px-2 py-1.5 transition-[opacity,border-color,background-color] duration-200 ${
          resolved.isSuppressed
            ? "pointer-events-none select-none opacity-0"
            : "opacity-100"
        }`}
      >
        <div className="mb-1 flex items-center justify-between gap-2 px-0.5 font-mono text-[10px] leading-none text-text-untyped">
          <span className="inline-flex items-center gap-1.5 uppercase tracking-wider">
            <span
              aria-hidden="true"
              className="inline-block h-1.5 w-1.5 rounded-full bg-accent/70"
            />
            {resolved.mode === "sponsor"
              ? `${resolved.banner.label} · AFK Theory`
              : "Sponsored"}
          </span>

          {placement === "home-bottom" && (
            <button
              type="button"
              tabIndex={-1}
              disabled={resolved.isSuppressed}
              data-testid="ad-zen-toggle"
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => {
                writeHideAdsWhileTyping(!hideWhileTyping);
                onFocusRestore?.();
              }}
              className="rounded px-1.5 py-0.5 text-[10px] text-text-untyped transition-colors hover:bg-bg-card-alt hover:text-text-active cursor-pointer disabled:pointer-events-none"
            >
              zen hide: {hideWhileTyping ? "on" : "off"}
            </button>
          )}
        </div>

        {resolved.mode === "adsense" && resolved.clientId && resolved.slotId ? (
          <div className="flex min-h-[50px] w-full items-center justify-center overflow-hidden sm:min-h-[90px]">
            <ins
              ref={insRef}
              tabIndex={-1}
              className="adsbygoogle block w-full"
              style={{ display: "block", width: "100%", minHeight: "50px" }}
              data-ad-client={resolved.clientId}
              data-ad-slot={resolved.slotId}
              data-ad-format="horizontal"
              data-full-width-responsive="true"
            />
          </div>
        ) : (
          <a
            href={resolved.targetUrl}
            target="_blank"
            rel="noopener noreferrer sponsored"
            tabIndex={-1}
            aria-label={resolved.banner.alt}
            data-testid={`ad-banner-link-${placement}`}
            onPointerDown={(e) => e.preventDefault()}
            className="flex min-h-[50px] w-full items-center justify-center overflow-hidden rounded-lg border border-theme-border/70 bg-[#111111] transition-opacity hover:opacity-95 sm:min-h-[90px]"
          >
            <Image
              src={resolved.banner.src}
              alt={resolved.banner.alt}
              width={resolved.banner.width}
              height={resolved.banner.height}
              sizes="(max-width: 768px) 100vw, 728px"
              loading={placement === "home-bottom" ? "eager" : "lazy"}
              data-testid={`ad-banner-img-${placement}`}
              className="block h-auto w-full rounded-lg"
            />
          </a>
        )}
      </aside>
    </>
  );
}
