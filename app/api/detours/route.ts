import { createRateLimiter, rejectCrossOrigin, serviceUnavailable } from "../../_data/api-guard";
import { locateResearchSpot, placesApiKey, searchLocalDetours, type DetourAnchor } from "../../_data/google-places";
import { consistentAnchors, isPlaceId } from "../../_data/local-detours";
import { researchSpotsForWork } from "../../_data/research-spots";
import { verifiedSpotsByIds } from "../../_data/verified-store";

export const runtime = "nodejs";

// 地域の寄り道は同梱データではなく、Gemini（Google マップ グラウンディング）と Places API から取得する。
// 聖地の座標はクライアントの値を信用せず、同梱の確認済みデータ（verified-seichi.json）から取り直す。

// spotIds は同梱の確認済み聖地（p_...）、researchSpotIds は同梱の調査リストの地点（r_... / oshi_... / fan_...）。どちらか一方を受け取る。
type Input = { workId: string; region: string; spotIds?: string[]; researchSpotIds?: string[]; visitDate: string; pinPlaceId?: string };

const rateLimited = createRateLimiter(6);


function validate(value: unknown): Input | null {
  if (!value || typeof value !== "object") return null;
  const item = value as Partial<Input>;
  if (typeof item.workId !== "string" || !/^w_[a-z0-9]+$/.test(item.workId)) return null;
  if (typeof item.region !== "string" || item.region.length < 1 || item.region.length > 80) return null;
  const ids = item.spotIds ?? item.researchSpotIds;
  if ((item.spotIds === undefined) === (item.researchSpotIds === undefined)) return null;
  if (item.pinPlaceId !== undefined && !isPlaceId(item.pinPlaceId)) return null;
  const pattern = item.spotIds ? /^p_[a-z0-9]+$/ : /^(?:r_[a-z0-9]+|oshi_sp-[a-z0-9]+|fan_[a-z0-9-]+)$/;
  if (!Array.isArray(ids) || ids.length < 1 || ids.length > 3 ||
    ids.some((id) => typeof id !== "string" || !pattern.test(id)) || new Set(ids).size !== ids.length) return null;
  if (typeof item.visitDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(item.visitDate)) return null;
  return item as Input;
}

export async function POST(request: Request) {
  const crossOrigin = rejectCrossOrigin(request);
  if (crossOrigin) return crossOrigin;
  let raw: unknown;
  try {
    const body = await request.text();
    if (body.length > 2048) return Response.json({ error: "入力が大きすぎます。" }, { status: 413 });
    raw = JSON.parse(body);
  } catch { return Response.json({ error: "JSON形式で入力してください。" }, { status: 400 }); }
  const input = validate(raw);
  if (!input) return Response.json({ error: "作品・地域・聖地・訪問日を確認してください。" }, { status: 400 });
  if (rateLimited(request)) return Response.json({ error: "寄り道の検索回数が多いため、少し待って再試行してください。" }, { status: 429 });

  const placesKey = placesApiKey();
  if (!placesKey) return serviceUnavailable("寄り道探し", "GOOGLE_PLACES_API_KEY / GOOGLE_ROUTES_API_KEY が未設定", { detours: [] });
  const geminiKey = process.env.GEMINI_API_KEY ?? "";

  if (input.researchSpotIds) {
    // 調査リストの地点：名称と地域は同梱データから取り、位置だけを Places API で求める。
    const catalog = researchSpotsForWork(input.workId).filter((spot) => spot.region === input.region);
    const chosen = input.researchSpotIds.map((id) => catalog.find((spot) => spot.id === id));
    if (chosen.some((spot) => !spot)) return Response.json({ error: "選んだ地点が見つかりません。" }, { status: 422 });
    try {
      const located = await Promise.all(chosen.map(async (spot) => {
        const place = await locateResearchSpot(spot!.name, spot!.region, placesKey);
        return place ? { ...place, id: spot!.id } : null;
      }));
      const found = located.filter((spot): spot is DetourAnchor & { placeId: string; mapsUri: string | null } => spot !== null);
      const anchors = consistentAnchors(found);
      if (!anchors.length) return Response.json({ error: "選んだ地点の位置をGoogleマップで特定できませんでした。地点を変えてお試しください。" }, { status: 422 });
      const result = await searchLocalDetours(anchors, input.region, input.visitDate, placesKey, geminiKey, input.pinPlaceId);
      return Response.json({ ...result, anchors: anchors.map(({ id, latitude, longitude, placeId, mapsUri }) => ({ id, latitude, longitude, placeId, mapsUri })),
        unlocated: input.researchSpotIds.filter((id) => !anchors.some((anchor) => anchor.id === id)) }, { headers: { "Cache-Control": "no-store" } });
    } catch {
      return Response.json({ error: "寄り道候補を取得できませんでした。時間をおいて再試行してください。" }, { status: 503 });
    }
  }

  try {
    // 聖地の座標はクライアントの値を信用せず、同梱の確認済みデータから取り直す。
    const ordered = verifiedSpotsByIds(input.spotIds!, input.workId, input.region);
    if (!ordered) return Response.json({ error: "選択した確認済み聖地を取得できません。" }, { status: 422 });
    const result = await searchLocalDetours(ordered, input.region, input.visitDate, placesKey, geminiKey, input.pinPlaceId);
    return Response.json({ ...result, routable: Boolean(process.env.GOOGLE_ROUTES_API_KEY) }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "寄り道候補を取得できませんでした。時間をおいて再試行してください。" }, { status: 503 });
  }
}
