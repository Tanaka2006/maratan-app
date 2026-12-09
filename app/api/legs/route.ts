import { createRateLimiter, rejectCrossOrigin } from "../../_data/api-guard";
import { computeLeg, type LegResult, type RouteEnd } from "../../_data/google-routes";
import { isPlaceId } from "../../_data/local-detours";
import { legsAmong, verifiedSpotById } from "../../_data/verified-store";

export const runtime = "nodejs";

// コース案の隣り合う地点ごとに、徒歩とバス・電車の移動時間を調べる（すべてのコース画面で共通）。
// 地点は「確認済みの聖地の ID（座標は同梱データから取る）」か「Google の Place ID」で受け取り、
// クライアントから座標は受け取らない。Routes API が使えない・結果がない区間は、出典のある登録済みの区間で補う。

type Point = { spotId: string } | { placeId: string };
type Input = { points: Point[]; visitDate: string };
export type ApiLeg = LegResult & { source: "google-routes" | "registered"; sourceUrl: string | null };

const rateLimited = createRateLimiter(12);

function validPoint(value: unknown): value is Point {
  if (!value || typeof value !== "object") return false;
  const point = value as Record<string, unknown>;
  if (typeof point.spotId === "string") return /^p_[a-z0-9]+$/.test(point.spotId) && verifiedSpotById(point.spotId) !== null;
  return isPlaceId(point.placeId);
}

function validate(value: unknown): Input | null {
  if (!value || typeof value !== "object") return null;
  const item = value as Partial<Input>;
  if (!Array.isArray(item.points) || item.points.length < 2 || item.points.length > 5 || !item.points.every(validPoint)) return null;
  if (typeof item.visitDate !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(item.visitDate)) return null;
  return item as Input;
}

function routeEnd(point: Point): RouteEnd {
  if ("placeId" in point) return { placeId: point.placeId };
  const spot = verifiedSpotById(point.spotId)!;
  return { latitude: spot.latitude, longitude: spot.longitude };
}

function registeredLeg(from: Point, to: Point): ApiLeg | null {
  if (!("spotId" in from) || !("spotId" in to)) return null;
  const candidates = legsAmong([from.spotId, to.spotId]);
  // 徒歩の区間は逆向きでも同じ道を歩くので、登録の向きが逆でも使う（電車・バスは便が違うので向きをそろえる）。
  const leg = candidates.find((item) => item.from_spot_id === from.spotId && item.to_spot_id === to.spotId)
    ?? candidates.find((item) => item.mode === "walking" && item.from_spot_id === to.spotId && item.to_spot_id === from.spotId);
  return leg ? { mode: leg.mode, minutes: leg.minutes, transitKind: null, walkingMeters: null, fareYen: null, alternative: null, source: "registered", sourceUrl: leg.source_url } : null;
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
  if (!input) return Response.json({ error: "地点と訪問日を確認してください。" }, { status: 400 });
  if (rateLimited(request)) return Response.json({ error: "移動時間の計算回数が多いため、少し待って再試行してください。" }, { status: 429 });
  const key = process.env.GOOGLE_ROUTES_API_KEY;
  if (!key) console.error("[machipo] 移動時間の計算: GOOGLE_ROUTES_API_KEY が未設定（登録済みの区間だけで答えます）");
  const legs: Array<ApiLeg | null> = await Promise.all(input.points.slice(0, -1).map(async (from, index) => {
    const to = input.points[index + 1];
    const computed = key ? await computeLeg(routeEnd(from), routeEnd(to), input.visitDate, key) : null;
    return computed ? { ...computed, source: "google-routes" as const, sourceUrl: null } : registeredLeg(from, to);
  }));
  return Response.json({ legs }, { headers: { "Cache-Control": "no-store" } });
}
