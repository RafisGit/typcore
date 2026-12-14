export type AdPlacement = "home-bottom" | "results-bottom";

export const HIDE_ADS_WHILE_TYPING_STORAGE_KEY =
  "typcore-hide-ads-while-typing";

export const DEFAULT_SPONSOR_URL = "https://afktheory.com";

export interface SponsorBannerSpec {
  src: string;
  width: number;
  height: number;
  alt: string;
  label: string;
}

export const SPONSOR_BANNERS: Readonly<Record<AdPlacement, SponsorBannerSpec>> =
  {
    "home-bottom": {
      src: "/ads/afk-theory-home.jpg",
      width: 1024,
      height: 128,
      alt: "AFK Theory Drop Shoulder Collection — Pause The Game. Keep Your Style.",
      label: "Sponsor",
    },
    "results-bottom": {
      src: "/ads/afk-theory-results.jpg",
      width: 1024,
      height: 128,
      alt: "AFK Theory Drop Shoulder Tees & Hoodies — Worn Offline.",
      label: "Sponsor",
    },
  };

export interface AdsEnvConfig {
  enableAds?: string;
  sponsorUrl?: string;
  adsenseClientId?: string;
  homeBottomSlotId?: string;
  resultsBottomSlotId?: string;
}

export type AdSlotRenderMode = "disabled" | "sponsor" | "adsense";

export interface ResolvedAdSlotState {
  enabled: boolean;
  mode: AdSlotRenderMode;
  placement: AdPlacement;
  targetUrl: string;
  banner: SponsorBannerSpec;
  clientId: string | null;
  slotId: string | null;
  isSuppressed: boolean;
}

const VALID_CLIENT_ID_RE = /^ca-pub-\d{8,24}$/;
const VALID_SLOT_ID_RE = /^\d{6,20}$/;
const adPrefListeners = new Set<() => void>();

/**
 * Built-in AFK Theory sponsor banners are active unless explicitly turned off
 * via NEXT_PUBLIC_ENABLE_ADS="false" or "0".
 */
export function isAdsEnabledFlag(value: string | undefined): boolean {
  if (typeof value !== "string") return true;
  const normalized = value.trim().toLowerCase();
  if (!normalized) return true;
  return normalized !== "false" && normalized !== "0" && normalized !== "off";
}

export function sanitizeSponsorUrl(value: string | undefined): string {
  if (typeof value !== "string") return DEFAULT_SPONSOR_URL;
  const trimmed = value.trim();
  if (!trimmed) return DEFAULT_SPONSOR_URL;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.toString();
    }
    return DEFAULT_SPONSOR_URL;
  } catch {
    return DEFAULT_SPONSOR_URL;
  }
}

export function sanitizeAdSenseClientId(
  value: string | undefined
): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return VALID_CLIENT_ID_RE.test(trimmed) ? trimmed : null;
}

export function sanitizeAdSlotId(value: string | undefined): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return VALID_SLOT_ID_RE.test(trimmed) ? trimmed : null;
}

/**
 * Reads static NEXT_PUBLIC_ env vars directly so Next.js/Turbopack inlines them
 * cleanly into client bundles while letting unit tests pass deterministic overrides.
 */
export function readPublicAdsEnvConfig(
  overrides?: AdsEnvConfig
): Required<AdsEnvConfig> {
  return {
    enableAds:
      overrides?.enableAds ?? process.env.NEXT_PUBLIC_ENABLE_ADS ?? "",
    sponsorUrl:
      overrides?.sponsorUrl ?? process.env.NEXT_PUBLIC_SPONSOR_URL ?? "",
    adsenseClientId:
      overrides?.adsenseClientId ??
      process.env.NEXT_PUBLIC_ADSENSE_CLIENT_ID ??
      "",
    homeBottomSlotId:
      overrides?.homeBottomSlotId ??
      process.env.NEXT_PUBLIC_AD_SLOT_HOME_BOTTOM ??
      "",
    resultsBottomSlotId:
      overrides?.resultsBottomSlotId ??
      process.env.NEXT_PUBLIC_AD_SLOT_RESULTS_BOTTOM ??
      "",
  };
}

export function resolveAdSlotState(params: {
  placement: AdPlacement;
  isTypingActive: boolean;
  hideWhileTyping: boolean;
  env?: AdsEnvConfig;
}): ResolvedAdSlotState {
  const cfg = readPublicAdsEnvConfig(params.env);
  const enabled = isAdsEnabledFlag(cfg.enableAds);
  const targetUrl = sanitizeSponsorUrl(cfg.sponsorUrl);
  const banner = SPONSOR_BANNERS[params.placement];
  const clientId = sanitizeAdSenseClientId(cfg.adsenseClientId);
  const rawSlotId =
    params.placement === "home-bottom"
      ? cfg.homeBottomSlotId
      : cfg.resultsBottomSlotId;
  const slotId = sanitizeAdSlotId(rawSlotId);

  if (!enabled) {
    return {
      enabled: false,
      mode: "disabled",
      placement: params.placement,
      targetUrl,
      banner,
      clientId: null,
      slotId: null,
      isSuppressed: false,
    };
  }

  const isSuppressed =
    params.placement === "home-bottom" &&
    params.isTypingActive &&
    params.hideWhileTyping;

  return {
    enabled: true,
    mode: clientId && slotId ? "adsense" : "sponsor",
    placement: params.placement,
    targetUrl,
    banner,
    clientId,
    slotId,
    isSuppressed,
  };
}

export function getAdPlacementDimensions(placement: AdPlacement): {
  placement: AdPlacement;
  desktopLabel: string;
  mobileLabel: string;
  containerClassName: string;
} {
  return {
    placement,
    desktopLabel: "728×90",
    mobileLabel: "320×50",
    containerClassName:
      "mx-auto w-full max-w-[728px] min-h-[50px] sm:min-h-[90px]",
  };
}

export function getServerHideAdsWhileTyping(): boolean {
  return true;
}

export function readHideAdsWhileTyping(): boolean {
  if (typeof window === "undefined") return true;
  try {
    const raw = window.localStorage.getItem(HIDE_ADS_WHILE_TYPING_STORAGE_KEY);
    if (raw === "false" || raw === "0") return false;
    return true;
  } catch {
    return true;
  }
}

export function writeHideAdsWhileTyping(hide: boolean): boolean {
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(
        HIDE_ADS_WHILE_TYPING_STORAGE_KEY,
        hide ? "true" : "false"
      );
    } catch {
      // Ignore storage errors in restricted environments
    }
  }
  for (const listener of adPrefListeners) {
    listener();
  }
  return hide;
}

export function subscribeHideAdsWhileTyping(callback: () => void): () => void {
  adPrefListeners.add(callback);
  if (typeof window === "undefined") {
    return () => {
      adPrefListeners.delete(callback);
    };
  }
  const onStorage = (e: StorageEvent) => {
    if (e.key === HIDE_ADS_WHILE_TYPING_STORAGE_KEY) {
      callback();
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    adPrefListeners.delete(callback);
    window.removeEventListener("storage", onStorage);
  };
}
