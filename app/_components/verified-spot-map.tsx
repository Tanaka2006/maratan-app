"use client";

import { useMemo } from "react";
import type { MatchedWork, VerifiedSpot } from "../_data/anilist-types";
import type { CourseOptions } from "../_data/course-url";
import { UNOFFICIAL_DETAIL, UNOFFICIAL_LABEL } from "../_data/seichi-source";
import { displayVersion } from "../_data/work-genres";
import CoursePlanner, { type CourseSpot, type SpotTag } from "./course-planner";

/** 確認済みの聖地（座標・訪問条件・出典を確認した地点）を、共通のコース画面の形にする。 */
export function courseSpotFromVerified(spot: VerifiedSpot): CourseSpot {
  const unofficial = spot.source_kind === "unofficial";
  const tags: SpotTag[] = [{ label: "位置確認済み", detail: "座標と訪問条件を出典で確認した地点です。", tone: "verified" }];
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
    ],
    mapsQuery: point,
  };
}

/** 「所要時間つき」の作品・地域のコース画面。 */
export default function VerifiedSpotMap({ work, spots, region, options, onBack }: {
  work: MatchedWork;
  spots: VerifiedSpot[];
  region: string;
  options?: CourseOptions;
  onBack: () => void;
}) {
  const courseSpots = useMemo(() => spots.filter((spot) => spot.region === region).map(courseSpotFromVerified), [spots, region]);
  if (!courseSpots.length) return <section className="screen-section"><button className="text-back" type="button" onClick={onBack}>← 作品一覧へ戻る</button><p role="status">この地域には地図に表示できる聖地がありません。</p></section>;
  return <CoursePlanner workId={work.id} title={work.title} version={displayVersion(work.version)} region={region} spots={courseSpots} sourceKind="verified" options={options} onBack={onBack} />;
}
