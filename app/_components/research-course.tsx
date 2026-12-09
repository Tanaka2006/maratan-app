"use client";

import { useEffect, useMemo, useState } from "react";
import type { CourseOptions } from "../_data/course-url";
import type { ResearchSpot } from "../_data/research-spots";
import type { ResearchWork } from "../_data/research-works";
import { displayVersion } from "../_data/work-genres";
import CoursePlanner from "./course-planner";
import { courseSpotFromResearch, useNearbyCourseSpots } from "./course-spots";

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
  const nearby = useNearbyCourseSpots(work.id, region);

  if (error || !spots || !nearby || !courseSpots.length) return <section className="screen-section">
    <button className="text-back" type="button" onClick={onBack}>← 作品一覧へ戻る</button>
    {error ? <div className="inline-error" role="alert"><p>{error}</p><button className="text-button" type="button" onClick={() => { setError(""); setSpots(null); setAttempt((value) => value + 1); }}>再読み込み</button></div>
        : !spots || !nearby ? <p className="loading-note" role="status">地点を読み込んでいます…</p> : <p role="status">この地域の聖地はまだ登録されていません。</p>}
  </section>;
  return <CoursePlanner workId={work.id} title={work.title} version={displayVersion(work.version)} region={region} spots={courseSpots} nearby={nearby} options={options} onBack={onBack} />;
}
