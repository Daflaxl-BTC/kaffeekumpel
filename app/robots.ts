import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/site";

/**
 * Suchmaschinen sollen die öffentlichen Seiten finden, aber keine Kassen,
 * Schilder, Weiterleitungen oder Schnittstellen.
 */
export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/g/", "/n/", "/r/", "/api/", "/dev/", "/login"],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
    host: SITE_URL,
  };
}
