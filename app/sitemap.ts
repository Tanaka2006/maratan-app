import type { MetadataRoute } from "next";
import { courseUrl } from "./_data/course-url";
import { loadResearchWorks } from "./_data/research-works";
import { SITE_URL } from "./_data/site";

// 検索エンジン向けに、トップと全作品×地域のコース画面の URL を並べる。
// （「〇〇 聖地巡礼」で探す人が、作品と地域のページに直接たどり着けるように）
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const { works } = await loadResearchWorks();
  const courses = works.flatMap((work) => work.regions.map((region) => ({
    // Next.js は URL 中の & をそのまま出力するので、XML として正しくなるよう自分でエスケープする
    url: `${SITE_URL}/${courseUrl(work.id, region)}`.replaceAll("&", "&amp;"),
    changeFrequency: "monthly" as const,
    priority: 0.6,
  })));
  return [{ url: SITE_URL, changeFrequency: "weekly", priority: 1 }, ...courses];
}
