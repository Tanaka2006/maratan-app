// 確認済みの聖地・移動区間・AniList ID を引く関数（データベースは使わない）。
// 聖地は公式発表がない限りファンが見つけるものなので、ここには「出典と座標を確認できた地点」だけを入れる。
// JSON の読み込みは verified-store.ts で行い、ここはテストしやすいようデータを受け取る関数だけにする。
import type { MatchedWork, VerifiedLeg, VerifiedSpot } from "./anilist-types";

type WorkRow = { id: string; title: string; category: string | null; version: string | null; regions: string[] };
export type VerifiedData = { spots: unknown[]; legs: unknown[]; anilistIds: Record<string, number> };

export function createVerifiedStore(data: VerifiedData, works: readonly WorkRow[]) {
  const spots = data.spots as VerifiedSpot[];
  const legs = data.legs as VerifiedLeg[];
  const anilistIds = data.anilistIds;
  const worksById = new Map(works.map((work) => [work.id, work]));

  /** 位置確認済みの聖地がある作品と、地域ごとの確認済みの地点数。 */
  function publishedWorks(): Array<MatchedWork & { category: string | null; spotCounts: Record<string, number> }> {
    const counts = new Map<string, Record<string, number>>();
    for (const spot of spots) {
      const byRegion = counts.get(spot.work_id) ?? {};
      byRegion[spot.region] = (byRegion[spot.region] ?? 0) + 1;
      counts.set(spot.work_id, byRegion);
    }
    return [...counts].flatMap(([workId, spotCounts]) => {
      const work = worksById.get(workId);
      return work ? [{ id: work.id, title: work.title, version: work.version, category: work.category, regions: Object.keys(spotCounts), anilist_id: anilistIds[work.id] ?? 0, spotCounts }] : [];
    });
  }

  /** 作品の確認済み聖地（名前順）。region を渡すとその地域だけ。 */
  function verifiedSpotsForWork(workId: string, region?: string) {
    return spots.filter((spot) => spot.work_id === workId && (!region || spot.region === region))
      .sort((a, b) => a.name.localeCompare(b.name, "ja")).map((spot) => ({ ...spot }));
  }

  /** 指定した ID の聖地を、指定の順で返す。1件でも作品・地域が合わなければ null。 */
  function verifiedSpotsByIds(ids: readonly string[], workId: string, region: string) {
    const found = ids.map((id) => spots.find((spot) => spot.id === id && spot.work_id === workId && spot.region === region));
    return found.every(Boolean) ? found.map((spot) => ({ ...spot! })) : null;
  }

  /** 指定した聖地どうしの、出典のある移動区間。 */
  function legsAmong(ids: readonly string[]) {
    const set = new Set(ids);
    return legs.filter((leg) => set.has(leg.from_spot_id) && set.has(leg.to_spot_id));
  }

  /** 地域の確認済み聖地（作品を問わない）。 */
  function verifiedSpotsInRegion(region: string) {
    return spots.filter((spot) => spot.region === region).map((spot) => ({ ...spot }));
  }

  function verifiedSpotById(id: string) {
    return spots.find((spot) => spot.id === id) ?? null;
  }

  function workByAnilistId(anilistId: number): MatchedWork | null {
    const workId = Object.keys(anilistIds).find((id) => anilistIds[id] === anilistId);
    const work = workId ? worksById.get(workId) : undefined;
    return work ? { id: work.id, title: work.title, version: work.version, regions: work.regions, anilist_id: anilistId } : null;
  }

  return { publishedWorks, verifiedSpotsForWork, verifiedSpotsByIds, verifiedSpotById, verifiedSpotsInRegion, legsAmong, workByAnilistId };
}
