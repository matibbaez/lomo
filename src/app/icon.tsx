import { ImageResponse } from "next/og";

export const size = { width: 512, height: 512 };
export const contentType = "image/png";

export default function Icon() {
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
          gap: 28,
          paddingBottom: 130,
        }}
      >
        <div style={{ width: 52, height: 190, background: "#F2EFE9" }} />
        <div style={{ width: 52, height: 250, background: "#F2EFE9" }} />
        <div style={{ width: 52, height: 215, background: "#D96B43" }} />
        <div style={{ width: 52, height: 170, background: "#F2EFE9" }} />
      </div>
    ),
    size,
  );
}
