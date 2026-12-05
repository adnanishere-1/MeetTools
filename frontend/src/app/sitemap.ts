
import type { MetadataRoute } from "next";
import { resizePresets } from "@/lib/resizePresets";

const BASE_URL = "https://www.meetools.online";

export default function sitemap(): MetadataRoute.Sitemap {
  const staticRoutes: MetadataRoute.Sitemap = [
    // =====================================
    // MAIN WEBSITE
    // =====================================
    {
      url: `${BASE_URL}/`,
      priority: 1,
    },
    {
      url: `${BASE_URL}/tools`,
      priority: 0.9,
    },

    // =====================================
    // IMAGE TOOLS
    // =====================================
    {
      url: `${BASE_URL}/tools/resize`,
      priority: 0.8,
    },
    {
      url: `${BASE_URL}/tools/enhance`,
      priority: 0.8,
    },

    // =====================================
    // PDF & WORD CONVERSION
    // =====================================
    {
      url: `${BASE_URL}/tools/pdf-word`,
      priority: 0.8,
    },
    {
      url: `${BASE_URL}/tools/word-pdf`,
      priority: 0.8,
    },

    // =====================================
    // PDF & EXCEL CONVERSION
    // =====================================
    {
      url: `${BASE_URL}/tools/pdf-excel`,
      priority: 0.8,
    },
    {
      url: `${BASE_URL}/tools/excel-pdf`,
      priority: 0.8,
    },

    // =====================================
    // JPG CONVERSION
    // =====================================
    {
      url: `${BASE_URL}/tools/jpg-pdf`,
      priority: 0.8,
    },
    {
      url: `${BASE_URL}/tools/pdf-jpg`,
      priority: 0.8,
    },

    // =====================================
    // PNG CONVERSION
    // =====================================
    {
      url: `${BASE_URL}/tools/pdf-png`,
      priority: 0.8,
    },
  ];

  // =====================================
  // RESIZE PRESETS
  // =====================================
  const presetRoutes: MetadataRoute.Sitemap = resizePresets.map(
    (preset) => ({
      url: `${BASE_URL}/tools/resize/${preset.slug}`,
      priority: 0.7,
    })
  );

  return [...staticRoutes, ...presetRoutes];
}
