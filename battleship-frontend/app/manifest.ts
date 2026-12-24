import type { MetadataRoute } from "next";
import { PAGE_COLOR } from "./lib/site";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Battleship | NightlyGames",
    short_name: "Battleship",
    description: "Diez barcos por bando en un mar de 10×10, contra alguien o contra la CPU.",
    lang: "es-MX",
    start_url: "/",
    display: "standalone",
    background_color: PAGE_COLOR,
    theme_color: PAGE_COLOR,
    icons: [
      { src: "/brand/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/brand/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/brand/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
