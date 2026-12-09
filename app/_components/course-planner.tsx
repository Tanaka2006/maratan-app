"use client";

// コース画面（すべての作品・地域で共通）。
// 位置確認済みの聖地も、調査リストの聖地も、同じ手順・同じ見た目でコースを作る（1つの地域に両方が混ざってもよい）：
//   ① 巡る聖地を選ぶ → ② 日にちと時間 → ③ コース案（自動で更新）→ ④ 寄り道を入れ替える
// 違いはデータだけで、位置確認済みの聖地は座標が最初から分かり、調査リストの聖地は寄り道探しのときに位置を推定する。

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { VerifiedDetour, VerifiedSpot } from "../_data/anilist-types";
import { courseUrl, sharedSelection, type CourseOptions } from "../_data/course-url";
import { formatMinutes, todayInJapan } from "../_data/format";
import { bestAxisOrder, DETOUR_CATEGORY_LABELS, metersBetween } from "../_data/local-detours";
import { isKnownClosed } from "../_data/real-planner";
import { UNOFFICIAL_LABEL } from "../_data/seichi-source";
import type { LegOption, TransitKind } from "../_data/transit-label";
import DetourCard, { DetourBadge, DetourNote, pickRecommendedDetours } from "./detour-card";
import GoogleSpotMap, { osmEmbedUrl, type MapPoint } from "./google-spot-map";
import LegSummary from "./leg-summary";
import ShareCourse from "./share-course";

export type SpotTag = { label: string; detail: string; tone?: "unofficial" | "verified" };

/** コース画面で扱う聖地（確認済み・調査リストのどちらも、この形にそろえて渡す）。 */
export type CourseSpot = {
  id: string;
  name: string;
  /** 確認済みの聖地は座標が分かっている。調査リストの地点は null（寄り道探しのときに Google マップで推定する）。 */
  latitude: number | null;
  longitude: number | null;
  /** 確認済みの聖地か（移動時間の計算で、座標を同梱データから取る）。 */
  verified: boolean;
  stayMinutes: number;
  /** 定休日の判定に使う（確認済みの聖地だけ）。 */
  closedInfo: VerifiedSpot | null;
  /** 営業時間がない・予約不要と確認できている。 */
  conditionsKnown: boolean;
  admissionYen: number | null;
  tags: SpotTag[];
  credit: { name: string; url?: string } | null;
  /** 作品のどの場面か */
  scene: string | null;
  notes: string[];
  links: Array<{ label: string; href: string }>;
  /** Google マップでの検索語（座標か「地域 名前」） */
  mapsQuery: string;
  /** ほかの作品の聖地のとき、その作品名 */
  otherWorks?: string[];
};

type ApiLeg = LegOption & { walkingMeters: number | null; fareYen: number | null; alternative: LegOption | null; transitKind: TransitKind | null;
  source: "google-routes" | "registered"; sourceUrl: string | null };
type Anchor = { id: string; latitude: number; longitude: number; placeId: string; mapsUri: string | null };
type DetourSearch = { detours: VerifiedDetour[]; anchors: Anchor[]; unlocated: string[]; pinned: "included" | "out-of-reach" | "none" };
type DetourState = { status: "idle" | "loading" | "ready" | "error"; message?: string; unlocated?: string[]; pinned?: "included" | "out-of-reach" | "none" };
/** コース案の1地点（聖地か寄り道） */
type RoutePoint = { id: string; name: string; query: string; placeId: string | null; latitude: number | null; longitude: number | null;
  spot: CourseSpot | null; detour: VerifiedDetour | null };

const MAX_SPOTS = 3;
const MAX_DETOURS = 2;
const LONG_WALK_METERS = 3000;
const DURATION_OPTIONS = [60, 90, 120, 150, 180, 210, 240, 300, 360, 420, 480, 600, 720];

function formatDate(date: string) {
  const parsed = new Date(`${date}T12:00:00+09:00`);
  if (Number.isNaN(parsed.getTime())) return date;
  return new Intl.DateTimeFormat("ja-JP", { timeZone: "Asia/Tokyo", month: "long", day: "numeric", weekday: "short" }).format(parsed);
}

function formatYen(value: number | null) {
  return value === null ? "不明" : `${value.toLocaleString()}円`;
}

function pointDirectionsUrl(from: RoutePoint, to: RoutePoint, mode: "walking" | "transit" = "transit") {
  const params = new URLSearchParams({ api: "1", origin: from.query, destination: to.query, travelmode: mode });
  if (from.placeId) params.set("origin_place_id", from.placeId);
  if (to.placeId) params.set("destination_place_id", to.placeId);
  return `https://www.google.com/maps/dir/?${params}`;
}

function pointRouteUrl(points: RoutePoint[], allWalking: boolean) {
  const first = points[0];
  const last = points[points.length - 1];
  const params = new URLSearchParams({ api: "1", origin: first.query, destination: last.query });
  // Googleマップは電車・バスの経路に経由地を入れられないため、全区間が徒歩のときだけ徒歩で開く。
  if (allWalking) params.set("travelmode", "walking");
  if (first.placeId) params.set("origin_place_id", first.placeId);
  if (last.placeId) params.set("destination_place_id", last.placeId);
  const middle = points.slice(1, -1);
  if (middle.length) {
    params.set("waypoints", middle.map((point) => point.query).join("|"));
    if (middle.every((point) => point.placeId)) params.set("waypoint_place_ids", middle.map((point) => point.placeId).join("|"));
  }
  return `https://www.google.com/maps/dir/?${params}`;
}

function permutations<T>(items: readonly T[]): T[][] {
  if (items.length < 2) return [[...items]];
  return items.flatMap((item, index) => permutations(items.filter((_, other) => other !== index)).map((tail) => [item, ...tail]));
}

function SpotTagView({ tag }: { tag: SpotTag }) {
  return <span className={`spot-tag${tag.tone ? ` is-${tag.tone}` : ""}`} title={tag.detail}>{tag.label}</span>;
}

function SpotDetails({ spot }: { spot: CourseSpot }) {
  return <details className="detail-disclosure spot-more">
    <summary>場所・出典</summary>
    <div className="disclosure-body">
      {spot.scene ? <p>作品では：{spot.scene}</p> : null}
      {spot.tags.map((tag) => <p key={tag.label}>{tag.detail}</p>)}
      {spot.notes.map((note) => <p key={note}>{note}</p>)}
      <div className="disclosure-links">{spot.links.map((link) => <a key={link.label} href={link.href} target="_blank" rel="noreferrer">{link.label} ↗</a>)}</div>
    </div>
  </details>;
}

export default function CoursePlanner({ workId, title, version, region, spots: ownSpots, nearby = [], options, onBack }: {
  workId: string;
  title: string;
  version: string | null;
  region: string;
  spots: CourseSpot[];
  /** 同じ地域にある、ほかの作品の聖地（一緒にコースに入れられる） */
  nearby?: CourseSpot[];
  options?: CourseOptions;
  onBack: () => void;
}) {
  const spots = useMemo(() => [...ownSpots, ...nearby], [ownSpots, nearby]);
  const spotIds = useMemo(() => spots.map((spot) => spot.id), [spots]);
  const ownIds = useMemo(() => ownSpots.map((spot) => spot.id), [ownSpots]);
  // 共有リンクで聖地が指定されていれば、その並びで始める。
  const [selectedIds, setSelectedIds] = useState(() => sharedSelection(options?.spots, spotIds, MAX_SPOTS) ?? ownIds.slice(0, MAX_SPOTS));
  const [visitDate, setVisitDate] = useState(todayInJapan);
  const visitDateRef = useRef(visitDate);
  const [availableMinutes, setAvailableMinutes] = useState(180);
  const [stayOverrides, setStayOverrides] = useState<Record<string, number>>({});
  const [detours, setDetours] = useState<VerifiedDetour[]>([]);
  const [anchors, setAnchors] = useState<Anchor[]>([]);
  const [detourState, setDetourState] = useState<DetourState>({ status: "idle" });
  const [selectedDetourIds, setSelectedDetourIds] = useState<string[]>([]);
  const detourKey = useRef("");
  const detourCache = useRef(new Map<string, DetourSearch>());
  // 区間の移動時間。"failed" は計算できなかった（API が使えない等）ことを表し、何度も問い合わせないようにする。
  const [legCache, setLegCache] = useState<Record<string, Array<ApiLeg | null> | "failed">>({});
  const [activeMapId, setActiveMapId] = useState("");
  const planRef = useRef<HTMLElement | null>(null);
  const scrolledToPlan = useRef(false);

  const spotById = useMemo(() => new Map(spots.map((spot) => [spot.id, spot])), [spots]);
  const selectedSpots = selectedIds.map((id) => spotById.get(id)).filter((spot): spot is CourseSpot => Boolean(spot));
  const selectedDetours = detours.filter((detour) => selectedDetourIds.includes(detour.id));
  const detourLimit = Math.min(MAX_DETOURS, 5 - selectedIds.length);
  // 地点の並び順に関係なく、同じ組み合わせなら同じ寄り道を使う。
  const selectionKey = [...selectedIds].sort().join(",");

  // ---- 寄り道探し（と、調査リストの聖地の位置の推定） ----
  const searchDetours = useCallback(async (ids: string[], key: string) => {
    detourKey.current = key;
    const apply = (found: DetourSearch) => {
      setDetours(found.detours);
      setAnchors(found.anchors);
      setSelectedDetourIds(pickRecommendedDetours(found.detours, visitDateRef.current, Math.min(MAX_DETOURS, 5 - ids.length)));
      setDetourState({ status: "ready", unlocated: found.unlocated, pinned: found.pinned });
    };
    const cached = detourCache.current.get(key);
    if (cached) { apply(cached); return; }
    setDetours([]);
    setSelectedDetourIds([]);
    setDetourState({ status: "loading" });
    try {
      const response = await fetch("/api/detours", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workId, region, spotIds: ids, visitDate: visitDateRef.current,
          ...(options?.pin ? { pinPlaceId: options.pin } : {}) }) });
      const data = await response.json();
      if (detourKey.current !== key) return;
      if (!response.ok) throw new Error(data.error || "寄り道候補を取得できませんでした。");
      const found: DetourSearch = { detours: Array.isArray(data.detours) ? data.detours : [], anchors: Array.isArray(data.anchors) ? data.anchors : [],
        unlocated: Array.isArray(data.unlocated) ? data.unlocated : [], pinned: data.pinned === "included" || data.pinned === "out-of-reach" ? data.pinned : "none" };
      detourCache.current.set(key, found);
      apply(found);
    } catch (fetchError) {
      if (detourKey.current !== key) return;
      setDetourState({ status: "error", message: fetchError instanceof Error ? fetchError.message : "寄り道候補を取得できませんでした。" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workId, region]);

  // 聖地の選択が落ち着いたら自動で探す（チェックを続けて付け外ししている間は待つ）。並び替えだけでは探し直さない。
  useEffect(() => {
    if (!selectedIds.length || detourKey.current === selectionKey) return;
    const ids = [...selectedIds];
    const timer = window.setTimeout(() => void searchDetours(ids, selectionKey), 700);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectionKey, searchDetours]);

  // 「食・お店から探す」から来たときは、選んだ店が入ったコースをすぐ見られるようにする。
  useEffect(() => {
    if (!options?.pin || scrolledToPlan.current || detourState.status !== "ready") return;
    scrolledToPlan.current = true;
    planRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [options?.pin, detourState.status]);

  // ---- 位置と訪問順 ----
  const anchorById = useMemo(() => new Map(anchors.map((anchor) => [anchor.id, anchor])), [anchors]);
  const coordinateOf = useCallback((id: string): { latitude: number; longitude: number } | null => {
    const spot = spotById.get(id);
    if (spot?.latitude != null && spot.longitude != null) return { latitude: spot.latitude, longitude: spot.longitude };
    const anchor = anchorById.get(id);
    if (anchor) return anchor;
    const detour = detours.find((item) => item.id === id);
    return detour ? { latitude: detour.latitude, longitude: detour.longitude } : null;
  }, [spotById, anchorById, detours]);
  const distance = (from: string, to: string) => {
    const a = coordinateOf(from), b = coordinateOf(to);
    // 位置が分からない地点があっても、聖地を軸にした並び（寄り道は区間内）は保つ。
    return a && b ? metersBetween(a, b) : 0;
  };
  // 聖地は選んだ順（↑↓で入れ替え可）を軸にし、寄り道は聖地と聖地の区間の中で遠回りが最も少ない位置に入れる。
  const axis = bestAxisOrder(selectedIds, selectedDetours.map((detour) => detour.id), distance);
  const points: RoutePoint[] = (axis?.order ?? selectedIds).flatMap((id): RoutePoint[] => {
    const spot = spotById.get(id);
    if (spot) {
      const coordinate = coordinateOf(id);
      return [{ id, name: spot.name, query: spot.mapsQuery, placeId: anchorById.get(id)?.placeId ?? null,
        latitude: coordinate?.latitude ?? null, longitude: coordinate?.longitude ?? null, spot, detour: null }];
    }
    const detour = detours.find((item) => item.id === id);
    return detour ? [{ id, name: detour.name, query: detour.name, placeId: detour.place_id, latitude: detour.latitude, longitude: detour.longitude, spot: null, detour }] : [];
  });

  // 「近い順に並べ替える」：位置が分かっている聖地どうしの直線距離で、移動が最も短くなる順にする。
  const shortestOrder = (() => {
    if (selectedIds.length < 3 || !selectedIds.every((id) => coordinateOf(id))) return null;
    const pathLength = (order: string[]) => order.slice(1).reduce((sum, id, index) => sum + metersBetween(coordinateOf(order[index])!, coordinateOf(id)!), 0);
    const best = permutations(selectedIds).reduce((a, b) => pathLength(b) < pathLength(a) - 1 ? b : a);
    return best.join(",") === selectedIds.join(",") ? null : best;
  })();

  // ---- 区間の移動時間（/api/legs） ----
  const legRefs = points.map((point) => point.spot?.verified ? { spotId: point.id } : point.placeId ? { placeId: point.placeId } : null);
  const legKey = points.length > 1 && legRefs.every(Boolean) ? `${visitDate}|${JSON.stringify(legRefs)}` : "";
  const cachedLegs = legKey ? legCache[legKey] : undefined;
  const legs = Array.isArray(cachedLegs) ? cachedLegs : undefined;
  useEffect(() => {
    if (!legKey || legCache[legKey] !== undefined) return;
    const [date, refs] = [legKey.slice(0, legKey.indexOf("|")), legKey.slice(legKey.indexOf("|") + 1)];
    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      fetch("/api/legs", { method: "POST", headers: { "Content-Type": "application/json" }, signal: controller.signal,
        body: JSON.stringify({ points: JSON.parse(refs), visitDate: date }) })
        .then(async (response) => response.ok ? (await response.json()).legs as Array<ApiLeg | null> : null)
        .then((result) => setLegCache((current) => ({ ...current, [legKey]: Array.isArray(result) ? result : "failed" })))
        .catch(() => { if (!controller.signal.aborted) setLegCache((current) => ({ ...current, [legKey]: "failed" })); });
    }, 500);
    return () => { window.clearTimeout(timer); controller.abort(); };
  }, [legKey, legCache]);

  // ---- 所要時間・状態・費用 ----
  const stayOf = (point: RoutePoint) => stayOverrides[point.id] ?? point.spot?.stayMinutes ?? point.detour?.stay_minutes ?? 20;
  const stayMinutes = points.reduce((sum, point) => sum + stayOf(point), 0);
  const legsKnown = points.length < 2 || Boolean(legs && legs.length === points.length - 1 && legs.every(Boolean));
  // 移動時間を「調べている」のか「調べられない」のか。いつまでも「計算中」にせず、だめなら Google マップでの確認を案内する。
  const legsPending = !legsKnown && (detourState.status === "idle" || detourState.status === "loading" || (Boolean(legKey) && cachedLegs === undefined));
  const moveMinutes = legsKnown && legs ? legs.reduce((sum, leg) => sum + (leg?.minutes ?? 0), 0) : 0;
  const totalMinutes = stayMinutes + moveMinutes;
  const longestWalk = Math.max(0, ...(legs ?? []).map((leg) => leg?.mode === "walking" ? leg.walkingMeters ?? 0 : 0));
  const closedSpots = selectedSpots.filter((spot) => spot.closedInfo && isKnownClosed(spot.closedInfo, visitDate));
  const conditionsKnown = selectedSpots.every((spot) => spot.conditionsKnown) && !selectedDetours.length;
  const status = !legsKnown ? null : totalMinutes > availableMinutes ? "over" : conditionsKnown && longestWalk <= LONG_WALK_METERS && !closedSpots.length ? "fits" : "needs-check";
  const statusView = status === "over"
    ? { className: "is-over", label: `指定の${formatMinutes(availableMinutes)}を約${formatMinutes(totalMinutes - availableMinutes)}超えそうです`, detail: "地点や寄り道を減らすか、使える時間を延ばしてください。" }
    : status === "needs-check"
      ? { className: "is-caution", label: `${formatMinutes(availableMinutes)}以内に収まる目安です（要確認あり）`, detail: `余裕は約${formatMinutes(availableMinutes - totalMinutes)}です。営業時間・立ち入り・歩く距離など、まだ確認できていない項目があります。下の「出発前の確認事項」を見てください。` }
      : status === "fits"
        ? { className: "is-good", label: `${formatMinutes(availableMinutes)}以内に収まる目安です`, detail: `余裕は約${formatMinutes(availableMinutes - totalMinutes)}です。` }
        : null;
  const transitYen = legsKnown && legs && legs.every((leg) => leg?.mode !== "transit" || leg.fareYen !== null) ? legs.reduce((sum, leg) => sum + (leg?.fareYen ?? 0), 0) : null;
  const admissionYen = selectedSpots.every((spot) => spot.admissionYen !== null) ? selectedSpots.reduce((sum, spot) => sum + (spot.admissionYen ?? 0), 0) : null;
  const detourYen = selectedDetours.every((detour) => typeof detour.reference_price_yen === "number") ? selectedDetours.reduce((sum, detour) => sum + (detour.reference_price_yen ?? 0), 0) : null;
  const checks = [
    "当日の営業・立入条件を公式情報で確認する",
    "Googleマップで訪問日時を指定し、経路と便を確認する",
    "最初の地点までと、最後の地点からの移動は含んでいません",
    ...(legs?.some((leg) => leg?.source === "registered") ? ["移動時間に登録済みの区間データを含みます。各区間の出典も確認してください。"] : []),
    ...(longestWalk > LONG_WALK_METERS ? [`徒歩で約${(longestWalk / 1000).toFixed(1)}km歩く区間があります。体力や天候に合わせて、バスやタクシーも検討してください。`] : []),
    ...(!selectedSpots.every((spot) => spot.conditionsKnown) ? ["営業時間・最終入場・予約の要否を、まだ確認できていない地点があります。"] : []),
    ...(selectedSpots.some((spot) => spot.tags.some((tag) => tag.tone === "unofficial")) ? ["「非公式」の聖地は、ファンの発信をもとにした場所です。現地で場所と立ち入りの可否を確かめてください。"] : []),
    ...(selectedDetours.length ? ["地域の寄り道はGeminiとGoogleマップの情報から選んだ候補です。訪問時間帯の営業・定休日・混雑は、各店舗・施設の公式情報で確認してください。"] : []),
  ];

  // ---- 地図：コース案の地点を訪問順に（番号はコース案と同じ）、寄り道の候補も重ねる ----
  const mapKey = points.filter((point) => point.latitude !== null).map((point) => `${point.id}@${point.latitude},${point.longitude}`).join("|");
  const mapPoints = useMemo<MapPoint[]>(() => points.flatMap((point) => point.latitude !== null && point.longitude !== null
    ? [{ id: point.id, name: point.name, latitude: point.latitude, longitude: point.longitude }] : []),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [mapKey]);
  const candidatePins = useMemo(() => detours.filter((detour) => !selectedDetourIds.includes(detour.id)), [detours, selectedDetourIds]);
  const activeMapPoint = mapPoints.find((point) => point.id === activeMapId) ?? mapPoints[0];

  // ---- 操作 ----
  function toggleSpot(id: string) {
    setSelectedIds((current) => current.includes(id) ? current.filter((item) => item !== id) : current.length < MAX_SPOTS ? [...current, id] : current);
  }
  function moveSpot(id: string, direction: -1 | 1) {
    setSelectedIds((current) => {
      const index = current.indexOf(id);
      const next = index + direction;
      if (index < 0 || next < 0 || next >= current.length) return current;
      const updated = [...current];
      [updated[index], updated[next]] = [updated[next], updated[index]];
      return updated;
    });
  }
  function toggleDetour(id: string) {
    setSelectedDetourIds((current) => current.includes(id) ? current.filter((item) => item !== id) : current.length < detourLimit ? [...current, id] : current);
  }
  function changeVisitDate(date: string) {
    setVisitDate(date);
    visitDateRef.current = date;
    // 選んだ日が定休日の寄り道は、コース案から外す。
    setSelectedDetourIds((current) => current.filter((id) => { const detour = detours.find((item) => item.id === id); return !detour || !isKnownClosed(detour, date); }));
  }

  function renderChoice(spot: CourseSpot) {
    const checked = selectedIds.includes(spot.id);
    const disabled = !checked && selectedIds.length >= MAX_SPOTS;
    return <li className={`choose-item${checked ? " is-selected" : ""}${disabled ? " is-disabled" : ""}`} key={spot.id}>
      <label><input type="checkbox" checked={checked} disabled={disabled} onChange={() => toggleSpot(spot.id)} /><strong>{spot.name}</strong>
        {spot.tags.map((tag) => <SpotTagView key={tag.label} tag={tag} />)}
        {spot.otherWorks?.length ? <small className="spot-work">『{spot.otherWorks.join("』『")}』の聖地</small> : null}
        {spot.credit ? <small className="spot-credit">発見：{spot.credit.url ? <a href={spot.credit.url} target="_blank" rel="noreferrer">{spot.credit.name}</a> : spot.credit.name}</small> : null}</label>
      <SpotDetails spot={spot} />
    </li>;
  }

  const openDetours = detours.filter((detour) => !isKnownClosed(detour, visitDate));
  const recommended = pickRecommendedDetours(detours, visitDate, detourLimit);
  const allWalking = Boolean(legs?.length && legs.every((leg) => leg?.mode === "walking"));
  const hasUnofficial = spots.some((spot) => spot.tags.some((tag) => tag.tone === "unofficial"));

  return <section className="screen-section course-screen">
    <button className="text-back" type="button" onClick={onBack}>← 作品一覧へ戻る</button>
    <div className="section-heading"><div>
      <p className="page-kicker"><span>{region}</span>{version ? <span>{version}</span> : null}</p>
      <h1>{title}</h1>
      <p>{spots.length === 1 ? "この地域の聖地と、その前後で寄れる地元の味・文化スポットをつないだコースを作ります。" : `巡りたい聖地を最大${MAX_SPOTS}件選ぶと、訪問順と移動時間の目安、途中で寄れる地元の味・文化スポットが分かります。`}</p>
    </div></div>

    <div className="research-course-layout">
      <section aria-labelledby="choose-heading">
        <div className="choose-heading">
          <h2 id="choose-heading">{spots.length === 1 ? "① この地域の聖地" : "① 巡る聖地を選ぶ"}</h2>
          {spots.length > 1 ? <span className="choose-count" role="status">{selectedIds.length}／{MAX_SPOTS}件</span> : null}
        </div>
        <ul className="choose-list">{ownSpots.map(renderChoice)}</ul>
        {nearby.length ? <details className="detail-disclosure nearby-disclosure" open={ownSpots.length <= 1 || selectedIds.some((id) => !ownIds.includes(id))}>
          <summary>この地域のほかの作品の聖地（{nearby.length}か所）</summary>
          <p className="field-hint">同じ{region.split("・").slice(1).join("・") || region}にある、ほかの作品の聖地も一緒に巡れます。</p>
          <ul className="choose-list">{nearby.map(renderChoice)}</ul>
        </details> : null}
        {selectedIds.length >= MAX_SPOTS && spots.length > MAX_SPOTS ? <p className="field-hint">入れ替えるときは、選択中の聖地のチェックを外してください。</p> : null}
        {hasUnofficial ? <p className="field-hint"><span className="spot-tag is-unofficial">{UNOFFICIAL_LABEL}</span> は、ファンが見つけて発信した場所です。見つけた人の投稿を出典にしています。</p> : null}
        <p className="field-hint submit-hint">この地域で、ほかにも作品の場所を知っていますか？ <a href={`https://github.com/Tanaka2006/maratan-app/issues/new?${new URLSearchParams({ template: "seichi.yml", title: `聖地の情報：${title}・${region}`, work: title, region })}`} target="_blank" rel="noreferrer">聖地の情報を送る ↗</a></p>

        {activeMapPoint ? <div className="verified-map-frame research-map">
          <GoogleSpotMap spots={mapPoints} detours={candidatePins} activeId={activeMapPoint.id} onSelect={setActiveMapId}
            fallback={<><iframe title="コース案の地図" src={osmEmbedUrl([...mapPoints, ...candidatePins], activeMapPoint)} loading="lazy" referrerPolicy="no-referrer" /><small>地図 © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap contributors</a></small></>} />
        </div> : selectedIds.length && (detourState.status === "loading" || detourState.status === "idle") ? <p className="field-hint">聖地の位置を調べて、地図を表示します…</p> : null}
        {activeMapPoint ? <p className="field-hint">地図の番号は、コース案の順番です。「食」「文」などのピンは寄り道の候補です。{selectedSpots.some((spot) => !spot.verified) ? "「位置確認済み」以外の聖地の位置は、Googleマップの検索結果による目安です。" : "ピンは施設の中心付近で、作品と同じ撮影場所とは限りません。"}</p> : null}
      </section>

      <section ref={planRef} className="research-course-result" aria-labelledby="plan-heading" aria-live="polite">
        <h2 id="date-heading">② 日にちと時間</h2>
        <div className="plan-fields">
          <label>訪問日<input type="date" min={todayInJapan()} value={visitDate} onChange={(event) => changeVisitDate(event.target.value)} /><small>{visitDate ? formatDate(visitDate) : ""}</small></label>
          <label>現地で使える時間<select value={availableMinutes} onChange={(event) => setAvailableMinutes(Number(event.target.value))}>{DURATION_OPTIONS.map((minutes) => <option key={minutes} value={minutes}>{formatMinutes(minutes)}</option>)}</select><small>1か所目に着いてから最後の場所を出るまで</small></label>
        </div>
        {points.length ? <details className="detail-disclosure stay-disclosure"><summary>滞在時間を変える</summary><div className="plan-fields">{points.map((point) =>
          <label key={point.id}>{point.name}<span className="input-with-unit"><input type="number" inputMode="numeric" min="5" max="180" step="5" value={stayOf(point)}
            onChange={(event) => { const value = Math.round(Number(event.target.value)); setStayOverrides((current) => ({ ...current, [point.id]: Math.min(180, Math.max(5, Number.isFinite(value) ? value : 20)) })); }} />分</span></label>)}</div></details> : null}

        <h2 id="plan-heading">③ {visitDate ? `${formatDate(visitDate)}の` : ""}コース案</h2>
        {points.length ? <>
          {statusView ? <div className={`status-card ${statusView.className}`}>
            <p className="status-total">約<b>{formatMinutes(totalMinutes)}</b><small>（滞在 {formatMinutes(stayMinutes)}{points.length > 1 ? `・移動 ${formatMinutes(moveMinutes)}` : ""}）</small></p>
            <strong>{statusView.label}</strong>
            <p>{statusView.detail}</p>
          </div> : <div className="status-card is-caution">
            <p className="status-total">{legsPending ? "移動時間を計算しています…" : `滞在 約${formatMinutes(stayMinutes)}＋移動`}</p>
            <p>{legsPending ? "聖地の位置と、区間ごとの徒歩・バスの目安を調べています。" : "移動時間を計算できなかったため、各区間の「経路」をGoogleマップで確認してください。"}</p>
          </div>}
          {closedSpots.length ? <p className="inline-error" role="alert">{closedSpots.map((spot) => spot.name).join("、")}は、選んだ日が休業日の可能性があります。日付か地点を変えてください。</p> : null}
          {detourState.pinned === "out-of-reach" ? <p className="field-hint">選んだお店は聖地から離れているため、コースには入れていません。</p> : null}
          {selectedDetourIds.length ? <p className="detour-included">聖地の区間の途中に、地元の味や文化にふれられる<b>寄り道</b>を入れています。不要なら「✕ 外す」で外せます。</p> : null}
          {shortestOrder ? <button type="button" className="text-button" onClick={() => setSelectedIds(shortestOrder)}>移動が短くなる順に並べ替える</button> : null}

          <ol className="course-plan-list">{points.map((point, index) => {
            const next = points[index + 1];
            const leg = legs?.[index] ?? null;
            const seichiIndex = selectedIds.indexOf(point.id);
            const longWalk = leg?.mode === "walking" && leg.walkingMeters !== null && leg.walkingMeters > LONG_WALK_METERS;
            // この区間（聖地と聖地の間）で寄りやすい、まだ選んでいない寄り道。
            const nearby = next && point.spot && next.spot && selectedDetourIds.length < detourLimit ? openDetours.filter((detour) => !selectedDetourIds.includes(detour.id) && detour.detour_slot?.kind === "between"
              && ((detour.detour_slot.fromId === point.id && detour.detour_slot.toId === next.id) || (detour.detour_slot.fromId === next.id && detour.detour_slot.toId === point.id))).slice(0, 2) : [];
            return <li key={point.id} className={point.detour ? "is-detour" : undefined}>
              <div className="plan-stop">
                <span className="stop-number" aria-hidden="true">{index + 1}</span>
                <span className="plan-stop-name"><strong>{point.name}{point.spot?.otherWorks?.length ? <span className="spot-tag">『{point.spot.otherWorks[0]}』{point.spot.otherWorks.length > 1 ? "ほか" : ""}</span> : null}{point.spot?.tags.filter((tag) => tag.tone === "unofficial").map((tag) => <SpotTagView key={tag.label} tag={tag} />)}</strong>
                  <small>{point.detour ? <><DetourBadge spot={point.detour} />{point.detour.local_feature ? ` ${point.detour.local_feature}` : ""}</> : null}滞在 約{stayOf(point)}分</small></span>
                {point.detour ? <div className="order-buttons"><button type="button" className="stop-remove" onClick={() => toggleDetour(point.id)} aria-label={`${point.name}をコースから外す`}>✕ 外す</button></div>
                  : selectedIds.length > 1 ? <div className="order-buttons">
                    <button type="button" onClick={() => moveSpot(point.id, -1)} disabled={seichiIndex === 0} aria-label={`${point.name}を一つ前へ`}>↑</button>
                    <button type="button" onClick={() => moveSpot(point.id, 1)} disabled={seichiIndex === selectedIds.length - 1} aria-label={`${point.name}を一つ後へ`}>↓</button>
                  </div> : null}
              </div>
              {next ? <div className={`plan-leg-box${longWalk ? " is-long" : ""}`}>
                {leg ? <LegSummary leg={leg} href={pointDirectionsUrl(point, next, leg.mode)} /> : <a className="plan-leg" href={pointDirectionsUrl(point, next)} target="_blank" rel="noreferrer">次までの経路 ↗</a>}
                {longWalk ? <span className="leg-warning">歩く距離が長めです。バスやタクシーも検討してください。</span> : null}
                {leg?.source === "registered" && leg.sourceUrl ? <a className="leg-source" href={leg.sourceUrl} target="_blank" rel="noreferrer">移動時間の出典 ↗</a> : null}
                {nearby.length ? <div className="leg-detours"><span>途中で寄れる</span>{nearby.map((detour) =>
                  <button type="button" key={detour.id} onClick={() => toggleDetour(detour.id)}>＋ {detour.name}<small>{DETOUR_CATEGORY_LABELS[detour.category]}</small></button>)}</div> : null}
              </div> : null}
            </li>;
          })}</ol>
          {points.length > 1 ? <a className="primary-button" href={pointRouteUrl(points, allWalking)} target="_blank" rel="noreferrer">この順番でGoogleマップを開く ↗</a> : null}
          <ShareCourse path={courseUrl(workId, region, { spots: selectedIds, pin: options?.pin })} title={`${title}・${region}のコース`} />

          <details className="detail-disclosure result-disclosure"><summary>出発前の確認事項（{checks.length}件）</summary><div className="disclosure-body">
            <ul className="check-list">{checks.map((check) => <li key={check}>{check}</li>)}</ul>
          </div></details>
          <details className="detail-disclosure result-disclosure"><summary>時間の内訳と費用の目安</summary><div className="disclosure-body">
            <dl className="breakdown">
              <div><dt>滞在</dt><dd>{formatMinutes(stayMinutes)}</dd></div>
              <div><dt>移動</dt><dd>{legsKnown ? formatMinutes(moveMinutes) : "不明"}</dd></div>
              <div className="breakdown-total"><dt>合計</dt><dd>{legsKnown ? formatMinutes(totalMinutes) : "不明"}</dd></div>
            </dl>
            <dl className="breakdown">
              <div><dt>運賃</dt><dd>{formatYen(transitYen)}</dd></div>
              <div><dt>入場料</dt><dd>{formatYen(admissionYen)}</dd></div>
              {selectedDetours.length ? <div><dt>寄り道の飲食・体験（下限）</dt><dd>{formatYen(detourYen)}</dd></div> : null}
            </dl>
            <p className="field-hint">「不明」は0円として計算していません。移動時間は訪問日の昼ごろに出発した場合の目安です。バスの本数や営業時間は、各「経路」とお店の情報で確認してください。</p>
          </div></details>
        </> : <p className="field-hint">巡りたい聖地にチェックを入れてください。</p>}
      </section>
    </div>

    {selectedIds.length ? <section className="verified-detours course-detours" aria-labelledby="detour-heading" aria-busy={detourState.status === "loading"}>
      <h2 id="detour-heading">④ 寄り道を入れ替える</h2>
      <p>聖地の区間の途中で寄れる、地元の味や文化にふれられる場所です。チェックを付け外しするとコース案に反映されます（最大{detourLimit}件）。</p>
      {detourState.status === "loading" ? <p className="loading-note" role="status">地域の寄り道を探しています…</p> : null}
      {detourState.status === "error" ? <div className="inline-error" role="alert"><p>{detourState.message}</p><button className="text-button" type="button" onClick={() => void searchDetours([...selectedIds], selectionKey)}>もう一度探す</button></div> : null}
      {detourState.status === "ready" && detourState.unlocated?.length ? <p className="field-hint">{detourState.unlocated.map((id) => spotById.get(id)?.name).filter(Boolean).join("、")}は位置を特定できなかったため、寄り道探しと移動時間の計算に使っていません。</p> : null}
      {detourState.status === "ready" && !detours.length ? <p className="field-hint" role="status">条件に合う寄り道は見つかりませんでした。</p> : null}
      {detourState.status === "ready" && recommended.length && !selectedDetourIds.length ? <button className="secondary-button" type="button" onClick={() => setSelectedDetourIds(recommended)}>おすすめの寄り道を入れる</button> : null}
      {detours.length ? <ul className="detour-list">{detours.map((detour) => {
        const checked = selectedDetourIds.includes(detour.id);
        const closed = isKnownClosed(detour, visitDate);
        return <DetourCard key={detour.id} spot={detour} checked={checked} closed={closed} visitDate={visitDate}
          disabled={!checked && (closed || selectedDetourIds.length >= detourLimit)} onToggle={() => toggleDetour(detour.id)} />;
      })}</ul> : null}
      {detours.length ? <DetourNote /> : null}
    </section> : null}

    <p className="caution-note"><strong>出発前に</strong>位置・営業状況・立入の可否を公式情報で確認し、学校・住宅地・施設の敷地には許可なく入らないでください。</p>
  </section>;
}
