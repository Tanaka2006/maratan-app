// 画面とAPIで共通に使う表示・日付の小さな関数（ブラウザ・サーバー・テスト共用）。

/** 95 → 「1時間35分」 */
export function formatMinutes(total: number) {
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  if (!hours) return `${minutes}分`;
  return minutes ? `${hours}時間${minutes}分` : `${hours}時間`;
}

/** 日本時間の今日を YYYY-MM-DD で返す。 */
export function todayInJapan(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tokyo", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}
