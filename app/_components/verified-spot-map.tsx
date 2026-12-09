"use client";

import { useEffect, useMemo, useState } from "react";
import type { MatchedWork, VerifiedSpot } from "../_data/anilist-types";
import type { CourseOptions } from "../_data/course-url";
import type { ResearchSpot } from "../_data/research-spots";
import { uniqueResearchSpots } from "../_data/seichi-merge";
import { displayVersion } from "../_data/work-genres";
import CoursePlanner from "./course-planner";
import { courseSpotFromResearch, courseSpotFromVerified, useNearbyCourseSpots } from "./course-spots";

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
  const nearby = useNearbyCourseSpots(work.id, region);

  if (!research || !nearby) return <section className="screen-section"><button className="text-back" type="button" onClick={onBack}>← 作品一覧へ戻る</button><p className="loading-note" role="status">地点を読み込んでいます…</p></section>;
  if (!courseSpots.length) return <section className="screen-section"><button className="text-back" type="button" onClick={onBack}>← 作品一覧へ戻る</button><p role="status">この地域には地図に表示できる聖地がありません。</p></section>;
  return <CoursePlanner workId={work.id} title={work.title} version={displayVersion(work.version)} region={region} spots={courseSpots} nearby={nearby} options={options} onBack={onBack} />;
}
