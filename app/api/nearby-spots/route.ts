import { nearbySpots } from "../../_data/nearby-spots";
import { allResearchSpots } from "../../_data/research-spots";
import { sameSpotName } from "../../_data/seichi-merge";
import { loadResearchWorks } from "../../_data/research-works";
import { verifiedSpotsInRegion } from "../../_data/verified-store";

// 同じ地域にある、ほかの作品の聖地を返す（アプリに同梱したデータから）。
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const workId = params.get("workId") ?? "";
  const region = params.get("region") ?? "";
  if (!/^w_[a-z0-9]+$/.test(workId) || !region || region.length > 80) return Response.json({ error: "作品と地域を確認してください。" }, { status: 400 });
  const catalog = await loadResearchWorks();
  const titles = new Map(catalog.works.map((work) => [work.id, work.title]));
  const spots = nearbySpots({ workId, region, verified: verifiedSpotsInRegion(region), research: allResearchSpots, titleOf: (id) => titles.get(id), sameSpotName });
  return Response.json({ spots }, { headers: { "Cache-Control": "public, max-age=3600" } });
}
