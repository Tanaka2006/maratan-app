import type { AniListMatch } from "../../../_data/anilist-types";
import { legsAmong, verifiedSpotsForWork, workByAnilistId } from "../../../_data/verified-store";

// AniList で選んだ作品を、アプリの作品データ（AniList ID を確認済みのもの）と照合する。
export async function GET(request: Request) {
  const idText = new URL(request.url).searchParams.get("id") ?? "";
  const anilistId = Number(idText);
  if (!/^\d+$/.test(idText) || !Number.isSafeInteger(anilistId) || anilistId <= 0) {
    return Response.json({ error: "AniList IDが不正です。" }, { status: 400 });
  }
  const work = workByAnilistId(anilistId);
  if (!work) return Response.json({ status: "unregistered" } satisfies AniListMatch);
  const spots = verifiedSpotsForWork(work.id);
  if (!spots.length) return Response.json({ status: "unverified", work } satisfies AniListMatch);
  return Response.json({ status: "ready", work, spots, legs: legsAmong(spots.map((spot) => spot.id)) } satisfies AniListMatch);
}
