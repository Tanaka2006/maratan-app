import type { NextConfig } from "next";

// すべてのページに付ける、安全のための HTTP ヘッダー。
// （Google マップの埋め込みや外部リンクを妨げない範囲に絞っている）
const securityHeaders = [
  // 他サイトの iframe に埋め込まれて、ボタンを押させる攻撃（クリックジャッキング）を防ぐ
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'self'" },
  // ファイルの種類をブラウザに推測させない
  { key: "X-Content-Type-Options", value: "nosniff" },
  // 外部サイトへ移るとき、コースの URL（選んだ聖地など）を丸ごとは渡さない
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // 使わない端末機能は許可しない（位置情報は将来「現在地から探す」で使う可能性があるので自サイトのみ許可）
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self)" },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // 共有プレビュー画像（app/api/og）が実行時に読むフォントとアイコンを、デプロイに含める
  outputFileTracingIncludes: {
    "/api/og": ["./app/_data/og-font-900.ttf", "./public/app-icon.png"],
  },
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
