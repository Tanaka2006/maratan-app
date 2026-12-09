// 「食・お店から探す」で使う判定（ブラウザ・サーバー・テスト共用、外部APIは呼ばない）。

export type DetourCategoryName = "food" | "shopping" | "culture" | "experience";

const CATEGORY_WORDS: Array<[RegExp, DetourCategoryName]> = [
  [/^(食|食べ物|グルメ|ごはん|ご飯|料理|郷土料理|ランチ)$/, "food"],
  [/^(買う|買い物|お土産|おみやげ|土産|特産品|名産品)$/, "shopping"],
  [/^(文化|歴史|伝統|伝統工芸|工芸)$/, "culture"],
  [/^(体験)$/, "experience"],
];

/** 「食」「お土産」などカテゴリそのものを表す言葉なら、そのカテゴリを返す。 */
export function categoryForWord(word: string): DetourCategoryName | null {
  const text = word.normalize("NFKC").trim();
  return CATEGORY_WORDS.find(([pattern]) => pattern.test(text))?.[1] ?? null;
}

/** 「岩手県・久慈市」→ { prefecture: "岩手県", city: "久慈市" } */
export function splitRegion(region: string) {
  const [prefecture, city = ""] = region.split("・");
  return { prefecture: prefecture.trim(), city: city.trim() };
}

function compact(text: string) {
  return text.normalize("NFKC").replace(/\s+/g, "");
}

/** Google の住所がその地域（都道府県と市区町村）の中かどうか。 */
export function addressInRegion(address: string | null | undefined, region: string) {
  if (!address) return false;
  const { prefecture, city } = splitRegion(region);
  const text = compact(address);
  return Boolean(prefecture) && text.includes(compact(prefecture)) && (!city || text.includes(compact(city)));
}

/** キーワードが地域名そのもの（「飛騨」「久慈市」など）なら、その地域を返す。 */
export function regionsMatchingText(query: string, regions: readonly string[]) {
  const text = compact(query).replace(/[都道府県市区町村]$/, "");
  if (text.length < 2) return [];
  return regions.filter((region) => {
    const { prefecture, city } = splitRegion(region);
    return compact(city).startsWith(text) || compact(prefecture).startsWith(text);
  });
}

/** AI が選んだ地域のうち、アプリで扱っている地域だけを残す（創作された地域名は捨てる）。 */
export function pickKnownRegions(raw: unknown, regions: readonly string[], max = 4) {
  const known = new Set(regions);
  const list = Array.isArray(raw) ? raw : raw && typeof raw === "object" && Array.isArray((raw as { regions?: unknown }).regions) ? (raw as { regions: unknown[] }).regions : [];
  return [...new Set(list.filter((item): item is string => typeof item === "string" && known.has(item.trim())).map((item) => item.trim()))].slice(0, max);
}

/** 検索語を Google や DB の検索に安全に渡せる形にする。 */
export function cleanQuery(query: string) {
  return query.normalize("NFKC").replace(/[,()*%\\"'.:;]/g, " ").replace(/\s+/g, " ").trim();
}

export type RegionPick = { region: string; reason: string };

/**
 * AI（Gemini）が使えないときの予備。例として画面に出しているキーワードなどが 0 件にならないよう、
 * 名物として広く知られている組み合わせだけを手で登録している（地域名はアプリの対応地域と同じ表記）。
 */
const KEYWORD_REGION_HINTS: Array<{ words: RegExp; picks: RegionPick[] }> = [
  { words: /^(うに|ウニ|雲丹|海胆|うに丼)$/, picks: [
    { region: "岩手県・久慈市", reason: "三陸のうにが名物。駅弁の「うに弁当」でも知られます。" },
    { region: "岩手県・洋野町", reason: "種市（たねいち）のうにで知られる三陸の産地です。" },
    { region: "北海道・礼文町", reason: "夏はうに漁の季節。島の食堂でうに丼を味わえます。" },
    { region: "北海道・小樽市", reason: "うに丼や海鮮丼を出す店が多い港町です。" },
  ] },
  { words: /^(地酒|日本酒|酒|酒蔵|酒造)$/, picks: [
    { region: "京都府・京都市", reason: "伏見は日本有数の酒どころで、酒蔵が集まっています。" },
    { region: "岐阜県・高山市", reason: "古い町並みに酒蔵が並び、試飲できる蔵もあります。" },
    { region: "岐阜県・飛騨市", reason: "飛騨古川の町並みに老舗の酒蔵があります。" },
    { region: "新潟県・新発田市", reason: "城下町に歴史ある酒蔵が今も残る酒どころです。" },
  ] },
  { words: /^(和菓子|お菓子|菓子|甘味|和スイーツ)$/, picks: [
    { region: "石川県・金沢市", reason: "茶の湯の文化とともに和菓子が育った城下町です。" },
    { region: "島根県・松江市", reason: "茶の湯がさかんで、和菓子どころとして知られます。" },
    { region: "京都府・京都市", reason: "老舗の和菓子店が多い、和菓子文化の中心地です。" },
  ] },
  { words: /^(郷土料理|ご当地グルメ|名物)$/, picks: [
    { region: "高知県・高知市", reason: "かつおのたたきなど、土佐の郷土料理を味わえます。" },
    { region: "香川県・高松市", reason: "讃岐うどんの本場です。" },
    { region: "宮城県・仙台市", reason: "牛たんやずんだ餅が名物です。" },
    { region: "長崎県・長崎市", reason: "ちゃんぽんや卓袱（しっぽく）料理が名物です。" },
  ] },
  { words: /^(伝統工芸|工芸|工芸品|民芸)$/, picks: [
    { region: "石川県・金沢市", reason: "金箔や加賀友禅など、工芸の町として知られます。" },
    { region: "群馬県・桐生市", reason: "「桐生織」で知られる織物の町です。" },
    { region: "岐阜県・高山市", reason: "一位一刀彫や飛騨春慶など、木工の伝統工芸があります。" },
  ] },
  { words: /^(うどん|讃岐うどん)$/, picks: [
    { region: "香川県・高松市", reason: "讃岐うどんの本場です。" },
    { region: "香川県・綾川町", reason: "讃岐うどんの名店がある、うどんどころです。" },
    { region: "香川県・琴平町", reason: "こんぴら参りの門前町で、讃岐うどんの店が並びます。" },
  ] },
];

/** 手で登録した「名物の地域」から、アプリの対応地域にあるものを返す。 */
export function hintedRegions(query: string, regions: readonly string[]): RegionPick[] {
  const word = query.normalize("NFKC").trim();
  const known = new Set(regions);
  return (KEYWORD_REGION_HINTS.find((hint) => hint.words.test(word))?.picks ?? []).filter((pick) => known.has(pick.region));
}

/** AI が返した [{ region, reason }] のうち、対応地域にあるものだけを残す。理由は短く整える。 */
export function pickRegionReasons(raw: unknown, regions: readonly string[], max = 4): RegionPick[] {
  const known = new Set(regions);
  const list = Array.isArray(raw) ? raw : [];
  const picks: RegionPick[] = [];
  for (const item of list) {
    const region = typeof item === "string" ? item.trim() : item && typeof item === "object" && typeof (item as { region?: unknown }).region === "string" ? (item as { region: string }).region.trim() : "";
    if (!known.has(region) || picks.some((pick) => pick.region === region)) continue;
    const rawReason = item && typeof item === "object" ? (item as { reason?: unknown }).reason : null;
    const reason = typeof rawReason === "string" ? rawReason.replace(/\s+/g, " ").trim().slice(0, 60) : "";
    picks.push({ region, reason });
    if (picks.length >= max) break;
  }
  return picks;
}
