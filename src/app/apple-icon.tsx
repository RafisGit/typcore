import { ImageResponse } from "next/og";

export const size = {
  width: 180,
  height: 180,
};
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          position: "relative",
          background: "linear-gradient(180deg, #1e1e26 0%, #111116 100%)",
        }}
      >
        <div
          style={{
            position: "absolute",
            left: "34px",
            top: "39px",
            width: "84px",
            height: "25px",
            borderRadius: "11px",
            background: "linear-gradient(135deg, #f6d34a 0%, #e2b714 100%)",
          }}
        />
        <div
          style={{
            position: "absolute",
            left: "63px",
            top: "39px",
            width: "26px",
            height: "102px",
            borderRadius: "11px",
            background: "linear-gradient(180deg, #f6d34a 0%, #e2b714 100%)",
          }}
        />
        <div
          style={{
            position: "absolute",
            left: "126px",
            top: "65px",
            width: "20px",
            height: "76px",
            borderRadius: "10px",
            backgroundColor: "#f3f2ea",
          }}
        />
      </div>
    ),
    { ...size }
  );
}
