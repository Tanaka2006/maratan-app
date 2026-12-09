// サイトの基本情報（metadata・sitemap・manifest で共通に使う）。

export const SITE_NAME = "まちぽ";
export const SITE_TITLE = "まちぽ｜物語の場所から、まちを歩こう。";
export const SITE_DESCRIPTION = "好きな作品の聖地と、その間で寄れる地元の味・文化スポットをつないだまち歩きコースを作れるアプリ。区間ごとの徒歩・バスの目安と Google マップでの経路確認まで。";

/** 本番の URL。変えたときは NEXT_PUBLIC_SITE_URL で指定する。 */
export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL
  ?? (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "https://maratan-app.vercel.app");
