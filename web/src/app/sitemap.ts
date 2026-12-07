import type { MetadataRoute } from "next";

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  return [
    {
      url: "https://mbisontechnologies.com",
      lastModified: now,
      changeFrequency: "weekly",
      priority: 1.0,
    },
    {
      url: "https://mbisontechnologies.com/privacy",
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.4,
    },
    {
      url: "https://mbisontechnologies.com/terms",
      lastModified: now,
      changeFrequency: "monthly",
      priority: 0.4,
    },
  ];
}