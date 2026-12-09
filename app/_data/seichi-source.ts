// 聖地の「出典の種類」と、ファンが見つけた聖地（非公式）の扱い（ブラウザ・サーバー・テスト共用）。
//
// 聖地は、作品の公式や自治体が発表していない限り、ファンが見つけて広まるもの。
// そこで出典を2種類に分け、ファンの発見は「非公式」として、見つけた人の発信を出典にしてクレジットする。

/** official：作品公式・自治体・観光協会・施設などの発表／unofficial：ファンが見つけて発信したもの */
export type SourceKind = "official" | "unofficial";

/** 見つけた人。name は画面に出す表示名（例：@handle）、url は本人のプロフィールなど（任意）。 */
export type Discoverer = { name: string; url?: string };

export const UNOFFICIAL_LABEL = "非公式";
export const UNOFFICIAL_DETAIL = "ファンが見つけて発信した情報をもとにした場所です。作品の公式や自治体の発表は確認できていません。";

/** 聖地の情報を送ってもらうフォーム（GitHub の Issue フォーム）。作品名と地域を入力済みにして開く。 */
export function seichiSubmitUrl(prefill: { work?: string; region?: string } = {}) {
  const params = new URLSearchParams({ template: "seichi.yml", title: `聖地の情報：${[prefill.work, prefill.region].filter(Boolean).join("・") || "（作品名・地域）"}` });
  if (prefill.work) params.set("work", prefill.work);
  if (prefill.region) params.set("region", prefill.region);
  return `https://github.com/Tanaka2006/maratan-app/issues/new?${params}`;
}

/** 非公式の聖地のデータとして足りているか（テストとデータ追加時の確認用）。問題があれば理由を返す。 */
export function unofficialSpotProblems(spot: { sourceUrl?: string; discoverer?: Partial<Discoverer> | null }) {
  const problems: string[] = [];
  if (!spot.sourceUrl || !/^https:\/\//.test(spot.sourceUrl)) problems.push("見つけた人の投稿の URL（https）がありません");
  const name = spot.discoverer?.name?.trim() ?? "";
  if (!name) problems.push("見つけた人の表示名がありません");
  else if (name.length > 40) problems.push("表示名が長すぎます（40文字まで）");
  if (spot.discoverer?.url && !/^https:\/\//.test(spot.discoverer.url)) problems.push("見つけた人の URL は https で始めてください");
  return problems;
}
