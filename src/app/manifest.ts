import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "HoldLine",
    short_name: "HoldLine",
    description: "Before you click, pay or reply, check with HoldLine.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#f2f5f8",
    theme_color: "#1f4e79",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    // Android: share a message or link straight to HoldLine. iPhones don't offer this to web apps.
    share_target: { action: "/share", method: "GET", params: { title: "title", text: "text", url: "url" } },
  } as MetadataRoute.Manifest;
}
