import previewWorks from "./research-works-preview.json";
import fanSpots from "./fan-spots.json";
import { allResearchSpots } from "./research-spots";

export type ResearchWork = {
  id: string;
  title: string;
  category: string | null;
  version: string | null;
  regions: string[];
  spot_count: number;
  /** 地域ごとの掲載地点数（端末に同梱した調査データから集計） */
  region_counts: Record<string, number>;
};

export type ResearchCatalog = {
  works: ResearchWork[];
  error: boolean;
  source: "csv-preview";
};

const localSpotCount = new Map<string, number>();
const localRegionCounts = new Map<string, Record<string, number>>();
for (const spot of allResearchSpots) {
  localSpotCount.set(spot.workId, (localSpotCount.get(spot.workId) ?? 0) + 1);
  const counts = localRegionCounts.get(spot.workId) ?? {};
  counts[spot.region] = (counts[spot.region] ?? 0) + 1;
  localRegionCounts.set(spot.workId, counts);
}

function withLocalCounts<T extends { id: string; spot_count: number }>(work: T): T & { region_counts: Record<string, number> } {
  return { ...work, spot_count: localSpotCount.get(work.id) ?? work.spot_count, region_counts: localRegionCounts.get(work.id) ?? {} };
}
const previewCatalog: ResearchCatalog = {
  // ファンが見つけた聖地の作品で、調査CSVにまだない作品も一覧に入れる。
  works: [...previewWorks, ...(fanSpots.works as typeof previewWorks).filter((work) => !previewWorks.some((item) => item.id === work.id))].map(withLocalCounts),
  error: false,
  source: "csv-preview",
};

/** 作品一覧。調査CSVから作った同梱データを使う（データベースは使わない）。 */
export async function loadResearchWorks(): Promise<ResearchCatalog> {
  return previewCatalog;
}
