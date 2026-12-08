import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Logbook",
    short_name: "Logbook",
    description: "Private daily log, week plan and ideas.",
    start_url: "/today",
    display: "standalone",
    background_color: "#f7f6f3",
    theme_color: "#c2412d",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
