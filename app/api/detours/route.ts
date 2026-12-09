import { createRateLimiter, rejectCrossOrigin, serviceUnavailable } from "../../_data/api-guard";
import { locateResearchSpot, placesApiKey, searchLocalDetours, type DetourAnchor } from "../../_data/google-places";
import { consistentAnchors, isPlaceId } from "../../_data/local-detours";
import { allResearchSpots } from "../../_data/research-spots";
import { createTtlCache } from "../../_data/ttl-cache";
import { verifiedSpotById } from "../../_data/verified-store";

export const runtime = "nodejs";

// 地域の寄り道は同梱データではなく、Gemini（Google マップ グラウンディング）と Places API から取得する。
// 聖地の座標はクライアントの値を信用せず、同梱の確認済みデータ（verified-seichi.json）から取り直す。

// spotIds には、同梱の確認済み聖地（p_...）と調査リストの地点（r_... / oshi_... / fan_...）を混ぜて渡せる。
// 同じ地域のほかの作品の聖地も組み合わせられるよう、作品ではなく地域が合っているかを確かめる。
// 確認済みの聖地は同梱の座標を使い、調査リストの地点は Places API で位置を推定する。
type Input = { workId: string; region: string; spotIds: string[]; visitDate: string; pinPlaceId?: string };

const VERIFIED_ID = /^p_[a-z0-9]+$/;
const RESEARCH_ID = /^(?:r_[a-z0-9]+|oshi_sp-[a-z0-9]+|fan_[a-z0-9-]+)$/;

const rateLimited = createRateLimiter(6);
// 同じ聖地・同じ日・同じお店の指定なら、1時間は前の結果を使う（Gemini と Places API の呼び出しを減らす）
const resultCache = createTtlCache<Record<string, unknown>>(60 * 60_000);


function validate(value: unknown): Input | null {
  if (!value || typeof value !== "object") return null;
  const item = value as Partial<Input> & { researchSpotIds?: unknown };
  if (typeof item.workId !== "string" || !/^w_[a-z0-9]+$/.test(item.workId)) return null;
  if (typeof item.region !== "string" || item.region.length < 1 || item.region.length > 80) return null;
  // 以前の形（researchSpotIds）も受け付ける。
  const ids = item.spotIds ?? item.researchSpotIds;
  if (item.pinPlaceId !== undefined && !isPlaceId(item.pinPlaceId)) return null;
  if (!Array.isArray(ids) || ids.length < 1 || ids.length > 3 ||
    ids.some((id) => typeof id !== "string" || !(VERIFIED_ID.test(id) || RESEARCH_ID.test(id))) || new Set(ids).size !== ids.length) return null;
  if (typeof item.visitDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(item.visitDate)) return null;
  return { workId: item.workId, region: item.region, spotIds: ids as string[], visitDate: item.visitDate, pinPlaceId: item.pinPlaceId };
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
  const cacheKey = JSON.stringify([input.region, input.spotIds, input.visitDate, input.pinPlaceId ?? ""]);
  const cached = resultCache.get(cacheKey);
  if (cached) return Response.json(cached, { headers: { "Cache-Control": "no-store" } });
  if (rateLimited(request)) return Response.json({ error: "寄り道の検索回数が多いため、少し待って再試行してください。" }, { status: 429 });

  const placesKey = placesApiKey();
  if (!placesKey) return serviceUnavailable("寄り道探し", "GOOGLE_PLACES_API_KEY / GOOGLE_ROUTES_API_KEY が未設定", { detours: [] });
  const geminiKey = process.env.GEMINI_API_KEY ?? "";

  const verifiedIds = input.spotIds.filter((id) => VERIFIED_ID.test(id));
  // 確認済みの聖地の座標はクライアントの値を信用せず、同梱データから取り直す。
  const verified = verifiedIds.map((id) => verifiedSpotById(id)).filter((spot) => spot?.region === input.region).map((spot) => ({ ...spot! }));
  if (verified.length !== verifiedIds.length) return Response.json({ error: "選択した聖地を取得できません。" }, { status: 422 });
  const researchIds = input.spotIds.filter((id) => RESEARCH_ID.test(id));
  const research = researchIds.map((id) => allResearchSpots.find((spot) => spot.id === id && spot.region === input.region));
  if (research.some((spot) => !spot)) return Response.json({ error: "選んだ地点が見つかりません。" }, { status: 422 });

  try {
    // 調査リストの地点：名称と地域は同梱データから取り、位置だけを Places API で求める。
    const located = await Promise.all(research.map(async (spot) => {
      const place = await locateResearchSpot(spot!.name, spot!.region, placesKey);
      return place ? { ...place, id: spot!.id } : null;
    }));
    const found = located.filter((spot): spot is DetourAnchor & { placeId: string; mapsUri: string | null } => spot !== null);
    // 選んだ順に並べ、ほかから大きく離れた推定位置（同名の別の場所など）は除く。確認済みの聖地は必ず残す。
    const byId = new Map<string, DetourAnchor>([...verified.map((spot) => [spot.id, spot] as const), ...found.map((spot) => [spot.id, spot] as const)]);
    const ordered = input.spotIds.flatMap((id) => byId.get(id) ?? []);
    const consistent = new Set(consistentAnchors(ordered).map((spot) => spot.id));
    const anchors = ordered.filter((spot) => consistent.has(spot.id) || VERIFIED_ID.test(spot.id));
    if (!anchors.length) return Response.json({ error: "選んだ地点の位置をGoogleマップで特定できませんでした。地点を変えてお試しください。" }, { status: 422 });
    const result = await searchLocalDetours(anchors, input.region, input.visitDate, placesKey, geminiKey, input.pinPlaceId);
    const researchAnchors = found.filter((spot) => anchors.some((anchor) => anchor.id === spot.id));
    const body = { ...result, anchors: researchAnchors.map(({ id, latitude, longitude, placeId, mapsUri }) => ({ id, latitude, longitude, placeId, mapsUri })),
      unlocated: researchIds.filter((id) => !anchors.some((anchor) => anchor.id === id)), routable: Boolean(process.env.GOOGLE_ROUTES_API_KEY) };
    // 寄り道が1件も見つからなかったとき（一時的な失敗の可能性）は覚えない
    if (Array.isArray(result.detours) && result.detours.length) resultCache.set(cacheKey, body);
    return Response.json(body, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "寄り道候補を取得できませんでした。時間をおいて再試行してください。" }, { status: 503 });
  }
}
