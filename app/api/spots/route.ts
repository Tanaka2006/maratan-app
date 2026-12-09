import { legsAmong, verifiedSpotsForWork } from "../../_data/verified-store";

// 作品の確認済み聖地と、出典のある移動区間を返す（アプリに同梱したデータから）。
export async function GET(request: Request) {
  const workId = new URL(request.url).searchParams.get("workId") ?? "";
  if (!/^w_[a-z0-9]+$/.test(workId)) return Response.json({ error: "作品IDが不正です。" }, { status: 400 });
  const spots = verifiedSpotsForWork(workId);
  return Response.json({ spots, legs: legsAmong(spots.map((spot) => spot.id)) }, { headers: { "Cache-Control": "public, max-age=3600" } });
}
