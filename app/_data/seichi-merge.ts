// 確認済みの聖地と調査リストの聖地を、1つの地域のコースにまとめるための関数。
// 同じ場所が両方に入っているときは、確認済みのほうだけを残す。

/** 名前の表記ゆれ（空白・中黒・「付近」「周辺」・かっこ書き）をそろえる。 */
export function normalizeSpotName(name: string) {
  return name.normalize("NFKC").replace(/[（(][^）)]*[）)]/g, "").replace(/(付近|周辺)$/u, "").replace(/[\s・･、,。]/g, "");
}

/** 同じ場所を指しているとみなせる名前か（片方がもう片方を含む場合も同じとみなす）。 */
export function sameSpotName(a: string, b: string) {
  const x = normalizeSpotName(a), y = normalizeSpotName(b);
  if (!x || !y) return false;
  return x === y || (Math.min(x.length, y.length) >= 4 && (x.includes(y) || y.includes(x)));
}

/** 確認済みの聖地と重ならない、調査リストの聖地。 */
export function uniqueResearchSpots<T extends { name: string }>(verifiedNames: readonly string[], research: readonly T[]): T[] {
  return research.filter((spot) => !verifiedNames.some((name) => sameSpotName(name, spot.name)));
}
