import { ImageResponse } from "next/og";

export const neutralSize = { width: 1200, height: 630 };

/** Link previews for personal links: the name only. Nothing that could alarm someone watching the screen. */
export function neutralImage() {
  return new ImageResponse(
    (
      <div style={{ width: "100%", height: "100%", display: "flex", alignItems: "center", justifyContent: "center", background: "#f2f5f8", color: "#14213d", fontSize: 96, fontWeight: 700 }}>
        HoldLine
      </div>
    ),
    neutralSize,
  );
}
