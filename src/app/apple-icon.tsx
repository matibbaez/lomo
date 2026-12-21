import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          background: "#111110",
          display: "flex",
          alignItems: "flex-end",
          justifyContent: "center",
          gap: 10,
          paddingBottom: 46,
        }}
      >
        <div style={{ width: 18, height: 66, background: "#F2EFE9" }} />
        <div style={{ width: 18, height: 88, background: "#F2EFE9" }} />
        <div style={{ width: 18, height: 76, background: "#D96B43" }} />
        <div style={{ width: 18, height: 60, background: "#F2EFE9" }} />
      </div>
    ),
    size,
  );
}
