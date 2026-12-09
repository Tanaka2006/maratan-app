import type { Metadata, Viewport } from "next";
// 日本語の本文・見出し用フォント（自前で配信するので、端末によって字形が変わらない）。
// 使う文字の範囲ごとに分割されているため、画面に出た文字の分だけ読み込まれる。
import "@fontsource/zen-maru-gothic/500.css";
import "@fontsource/zen-maru-gothic/700.css";
import "@fontsource/zen-maru-gothic/900.css";
import "./globals.css";
import { SITE_DESCRIPTION as description, SITE_NAME, SITE_TITLE as title, SITE_URL } from "./_data/site";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title,
  description,
  applicationName: SITE_NAME,
  openGraph: { title, description, type: "website", locale: "ja_JP", siteName: SITE_NAME },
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
