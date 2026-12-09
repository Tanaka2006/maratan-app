import type { MetadataRoute } from "next";
import { SITE_DESCRIPTION, SITE_NAME } from "./_data/site";

// スマホの「ホーム画面に追加」で、アプリのように開けるようにする。
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "まちぽ｜物語の場所から、まちを歩こう。",
    short_name: SITE_NAME,
    description: SITE_DESCRIPTION,
    lang: "ja",
    start_url: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#ef6d24",
    icons: [
      { src: "/icon.png", sizes: "192x192", type: "image/png" },
      { src: "/apple-icon.png", sizes: "180x180", type: "image/png" },
    ],
  };
}
