// 同じ地域（市町村）にある、ほかの作品の聖地。聖地が少ない地域でも、まとめて巡るコースを作れるようにする。
import type { VerifiedSpot } from "./anilist-types";
import type { ResearchSpot } from "./research-spots";

export type NearbySpot =
  | { kind: "verified"; workTitles: string[]; spot: VerifiedSpot }
  | { kind: "research"; workTitles: string[]; spot: ResearchSpot };

/**
 * 地域のほかの作品の聖地を、場所ごとに1件にまとめて返す（位置確認済みを優先）。
 * 開いている作品の聖地と同じ場所は除く。同じ場所が複数の作品に出てくるときは、作品名をまとめる。
 */
export function nearbySpots(input: {
  workId: string;
  region: string;
  verified: readonly VerifiedSpot[];
  research: readonly ResearchSpot[];
  titleOf: (workId: string) => string | undefined;
  /** 同じ場所とみなす名前か（seichi-merge.ts の sameSpotName を渡す。テストしやすいよう外から受け取る） */
  sameSpotName: (a: string, b: string) => boolean;
}): NearbySpot[] {
  const { sameSpotName } = input;
  const inRegion = <T extends { region: string }>(items: readonly T[]) => items.filter((item) => item.region === input.region);
  const ownNames = [
    ...inRegion(input.verified).filter((spot) => spot.work_id === input.workId).map((spot) => spot.name),
    ...inRegion(input.research).filter((spot) => spot.workId === input.workId).map((spot) => spot.name),
  ];
  const result: NearbySpot[] = [];
  const add = (candidate: NearbySpot, workId: string) => {
    if (workId === input.workId || ownNames.some((name) => sameSpotName(name, candidate.spot.name))) return;
    const title = input.titleOf(workId);
    if (!title) return;
    const same = result.find((item) => sameSpotName(item.spot.name, candidate.spot.name));
    if (same) { if (!same.workTitles.includes(title)) same.workTitles.push(title); return; }
    result.push({ ...candidate, workTitles: [title] });
  };
  for (const spot of inRegion(input.verified)) add({ kind: "verified", workTitles: [], spot }, spot.work_id);
  for (const spot of inRegion(input.research)) add({ kind: "research", workTitles: [], spot }, spot.workId);
  return result;
}
