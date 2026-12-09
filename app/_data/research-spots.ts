import previewSpots from "./research-spots-preview.json";
import oshiWakuSpots from "./oshiwaku-spots-preview.json";
import fanSpots from "./fan-spots.json";
import type { Discoverer, SourceKind } from "./seichi-source";

export type ResearchSpot = {
  id: string;
  workId: string;
  name: string;
  region: string;
  granularity: string;
  relationship: string;
  /** 作品との関係の出典。非公式の聖地では、見つけた人の投稿・ブログの URL。 */
  sourceUrl: string;
  sourceStage: string;
  listingUrl?: string;
  /** 省略時は official（公式・自治体・観光協会などの発表）。 */
  sourceKind?: SourceKind;
  /** 非公式の聖地を見つけた人。 */
  discoverer?: Discoverer;
};

/** 調査リストの全地点：公式・観光情報の調査CSV、推しワク掲載の補足、ファンが見つけた聖地（非公式）。 */
export const allResearchSpots: ResearchSpot[] = [...previewSpots, ...oshiWakuSpots, ...(fanSpots.spots as ResearchSpot[])];

export function researchSpotsForWork(workId: string): ResearchSpot[] {
  return allResearchSpots.filter((spot) => spot.workId === workId);
}
