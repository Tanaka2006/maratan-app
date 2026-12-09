"use client";

import { useEffect, useMemo, useState } from "react";
import type { CourseOptions } from "../_data/course-url";
import type { ResearchSpot } from "../_data/research-spots";
import type { ResearchWork } from "../_data/research-works";
import { UNOFFICIAL_DETAIL, UNOFFICIAL_LABEL } from "../_data/seichi-source";
import { displayVersion } from "../_data/work-genres";
import CoursePlanner, { type CourseSpot, type SpotTag } from "./course-planner";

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

/** 調査リストの作品・地域のコース画面。地点を読み込んでから共通のコース画面を出す。 */
export default function ResearchCourse({ work, region, options, onBack }: { work: ResearchWork; region: string; options?: CourseOptions; onBack: () => void }) {
  const [spots, setSpots] = useState<ResearchSpot[] | null>(null);
  const [error, setError] = useState("");
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    fetch(`/api/research-spots?workId=${encodeURIComponent(work.id)}`, { signal: controller.signal }).then(async (response) => {
      if (!response.ok) throw new Error("地点を取得できませんでした。");
      const data = await response.json();
      setSpots((Array.isArray(data.spots) ? data.spots : []).filter((spot: ResearchSpot) => spot.region === region));
      setError("");
    }).catch(() => { if (!controller.signal.aborted) setError("地点を取得できませんでした。通信状況を確認して、もう一度お試しください。"); });
    return () => controller.abort();
  }, [work.id, region, attempt]);

  const courseSpots = useMemo(() => spots?.map(courseSpotFromResearch) ?? [], [spots]);

  if (error || !spots || !courseSpots.length) return <section className="screen-section">
    <button className="text-back" type="button" onClick={onBack}>← 作品一覧へ戻る</button>
    {error ? <div className="inline-error" role="alert"><p>{error}</p><button className="text-button" type="button" onClick={() => { setError(""); setSpots(null); setAttempt((value) => value + 1); }}>再読み込み</button></div>
      : !spots ? <p className="loading-note" role="status">地点を読み込んでいます…</p> : <p role="status">この地域の聖地はまだ登録されていません。</p>}
  </section>;
  return <CoursePlanner workId={work.id} title={work.title} version={displayVersion(work.version)} region={region} spots={courseSpots} sourceKind="research" options={options} onBack={onBack} />;
}
