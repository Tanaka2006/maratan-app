import type { Metadata } from "next";
import { cache } from "react";
import PlannerApp from "./_components/planner-app";
import { readCourseUrl } from "./_data/course-url";
import { loadResearchWorks } from "./_data/research-works";
import { publishedWorks } from "./_data/verified-store";

// generateMetadata とページ本体で同じ一覧を使う（1回のリクエストで2回取得しない）。
const loadCatalog = cache(loadResearchWorks);

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

function courseTarget(params: Record<string, string | string[] | undefined>) {
  const search = new URLSearchParams();
  for (const name of ["work", "region"] as const) {
    const value = params[name];
    if (typeof value === "string") search.set(name, value);
  }
  return readCourseUrl(search.toString());
}

/** 共有リンク（?work=…&region=…）で開かれたときは、SNS やチャットのプレビューに作品名と地域を出す。 */
export async function generateMetadata({ searchParams }: Props): Promise<Metadata> {
  const target = courseTarget(await searchParams);
  if (!target) return {};
  const work = (await loadCatalog()).works.find((item) => item.id === target.workId);
  if (!work || !work.regions.includes(target.region)) return {};
  const place = target.region.replace("・", " ");
  const title = `${work.title}の聖地巡礼コース（${place}）｜まちぽ`;
  const description = `${work.title}のロケ地・聖地（${place}）を巡り、途中で地元の味や文化にふれられる寄り道を入れたまち歩きコースです。移動の目安とGoogleマップでの経路確認まで。`;
  // 作品名と地域を入れたプレビュー画像（app/api/og）
  const image = { url: `/api/og?${new URLSearchParams({ work: work.id, region: target.region })}`, width: 1200, height: 630, alt: `${work.title}の聖地巡礼コース（${place}）` };
  return { title, description, openGraph: { title, description, type: "website", locale: "ja_JP", siteName: "まちぽ", images: [image] }, twitter: { card: "summary_large_image", title, description, images: [image] } };
}

export default async function Home({ searchParams }: Props) {
  const [researchCatalog, params] = await Promise.all([loadCatalog(), searchParams]);
  return <PlannerApp researchCatalog={researchCatalog} publishedWorks={publishedWorks()} initialCourse={Boolean(courseTarget(params))} />;
}
