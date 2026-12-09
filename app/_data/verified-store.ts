// 同梱の JSON から作った、確認済みの聖地データ（サーバー・ページ用）。
import previewWorks from "./research-works-preview.json";
import data from "./verified-seichi.json";
import { createVerifiedStore } from "./verified-seichi";

import { allResearchSpots } from "./research-spots";
import { uniqueResearchSpots } from "./seichi-merge";

const store = createVerifiedStore(data, previewWorks);
export const { verifiedSpotsForWork, verifiedSpotsByIds, verifiedSpotById, verifiedSpotsInRegion, legsAmong, workByAnilistId } = store;

/** 位置確認済みの聖地がある作品。地点数は、同じ地域の調査リストの聖地（重複を除く）も合わせた数。 */
export function publishedWorks() {
  return store.publishedWorks().map((work) => ({ ...work, spotCounts: Object.fromEntries(work.regions.map((region) => {
    const verifiedNames = store.verifiedSpotsForWork(work.id, region).map((spot) => spot.name);
    const research = allResearchSpots.filter((spot) => spot.workId === work.id && spot.region === region);
    return [region, verifiedNames.length + uniqueResearchSpots(verifiedNames, research).length];
  })) }));
}
