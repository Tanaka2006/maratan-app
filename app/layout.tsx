import type { Metadata, Viewport } from "next";
// 日本語の本文・見出し用フォント（自前で配信するので、端末によって字形が変わらない）。
// 使う文字の範囲ごとに分割されているため、画面に出た文字の分だけ読み込まれる。
import "@fontsource/zen-maru-gothic/500.css";
import "@fontsource/zen-maru-gothic/700.css";
import "@fontsource/zen-maru-gothic/900.css";
import "./globals.css";

const title = "まちぽ｜物語の場所から、まちを歩こう。";
const description = "好きな作品の聖地と、その間で寄れる地元の味・文化スポットをつないだまち歩きコースを作れるアプリ。区間ごとの徒歩・バスの目安と Google マップでの経路確認まで。";

// OGP 画像などを絶対 URL にするための基準。本番の URL を変えたときは NEXT_PUBLIC_SITE_URL で指定できる。
const siteUrl = process.env.NEXT_PUBLIC_SITE_URL
  ?? (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "https://maratan-app.vercel.app");

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title,
  description,
  applicationName: "まちぽ",
  openGraph: { title, description, type: "website", locale: "ja_JP", siteName: "まちぽ" },
  twitter: { card: "summary_large_image", title, description },
};

export const viewport: Viewport = { themeColor: "#ef6d24" };

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="ja" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
