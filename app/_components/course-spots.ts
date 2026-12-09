"use client";

// 確認済みの聖地・調査リストの聖地を、共通のコース画面（CoursePlanner）の形にそろえる。
import { useEffect, useState } from "react";
import type { VerifiedSpot } from "../_data/anilist-types";
import type { NearbySpot } from "../_data/nearby-spots";
import type { ResearchSpot } from "../_data/research-spots";
import { UNOFFICIAL_DETAIL, UNOFFICIAL_LABEL } from "../_data/seichi-source";
import type { CourseSpot, SpotTag } from "./course-planner";

/** 調査リストの聖地は滞在時間の登録がないため、見学・撮影の目安として使う。 */
const SEICHI_STAY_MINUTES = 20;

function placeQuery(spot: ResearchSpot) {
  return `${spot.region.replace("・", " ")} ${spot.name}`;
}

/** 地点の確かさを、短いラベルと詳しい説明に分ける。 */
function spotTags(spot: ResearchSpot): SpotTag[] {
  const tags: SpotTag[] = [];
  if (spot.granularity !== "地点") tags.push({ label: "おおよその場所", detail: `${spot.granularity}単位の候補です。正確な場所は出典で確認してください。` });
  if (spot.sourceKind === "unofficial") tags.push({ label: UNOFFICIAL_LABEL, detail: `${UNOFFICIAL_DETAIL}${spot.discoverer ? `見つけた人：${spot.discoverer.name}` : ""}`, tone: "unofficial" });
  else if (spot.sourceStage.startsWith("推しワク")) tags.push({ label: "現地未確認", detail: "紹介サイトの掲載情報です。現地の状況は確認できていません。" });
  else if (spot.sourceStage !== "本文記載確認") tags.push({ label: "出典を確認中", detail: "作品との関係を出典で確認している途中の地点です。" });
  return tags;
}

/** 調査リストの聖地（出典つき、位置は未確認）を、共通のコース画面の形にする。 */
export function courseSpotFromResearch(spot: ResearchSpot): CourseSpot {
  const unofficial = spot.sourceKind === "unofficial";
  return {
    id: spot.id, name: spot.name, latitude: null, longitude: null, verified: false,
    stayMinutes: SEICHI_STAY_MINUTES, closedInfo: null, conditionsKnown: false, admissionYen: null,
    tags: spotTags(spot), credit: unofficial && spot.discoverer ? spot.discoverer : null,
    scene: unofficial && spot.relationship ? spot.relationship : null,
    notes: [],
    links: [
      { label: "Googleマップで場所を見る", href: `https://www.google.com/maps/search/?${new URLSearchParams({ api: "1", query: placeQuery(spot) })}` },
      { label: unofficial ? `${spot.discoverer?.name ?? "見つけた人"}さんの投稿` : "出典", href: spot.sourceUrl },
      ...(spot.listingUrl ? [{ label: "推しワク掲載ページ", href: spot.listingUrl }] : []),
    ],
    mapsQuery: placeQuery(spot),
  };
}

/** 位置確認済みの聖地（作品との関係と座標を出典で確かめた地点）を、共通のコース画面の形にする。 */
export function courseSpotFromVerified(spot: VerifiedSpot): CourseSpot {
  const unofficial = spot.source_kind === "unofficial";
  const tags: SpotTag[] = [{ label: "位置確認済み", detail: "地図上の位置（座標）を出典で確かめた地点です。営業時間などの訪問条件は、地点ごとの「出発前の確認事項」を見てください。", tone: "verified" }];
  if (unofficial) tags.push({ label: UNOFFICIAL_LABEL, detail: UNOFFICIAL_DETAIL, tone: "unofficial" });
  const point = `${spot.latitude},${spot.longitude}`;
  return {
    id: spot.id, name: spot.name, latitude: spot.latitude, longitude: spot.longitude, verified: true,
    stayMinutes: spot.stay_minutes, closedInfo: spot,
    conditionsKnown: spot.hours_status === "no_hours" && spot.reservation_status === "not_required",
    admissionYen: typeof spot.admission_yen === "number" ? spot.admission_yen : null,
    tags, credit: unofficial && spot.discoverer ? spot.discoverer : null,
    scene: spot.relationship_note ?? null,
    notes: [spot.access_note, spot.entrance_note ? `入口・集合場所：${spot.entrance_note}` : "",
      `ピンは施設の中心付近で、作品と同じ撮影場所とは限りません。${spot.source_checked_at ? `（出典確認日：${spot.source_checked_at}）` : ""}`].filter(Boolean),
    links: [
      { label: "Googleマップ", href: `https://www.google.com/maps/search/?${new URLSearchParams({ api: "1", query: point })}` },
      { label: unofficial ? `${spot.discoverer?.name ?? "見つけた人"}さんの投稿` : "作品との関係の出典", href: spot.source_url },
      ...(spot.coordinate_source_url ? [{ label: "位置の出典", href: spot.coordinate_source_url }] : []),
      ...(spot.official_url ? [{ label: "公式情報", href: spot.official_url }] : []),
      ...(spot.conditions_source_url ? [{ label: "訪問条件の出典", href: spot.conditions_source_url }] : []),
    ],
    mapsQuery: point,
  };
}

/** 同じ地域にある、ほかの作品の聖地（読み込み中は null、読み込めなかったときは空）。 */
export function useNearbyCourseSpots(workId: string, region: string): CourseSpot[] | null {
  const [found, setFound] = useState<{ key: string; spots: CourseSpot[] } | null>(null);
  const key = `${workId}/${region}`;
  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/nearby-spots?${new URLSearchParams({ workId, region })}`, { signal: controller.signal })
      .then(async (response) => response.ok ? (await response.json()).spots : [])
      .then((items: unknown) => setFound({ key, spots: (Array.isArray(items) ? items as NearbySpot[] : []).map((item) => ({
        ...(item.kind === "verified" ? courseSpotFromVerified(item.spot) : courseSpotFromResearch(item.spot)), otherWorks: item.workTitles })) }))
      .catch(() => { if (!controller.signal.aborted) setFound({ key, spots: [] }); });
    return () => controller.abort();
  }, [workId, region, key]);
  return found?.key === key ? found.spots : null;
}
