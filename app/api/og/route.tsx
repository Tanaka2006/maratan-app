import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { readCourseUrl } from "../../_data/course-url";
import { loadResearchWorks } from "../../_data/research-works";
import { publishedWorks } from "../../_data/verified-store";

export const runtime = "nodejs";

// 共有リンク（?work=…&region=…）のプレビュー画像。作品名と地域を入れて、LINE や X で目に留まるようにする。
// フォントは画像に使う文字だけを含む Zen Maru Gothic（scripts/build-og-font.py で作成）。

const fontData = readFile(join(process.cwd(), "app/_data/og-font-900.ttf"));
const iconData = readFile(join(process.cwd(), "public/app-icon.png")).then((data) => `data:image/png;base64,${data.toString("base64")}`);

const COLORS = { wash: "#fff5ee", orange: "#ef6d24", deep: "#b8460f", ink: "#2d2926", muted: "#625a55", green: "#2a7157", greenSoft: "#e8f4ee" };

export async function GET(request: Request) {
  const target = readCourseUrl(new URL(request.url).search);
  const work = target ? (await loadResearchWorks()).works.find((item) => item.id === target.workId) : undefined;
  if (!target || !work || !work.regions.includes(target.region)) return new Response("作品・地域が見つかりません。", { status: 404 });

  const [prefecture, ...rest] = target.region.split("・");
  const place = rest.join("・") || prefecture;
  const published = publishedWorks().find((item) => item.id === work.id);
  const count = published?.spotCounts[target.region] ?? work.region_counts[target.region] ?? 0;
  const verified = Boolean(published?.regions.includes(target.region));
  // 長い作品名は空白の位置で折り返す（語の途中で切れないように）。いちばん長いまとまりが1行に収まる大きさにする。
  const titleParts = work.title.split(/\s+/).filter(Boolean);
  const titleSize = Math.max(40, Math.min(84, Math.floor(1040 / Math.max(...titleParts.map((part) => [...part].length)))));

  try {
    const [font, icon] = await Promise.all([fontData, iconData]);
    return new ImageResponse(
      <div style={{ display: "flex", flexDirection: "column", width: "100%", height: "100%", background: COLORS.wash, padding: "64px 72px", fontFamily: "Zen Maru Gothic", color: COLORS.ink, position: "relative" }}>
        <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 18, background: COLORS.orange, display: "flex" }} />
        <div style={{ display: "flex", alignItems: "center", gap: 14, fontSize: 30, color: COLORS.deep }}>
          <span>聖地巡礼コース</span>
          {verified ? <span style={{ fontSize: 24, color: COLORS.green, background: COLORS.greenSoft, borderRadius: 999, padding: "4px 16px" }}>位置確認済み</span> : null}
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", columnGap: titleSize * 0.35, fontSize: titleSize, lineHeight: 1.2, marginTop: 28, maxWidth: 1056 }}>{titleParts.map((part, index) => <span key={index}>{part}</span>)}</div>
        <div style={{ display: "flex", alignItems: "baseline", gap: 18, marginTop: 30, fontSize: 44 }}>
          <span>{place}</span>
          <span style={{ fontSize: 30, color: COLORS.muted }}>{prefecture}{count ? `・聖地${count}か所` : ""}</span>
        </div>
        <div style={{ display: "flex", fontSize: 28, color: COLORS.muted, marginTop: 18 }}>地元の味・文化にふれる寄り道つき</div>
        <div style={{ display: "flex", alignItems: "center", gap: 18, marginTop: "auto" }}>
          {/* eslint-disable-next-line @next/next/no-img-element -- 画像生成（Satori）の中では next/image は使えない */}
          <img src={icon} width={72} height={65} alt="" style={{ borderRadius: 14 }} />
          <span style={{ fontSize: 40, color: COLORS.deep }}>まちぽ</span>
          <span style={{ fontSize: 26, color: COLORS.muted }}>物語の場所から、まちを歩こう。</span>
        </div>
      </div>,
      { width: 1200, height: 630, fonts: [{ name: "Zen Maru Gothic", data: font, weight: 900, style: "normal" }],
        headers: { "Cache-Control": "public, max-age=86400, s-maxage=604800" } },
    );
  } catch (error) {
    console.error("[machipo] OG画像の生成に失敗", error);
    return new Response("画像を生成できませんでした。", { status: 500 });
  }
}
