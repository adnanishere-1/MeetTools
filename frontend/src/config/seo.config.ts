
import type { Metadata } from "next";

const BASE_URL = "https://www.meetools.online";

export interface SEOConfig {
  title: string;
  description: string;
  path: string;
  keywords: string[];
  priority: number;
  index: boolean;
}

export const seoConfig = {
  home: {
    title: "Free Online Image Tools & Utilities | MeetTools",
    description:
      "MeetTools offers free online image and document tools. Resize and enhance images, convert PDF, Word and Excel files, and simplify everyday tasks.",
    path: "/",
    keywords: [
      "free online tools",
      "image tools",
      "PDF converter",
      "online file converter",
      "MeetTools",
    ],
    priority: 1,
    index: true,
  },

  tools: {
    title: "Free Online Tools for Images & Documents | MeetTools",
    description:
      "Explore free online tools for image resizing, image enhancement and document conversion. Easily convert PDF, Word and Excel files with MeetTools.",
    path: "/tools",
    keywords: [
      "free online tools",
      "image editing tools",
      "document converter",
      "PDF tools",
      "online utilities",
    ],
    priority: 0.9,
    index: true,
  },

  // =====================================
  // IMAGE TOOLS
  // =====================================

  resize: {
    title: "Free Image Resizer Online | Resize Images | MeetTools",
    description:
      "Resize images online for free with MeetTools. Adjust image dimensions, optimize file sizes and prepare pictures for websites, social media and other uses.",
    path: "/tools/resize",
    keywords: [
      "free image resizer",
      "resize image online",
      "image size reducer",
      "photo resizer",
      "resize pictures",
    ],
    priority: 0.8,
    index: true,
  },

  enhance: {
    title: "Free Online Image Enhancer | Improve Image Quality | MeetTools",
    description:
      "Enhance images online for free with MeetTools. Improve picture quality and upscale images with a simple online image enhancement tool.",
    path: "/tools/enhance",
    keywords: [
      "image enhancer",
      "enhance image online",
      "improve image quality",
      "image upscaler",
      "photo enhancer",
    ],
    priority: 0.8,
    index: true,
  },

  // =====================================
  // PDF & WORD CONVERSION
  // =====================================

  pdfToWord: {
    title: "PDF to Word Converter Online Free | MeetTools",
    description:
      "Convert PDF to Word online for free with MeetTools. Turn PDF documents into editable Word files while preserving text and document formatting.",
    path: "/tools/pdf-word",
    keywords: [
      "PDF to Word",
      "convert PDF to Word",
      "PDF to DOCX",
      "PDF to DOC",
      "free PDF to Word converter",
    ],
    priority: 0.8,
    index: true,
  },

  wordToPdf: {
    title: "Word to PDF Converter Online Free | MeetTools",
    description:
      "Convert Word to PDF online for free with MeetTools. Transform DOC and DOCX documents into PDF files with reliable formatting and easy downloads.",
    path: "/tools/word-pdf",
    keywords: [
      "Word to PDF",
      "convert Word to PDF",
      "DOCX to PDF",
      "DOC to PDF",
      "free Word to PDF converter",
    ],
    priority: 0.8,
    index: true,
  },

  // =====================================
  // PDF & EXCEL CONVERSION
  // =====================================

  pdfToExcel: {
    title: "PDF to Excel Converter Online Free | MeetTools",
    description:
      "Convert PDF to Excel online for free with MeetTools. Extract PDF table data into editable Excel spreadsheets for easier editing and analysis.",
    path: "/tools/pdf-excel",
    keywords: [
      "PDF to Excel",
      "convert PDF to Excel",
      "PDF to XLSX",
      "PDF to XLS",
      "PDF spreadsheet converter",
    ],
    priority: 0.8,
    index: true,
  },

  excelToPdf: {
    title: "Excel to PDF Converter Online Free | MeetTools",
    description:
      "Convert Excel to PDF online for free with MeetTools. Turn XLS and XLSX spreadsheets into shareable PDF documents while maintaining their layout.",
    path: "/tools/excel-pdf",
    keywords: [
      "Excel to PDF",
      "convert Excel to PDF",
      "XLSX to PDF",
      "XLS to PDF",
      "spreadsheet to PDF",
    ],
    priority: 0.8,
    index: true,
  },

  // =====================================
  // POWERPOINT CONVERSION
  // =====================================

  powerpointToPdf: {
    title: "PowerPoint to PDF Converter Online | MeetTools",
    description:
      "Convert PowerPoint to PDF online with MeetTools. Transform PPT and PPTX presentations into PDF documents while preserving slide layouts.",
    path: "/tools/powerpoint-pdf",
    keywords: [
      "PowerPoint to PDF",
      "PPT to PDF",
      "PPTX to PDF",
      "presentation to PDF",
    ],
    priority: 0.8,
    index: false,
  },

  pdfToPowerpoint: {
    title: "PDF to PowerPoint Converter Online | MeetTools",
    description:
      "Convert PDF to PowerPoint with MeetTools. Transform PDF documents into editable PowerPoint presentations with convenient conversion options.",
    path: "/tools/pdf-powerpoint",
    keywords: [
      "PDF to PowerPoint",
      "PDF to PPT",
      "PDF to PPTX",
      "PDF presentation converter",
    ],
    priority: 0.8,
    index: false,
  },

  // =====================================
  // JPG CONVERSION
  // =====================================

  jpgToPdf: {
    title: "JPG to PDF Converter Online Free | MeetTools",
    description:
      "Convert JPG to PDF online for free with MeetTools. Turn your JPG images into PDF documents quickly with simple and easy conversion.",
    path: "/tools/jpg-pdf",
    keywords: [
      "JPG to PDF",
      "JPEG to PDF",
      "convert JPG to PDF",
      "image to PDF",
      "free JPG to PDF converter",
    ],
    priority: 0.8,
    index: true,
  },

  pdfToJpg: {
    title: "PDF to JPG Converter Online Free | MeetTools",
    description:
      "Convert PDF to JPG online for free with MeetTools. Extract PDF pages as JPG images with convenient image downloads.",
    path: "/tools/pdf-jpg",
    keywords: [
      "PDF to JPG",
      "PDF to JPEG",
      "convert PDF to JPG",
      "PDF page to image",
      "free PDF to JPG converter",
    ],
    priority: 0.8,
    index: true,
  },

  // =====================================
  // PNG CONVERSION
  // =====================================

  pngToPdf: {
    title: "PNG to PDF Converter Online Free | MeetTools",
    description:
      "Convert PNG to PDF online for free with MeetTools. Turn PNG images into PDF documents quickly and easily.",
    path: "/tools/png-pdf",
    keywords: [
      "PNG to PDF",
      "convert PNG to PDF",
      "image to PDF",
      "PNG document converter",
    ],
    priority: 0.8,
    index: false,
  },

  pdfToPng: {
    title: "PDF to PNG Converter Online Free | MeetTools",
    description:
      "Convert PDF to PNG online for free with MeetTools. Transform PDF pages into PNG images with high-quality image output.",
    path: "/tools/pdf-png",
    keywords: [
      "PDF to PNG",
      "convert PDF to PNG",
      "PDF page to PNG",
      "PDF image converter",
      "free PDF to PNG converter",
    ],
    priority: 0.8,
    index: true,
  },
} satisfies Record<string, SEOConfig>;

// =====================================
// SEO METADATA GENERATOR
// =====================================

export function generateSEOMetadata(
  config: SEOConfig
): Metadata {
  const canonicalUrl = `${BASE_URL}${config.path}`;

  return {
    title: config.title,
    description: config.description,
    keywords: config.keywords,

    alternates: {
      canonical: canonicalUrl,
    },

    robots: {
      index: config.index,
      follow: true,
      googleBot: {
        index: config.index,
        follow: true,
      },
    },

    openGraph: {
      type: "website",
      siteName: "MeetTools",
      url: canonicalUrl,
      title: config.title,
      description: config.description,
      images: [
        {
          url: `${BASE_URL}/images/og-image.png`,
          width: 1200,
          height: 630,
          alt: "MeetTools - Free Online Image Tools",
        },
      ],
    },

    twitter: {
      card: "summary_large_image",
      title: config.title,
      description: config.description,
      images: [`${BASE_URL}/images/og-image.png`],
    },
  };
}

// =====================================
// WEBSITE SEO CONSTANTS
// =====================================

export const SEO_BASE_URL = BASE_URL;

export const SEO_DEFAULT_IMAGE =
  `${BASE_URL}/images/og-image.png`;
