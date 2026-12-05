
import type { Metadata } from "next";

import {
  seoConfig,
  SEO_BASE_URL,
  SEO_DEFAULT_IMAGE,
  type SEOConfig,
} from "@/config/seo.config";

// =====================================
// SEO METADATA GENERATOR
// =====================================

export function generateSEO(config: SEOConfig): Metadata {
  const canonicalUrl = `${SEO_BASE_URL}${config.path}`;

  return {
    title: config.title,
    description: config.description,
    keywords: config.keywords,

    metadataBase: new URL(SEO_BASE_URL),

    alternates: {
      canonical: canonicalUrl,
    },

    robots: {
      index: config.index,
      follow: true,
      googleBot: {
        index: config.index,
        follow: true,
        "max-image-preview": "large",
        "max-snippet": -1,
        "max-video-preview": -1,
      },
    },

    openGraph: {
      type: "website",
      siteName: "MeetTools",
      locale: "en_US",
      url: canonicalUrl,
      title: config.title,
      description: config.description,
      images: [
        {
          url: SEO_DEFAULT_IMAGE,
          width: 1200,
          height: 630,
          alt: "MeetTools - Free Online Image & Document Tools",
        },
      ],
    },

    twitter: {
      card: "summary_large_image",
      title: config.title,
      description: config.description,
      images: [SEO_DEFAULT_IMAGE],
    },
  };
}

// =====================================
// GET SEO CONFIGURATION BY PAGE
// =====================================

export function getSEO(page: keyof typeof seoConfig): Metadata {
  return generateSEO(seoConfig[page]);
}

// =====================================
// WEBSITE STRUCTURED DATA
// =====================================

export function generateWebsiteSchema() {
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "MeetTools",
    url: SEO_BASE_URL,
    description: seoConfig.home.description,
  };
}

// =====================================
// ORGANIZATION STRUCTURED DATA
// =====================================

export function generateOrganizationSchema() {
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: "MeetTools",
    url: SEO_BASE_URL,
    logo: SEO_DEFAULT_IMAGE,
  };
}

// =====================================
// SOFTWARE APPLICATION STRUCTURED DATA
// =====================================

export function generateSoftwareSchema(config: SEOConfig) {
  return {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: config.title,
    applicationCategory: "UtilitiesApplication",
    operatingSystem: "Web",
    description: config.description,
    url: `${SEO_BASE_URL}${config.path}`,
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "USD",
    },
  };
}

// =====================================
// JSON-LD SCRIPT HELPER
// =====================================

export function serializeSchema(schema: object): string {
  return JSON.stringify(schema).replace(/</g, "\\u003c");
}

// =====================================
// SEO CONFIG EXPORT
// =====================================

export { seoConfig };
