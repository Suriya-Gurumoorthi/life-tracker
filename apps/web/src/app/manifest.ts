import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Life Tracker",
    short_name: "Life",
    description: "Your money, and soon your whole life, in one calm place.",
    start_url: "/today",
    display: "standalone",
    background_color: "#f5f6f5",
    theme_color: "#0b8a57",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" }],
    shortcuts: [{ name: "Add a transaction", url: "/finance?add=1" }],
  };
}
