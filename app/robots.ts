import type { MetadataRoute } from "next";
import { SITE_URL } from "./_data/site";

export default function robots(): MetadataRoute.Robots {
  // API は外部サービスを呼ぶので、クローラーには回らせない。
  return { rules: { userAgent: "*", allow: "/", disallow: "/api/" }, sitemap: `${SITE_URL}/sitemap.xml` };
}
