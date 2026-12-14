import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import * as adsLib from "../ads.ts";

function renderAdSlotToHtml(props: {
  placement: adsLib.AdPlacement;
  isTypingActive?: boolean;
  envOverride?: adsLib.AdsEnvConfig;
  className?: string;
}): string {
  const cjsRequire = createRequire(import.meta.url);
  const ts = cjsRequire("typescript") as typeof import("typescript");
  const React = cjsRequire("react") as typeof import("react");
  const { renderToStaticMarkup } = cjsRequire(
    "react-dom/server"
  ) as typeof import("react-dom/server");

  const sourcePath = path.resolve(process.cwd(), "src/components/AdSlot.tsx");
  const sourceText = fs.readFileSync(sourcePath, "utf8");
  const transpiled = ts.transpileModule(sourceText, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true,
    },
  });

  const moduleObj: { exports: Record<string, unknown> } = { exports: {} };
  const customRequire = (specifier: string) => {
    if (specifier === "react") return React;
    if (specifier === "react/jsx-runtime") {
      return cjsRequire("react/jsx-runtime");
    }
    if (specifier === "next/image") {
      return {
        __esModule: true,
        default: ({
          src,
          alt,
          width,
          height,
          loading,
          className,
          "data-testid": testId,
        }: {
          src: string;
          alt: string;
          width?: number;
          height?: number;
          loading?: "eager" | "lazy";
          className?: string;
          "data-testid"?: string;
        }) =>
          React.createElement("img", {
            src,
            alt,
            width,
            height,
            loading,
            className,
            "data-testid": testId,
          }),
      };
    }
    if (specifier === "next/script") {
      return {
        __esModule: true,
        default: ({
          id,
          src,
          strategy,
          crossOrigin,
        }: {
          id?: string;
          src?: string;
          strategy?: string;
          crossOrigin?: string;
        }) =>
          React.createElement("script", {
            id,
            src,
            "data-strategy": strategy,
            crossOrigin,
          }),
      };
    }
    if (specifier === "@/lib/ads") return adsLib;
    return cjsRequire(specifier);
  };

  const runner = new Function(
    "exports",
    "require",
    "module",
    transpiled.outputText
  );
  runner(moduleObj.exports, customRequire, moduleObj);

  const AdSlot = moduleObj.exports.AdSlot as React.ComponentType<typeof props>;
  return renderToStaticMarkup(React.createElement(AdSlot, props));
}

describe("CLS-safe AdSlot config and AFK Theory sponsor banners", () => {
  it("keeps both AFK Theory banner files in public/ads and validates env flags, URLs, and preferences", () => {
    for (const placement of ["home-bottom", "results-bottom"] as const) {
      const spec = adsLib.SPONSOR_BANNERS[placement];
      assert.equal(spec.width, 1024);
      assert.equal(spec.height, 128);
      const diskPath = path.resolve(
        process.cwd(),
        "public",
        spec.src.replace(/^\/+/, "")
      );
      const stat = fs.statSync(diskPath);
      assert.ok(stat.isFile() && stat.size > 10_000);
    }

    assert.equal(adsLib.isAdsEnabledFlag(undefined), true);
    assert.equal(adsLib.isAdsEnabledFlag(""), true);
    assert.equal(adsLib.isAdsEnabledFlag("true"), true);
    assert.equal(adsLib.isAdsEnabledFlag("false"), false);
    assert.equal(adsLib.isAdsEnabledFlag("0"), false);
    assert.equal(adsLib.isAdsEnabledFlag("off"), false);

    assert.equal(adsLib.sanitizeSponsorUrl(undefined), "https://afktheory.com");
    assert.equal(
      adsLib.sanitizeSponsorUrl("javascript:alert(1)"),
      "https://afktheory.com"
    );
    assert.equal(
      adsLib.sanitizeSponsorUrl("https://afktheory.com/drop-shoulder"),
      "https://afktheory.com/drop-shoulder"
    );

    assert.equal(
      adsLib.sanitizeAdSenseClientId("ca-pub-1234567890123456"),
      "ca-pub-1234567890123456"
    );
    assert.equal(adsLib.sanitizeAdSenseClientId("ca-pub-bad"), null);
    assert.equal(adsLib.sanitizeAdSlotId("9876543210"), "9876543210");
    assert.equal(adsLib.sanitizeAdSlotId("slot-bad"), null);

    const disabledState = adsLib.resolveAdSlotState({
      placement: "home-bottom",
      isTypingActive: false,
      hideWhileTyping: true,
      env: { enableAds: "false" },
    });
    assert.equal(disabledState.enabled, false);
    assert.equal(disabledState.mode, "disabled");

    const activeHomeSuppressed = adsLib.resolveAdSlotState({
      placement: "home-bottom",
      isTypingActive: true,
      hideWhileTyping: true,
      env: {},
    });
    assert.equal(activeHomeSuppressed.enabled, true);
    assert.equal(activeHomeSuppressed.mode, "sponsor");
    assert.equal(
      activeHomeSuppressed.banner.src,
      "/ads/afk-theory-home.jpg"
    );
    assert.equal(activeHomeSuppressed.isSuppressed, true);

    const activeHomeVisibleWhenOptedOut = adsLib.resolveAdSlotState({
      placement: "home-bottom",
      isTypingActive: true,
      hideWhileTyping: false,
      env: {},
    });
    assert.equal(activeHomeVisibleWhenOptedOut.isSuppressed, false);

    const resultsSponsor = adsLib.resolveAdSlotState({
      placement: "results-bottom",
      isTypingActive: false,
      hideWhileTyping: true,
      env: {},
    });
    assert.equal(resultsSponsor.mode, "sponsor");
    assert.equal(
      resultsSponsor.banner.src,
      "/ads/afk-theory-results.jpg"
    );
    assert.equal(resultsSponsor.isSuppressed, false);

    const resultsAdsense = adsLib.resolveAdSlotState({
      placement: "results-bottom",
      isTypingActive: true,
      hideWhileTyping: true,
      env: {
        enableAds: "true",
        adsenseClientId: "ca-pub-1234567890123456",
        resultsBottomSlotId: "4444555566",
      },
    });
    assert.equal(resultsAdsense.mode, "adsense");
    assert.equal(resultsAdsense.isSuppressed, false);

    assert.equal(adsLib.readHideAdsWhileTyping(), true);
    const store = new Map<string, string>();
    const prevWindow = (globalThis as { window?: unknown }).window;
    (globalThis as { window?: unknown }).window = {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => {
          store.set(k, v);
        },
      },
    };
    try {
      assert.equal(adsLib.readHideAdsWhileTyping(), true);
      adsLib.writeHideAdsWhileTyping(false);
      assert.equal(adsLib.readHideAdsWhileTyping(), false);
      adsLib.writeHideAdsWhileTyping(true);
      assert.equal(adsLib.readHideAdsWhileTyping(), true);
    } finally {
      if (prevWindow === undefined) {
        delete (globalThis as { window?: unknown }).window;
      } else {
        (globalThis as { window?: unknown }).window = prevWindow;
      }
    }
  });

  it("renders home/results AFK Theory banners cleanly, suppresses home during active typing, and honors disable flag", () => {
    const disabledHtml = renderAdSlotToHtml({
      placement: "home-bottom",
      isTypingActive: false,
      envOverride: { enableAds: "false" },
    });
    assert.equal(disabledHtml, "");

    const idleHomeHtml = renderAdSlotToHtml({
      placement: "home-bottom",
      isTypingActive: false,
      envOverride: {},
    });
    assert.match(idleHomeHtml, /data-testid="ad-slot-home-bottom"/);
    assert.match(idleHomeHtml, /data-ad-mode="sponsor"/);
    assert.match(idleHomeHtml, /data-ad-suppressed="false"/);
    assert.match(idleHomeHtml, /Sponsor · AFK Theory/);
    assert.match(idleHomeHtml, /href="https:\/\/afktheory\.com"/);
    assert.match(idleHomeHtml, /rel="noopener noreferrer sponsored"/);
    assert.match(idleHomeHtml, /src="\/ads\/afk-theory-home\.jpg"/);
    assert.match(idleHomeHtml, /width="1024"/);
    assert.match(idleHomeHtml, /height="128"/);
    assert.match(idleHomeHtml, /loading="eager"/);
    assert.match(idleHomeHtml, /max-w-\[728px\]/);
    assert.match(idleHomeHtml, /min-h-\[50px\]/);
    assert.match(idleHomeHtml, /sm:min-h-\[90px\]/);
    assert.match(idleHomeHtml, /tabindex="-1"/);
    assert.match(idleHomeHtml, /data-testid="ad-zen-toggle"/);
    assert.match(idleHomeHtml, /opacity-100/);

    const activeHomeSuppressed = renderAdSlotToHtml({
      placement: "home-bottom",
      isTypingActive: true,
      envOverride: {},
    });
    assert.match(activeHomeSuppressed, /data-ad-suppressed="true"/);
    assert.match(activeHomeSuppressed, /aria-hidden="true"/);
    assert.match(activeHomeSuppressed, /pointer-events-none/);
    assert.match(activeHomeSuppressed, /opacity-0/);
    // Preserves CLS dimensions even while visually suppressed
    assert.match(activeHomeSuppressed, /max-w-\[728px\]/);
    assert.match(activeHomeSuppressed, /sm:min-h-\[90px\]/);
    assert.match(activeHomeSuppressed, /disabled=""/);

    const resultsHtml = renderAdSlotToHtml({
      placement: "results-bottom",
      isTypingActive: false,
      envOverride: { sponsorUrl: "https://afktheory.com/collections/all" },
    });
    assert.match(resultsHtml, /data-testid="ad-slot-results-bottom"/);
    assert.match(resultsHtml, /data-ad-mode="sponsor"/);
    assert.match(resultsHtml, /src="\/ads\/afk-theory-results\.jpg"/);
    assert.match(resultsHtml, /loading="lazy"/);
    assert.match(resultsHtml, /href="https:\/\/afktheory\.com\/collections\/all"/);
    assert.doesNotMatch(resultsHtml, /data-testid="ad-zen-toggle"/);

    const adsenseHtml = renderAdSlotToHtml({
      placement: "results-bottom",
      isTypingActive: false,
      envOverride: {
        enableAds: "true",
        adsenseClientId: "ca-pub-1234567890123456",
        resultsBottomSlotId: "4444555566",
      },
    });
    assert.match(adsenseHtml, /data-ad-mode="adsense"/);
    assert.match(adsenseHtml, /Sponsored/);
    assert.doesNotMatch(adsenseHtml, /AFK Theory/);
    assert.match(adsenseHtml, /pagead2\.googlesyndication\.com\/pagead\/js\/adsbygoogle\.js\?client=ca-pub-1234567890123456/);
    assert.match(adsenseHtml, /data-strategy="afterInteractive"/);
    assert.match(adsenseHtml, /class="adsbygoogle block w-full"/);
    assert.match(adsenseHtml, /data-ad-client="ca-pub-1234567890123456"/);
    assert.match(adsenseHtml, /data-ad-slot="4444555566"/);
  });
});
