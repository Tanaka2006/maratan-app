"use client";

import { useEffect, useMemo, useState } from "react";
import type { MatchedWork, VerifiedSpot } from "../_data/anilist-types";
import type { CourseOptions } from "../_data/course-url";
import type { ResearchSpot } from "../_data/research-spots";
import { uniqueResearchSpots } from "../_data/seichi-merge";
import { UNOFFICIAL_DETAIL, UNOFFICIAL_LABEL } from "../_data/seichi-source";
import { displayVersion } from "../_data/work-genres";
import CoursePlanner, { type CourseSpot, type SpotTag } from "./course-planner";
import { courseSpotFromResearch } from "./research-course";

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
    ],
    mapsQuery: point,
  };
}

/** 位置確認済みの聖地がある作品・地域のコース画面。同じ地域の調査リストの聖地（重複を除く）も一緒に選べる。 */
export default function VerifiedSpotMap({ work, spots, region, options, onBack }: {
  work: MatchedWork;
  spots: VerifiedSpot[];
  region: string;
  options?: CourseOptions;
  onBack: () => void;
}) {
  // 調査リストの聖地。読み込めなかったときは、位置確認済みの聖地だけでコースを作る。
  const [research, setResearch] = useState<ResearchSpot[] | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/research-spots?workId=${encodeURIComponent(work.id)}`, { signal: controller.signal })
      .then(async (response) => response.ok ? (await response.json()).spots : [])
      .then((found: unknown) => setResearch(Array.isArray(found) ? (found as ResearchSpot[]).filter((spot) => spot.region === region) : []))
      .catch(() => { if (!controller.signal.aborted) setResearch([]); });
    return () => controller.abort();
  }, [work.id, region]);

  const courseSpots = useMemo(() => {
    const verified = spots.filter((spot) => spot.region === region);
    const extra = uniqueResearchSpots(verified.map((spot) => spot.name), research ?? []);
    return [...verified.map(courseSpotFromVerified), ...extra.map(courseSpotFromResearch)];
  }, [spots, region, research]);

  if (!research) return <section className="screen-section"><button className="text-back" type="button" onClick={onBack}>← 作品一覧へ戻る</button><p className="loading-note" role="status">地点を読み込んでいます…</p></section>;
  if (!courseSpots.length) return <section className="screen-section"><button className="text-back" type="button" onClick={onBack}>← 作品一覧へ戻る</button><p role="status">この地域には地図に表示できる聖地がありません。</p></section>;
  return <CoursePlanner workId={work.id} title={work.title} version={displayVersion(work.version)} region={region} spots={courseSpots} options={options} onBack={onBack} />;
}
