import { ImageResponse } from "next/og";

export const alt = "typcore — minimalist typing test";
export const size = {
  width: 1200,
  height: 630,
};
export const contentType = "image/png";

export default function OpenGraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#323437",
          color: "#d1d0c5",
          padding: "64px 72px",
          fontFamily: "monospace",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "18px" }}>
          <div
            style={{
              width: "18px",
              height: "42px",
              borderRadius: "6px",
              backgroundColor: "#e2b714",
            }}
          />
          <span
            style={{
              fontSize: "44px",
              fontWeight: 700,
              color: "#d1d0c5",
              letterSpacing: "-0.02em",
            }}
          >
            typcore
          </span>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
          <div
            style={{
              fontSize: "64px",
              fontWeight: 700,
              lineHeight: 1.1,
              color: "#e2b714",
            }}
          >
            minimalist typing test
          </div>
          <div
            style={{
              fontSize: "28px",
              color: "#646669",
              lineHeight: 1.4,
            }}
          >
            drift-free telemetry · smooth caret · custom themes · verified leaderboards
          </div>
        </div>

        <div
          style={{
            display: "flex",
            gap: "32px",
            fontSize: "22px",
            color: "#d1d0c5",
          }}
        >
          <span>15s / 30s / 60s</span>
          <span style={{ color: "#646669" }}>•</span>
          <span>quote &amp; custom code</span>
          <span style={{ color: "#646669" }}>•</span>
          <span>wpm analytics</span>
        </div>
      </div>
    ),
    { ...size }
  );
}
