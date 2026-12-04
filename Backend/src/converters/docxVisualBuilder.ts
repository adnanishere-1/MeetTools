
import {
  AlignmentType,
  Document,
  ImageRun,
  Packer,
  Paragraph,
  SectionType,
} from "docx";

import type {
  RenderedPdfDocument,
  RenderedPdfPage,
} from "./pdfRenderer.js";

// --------------------------------------------------
// Types
// --------------------------------------------------

export interface DocxVisualBuilderOptions {
  /**
   * Output document title.
   */
  title?: string;

  /**
   * Image quality setting.
   *
   * PDF renderer should preferably render
   * pages at scale 2 or higher.
   */
  imageType?: "png" | "jpg";

  /**
   * Optional compression quality for JPEG.
   * Used only if the supplied images are JPEG.
   */
  jpegQuality?: number;

  /**
   * Maximum allowed image width in pixels.
   */
  maxImageWidth?: number;

  /**
   * Maximum allowed image height in pixels.
   */
  maxImageHeight?: number;

  /**
   * Maximum total output image bytes.
   */
  maxTotalImageBytes?: number;
}

interface NormalizedOptions {
  title: string;
  maxImageWidth: number;
  maxImageHeight: number;
  maxTotalImageBytes: number;
}

// --------------------------------------------------
// Configuration
// --------------------------------------------------

const DEFAULT_OPTIONS: NormalizedOptions = {
  title: "Converted PDF Document",

  maxImageWidth: 20000,
  maxImageHeight: 20000,

  maxTotalImageBytes: 512 * 1024 * 1024,
};

const TWIPS_PER_POINT = 20;
const PIXELS_PER_POINT = 96 / 72;

// --------------------------------------------------
// Validation helpers
// --------------------------------------------------

function normalizeOptions(
  options: DocxVisualBuilderOptions = {}
): NormalizedOptions {
  const normalized = {
    ...DEFAULT_OPTIONS,

    title:
      options.title?.trim() ||
      DEFAULT_OPTIONS.title,

    maxImageWidth:
      options.maxImageWidth ??
      DEFAULT_OPTIONS.maxImageWidth,

    maxImageHeight:
      options.maxImageHeight ??
      DEFAULT_OPTIONS.maxImageHeight,

    maxTotalImageBytes:
      options.maxTotalImageBytes ??
      DEFAULT_OPTIONS.maxTotalImageBytes,
  };

  if (
    !Number.isFinite(normalized.maxImageWidth) ||
    normalized.maxImageWidth <= 0
  ) {
    throw new Error(
      "Invalid maximum image width."
    );
  }

  if (
    !Number.isFinite(normalized.maxImageHeight) ||
    normalized.maxImageHeight <= 0
  ) {
    throw new Error(
      "Invalid maximum image height."
    );
  }

  if (
    !Number.isFinite(normalized.maxTotalImageBytes) ||
    normalized.maxTotalImageBytes <= 0
  ) {
    throw new Error(
      "Invalid maximum image byte limit."
    );
  }

  return normalized;
}

function validateRenderedPage(
  page: RenderedPdfPage,
  pageNumber: number,
  options: NormalizedOptions
): void {
  if (!Buffer.isBuffer(page.image)) {
    throw new Error(
      `Page ${pageNumber}: rendered image must be a Buffer.`
    );
  }

  if (page.image.length === 0) {
    throw new Error(
      `Page ${pageNumber}: rendered image is empty.`
    );
  }

  if (
    !Number.isFinite(page.width) ||
    !Number.isFinite(page.height) ||
    page.width <= 0 ||
    page.height <= 0
  ) {
    throw new Error(
      `Page ${pageNumber}: invalid page dimensions.`
    );
  }

  if (
    page.width > options.maxImageWidth ||
    page.height > options.maxImageHeight
  ) {
    throw new Error(
      `Page ${pageNumber}: image dimensions exceed configured limits.`
    );
  }

  if (
    page.image.length > options.maxTotalImageBytes
  ) {
    throw new Error(
      `Page ${pageNumber}: image exceeds maximum size.`
    );
  }

  // PNG signature
  const isPng =
    page.image.length >= 8 &&
    page.image[0] === 0x89 &&
    page.image[1] === 0x50 &&
    page.image[2] === 0x4e &&
    page.image[3] === 0x47 &&
    page.image[4] === 0x0d &&
    page.image[5] === 0x0a &&
    page.image[6] === 0x1a &&
    page.image[7] === 0x0a;

  // JPEG signature
  const isJpeg =
    page.image.length >= 3 &&
    page.image[0] === 0xff &&
    page.image[1] === 0xd8 &&
    page.image[2] === 0xff;

  if (!isPng && !isJpeg) {
    throw new Error(
      `Page ${pageNumber}: unsupported image format. Expected PNG or JPEG.`
    );
  }
}

// --------------------------------------------------
// Page dimension conversion
// --------------------------------------------------

function pointsToTwips(points: number): number {
  return Math.max(
    1,
    Math.round(points * TWIPS_PER_POINT)
  );
}

function pointsToPixels(points: number): number {
  return Math.max(
    1,
    Math.round(points * PIXELS_PER_POINT)
  );
}

// --------------------------------------------------
// Create page image paragraph
// --------------------------------------------------

function createPageImageParagraph(
  page: RenderedPdfPage
): Paragraph {
  const width = pointsToPixels(page.width);
  const height = pointsToPixels(page.height);

  return new Paragraph({
    alignment: AlignmentType.CENTER,

    spacing: {
      before: 0,
      after: 0,
      line: 240,
      lineRule: "exact",
    },

    indent: {
      left: 0,
      right: 0,
    },

    children: [
      new ImageRun({
        data: page.image,

        transformation: {
          width,
          height,
        },

        type: page.image[0] === 0xff
          ? "jpg"
          : "png",
      }),
    ],
  });
}

// --------------------------------------------------
// Create one Word section per PDF page
// --------------------------------------------------

function createPageSection(
  page: RenderedPdfPage,
  pageNumber: number
) {
  const pageWidth = pointsToTwips(page.width);
  const pageHeight = pointsToTwips(page.height);

  return {
    properties: {
      type: SectionType.NEXT_PAGE,

      page: {
        size: {
          width: pageWidth,
          height: pageHeight,
        },

        margin: {
          top: 0,
          bottom: 0,
          left: 0,
          right: 0,

          header: 0,
          footer: 0,
          gutter: 0,
        },
      },
    },

    children: [
      createPageImageParagraph(page),
    ],
  };
}

// --------------------------------------------------
// Validate complete rendered document
// --------------------------------------------------

function validateRenderedDocument(
  document: RenderedPdfDocument,
  options: NormalizedOptions
): void {
  if (!document || !Array.isArray(document.pages)) {
    throw new Error(
      "Invalid rendered PDF document."
    );
  }

  if (document.pages.length === 0) {
    throw new Error(
      "PDF document contains no rendered pages."
    );
  }

  let totalBytes = 0;

  for (
    let index = 0;
    index < document.pages.length;
    index++
  ) {
    const page = document.pages[index];

    validateRenderedPage(
      page,
      index + 1,
      options
    );

    totalBytes += page.image.length;

    if (totalBytes > options.maxTotalImageBytes) {
      throw new Error(
        "Total rendered PDF images exceed the configured size limit."
      );
    }
  }
}

// --------------------------------------------------
// Public API
// --------------------------------------------------

export async function buildVisualDocx(
  renderedDocument: RenderedPdfDocument,
  userOptions: DocxVisualBuilderOptions = {}
): Promise<Buffer> {
  const options = normalizeOptions(userOptions);

  validateRenderedDocument(
    renderedDocument,
    options
  );

  const [firstPage, ...remainingPages] =
    renderedDocument.pages;

  const sections = [
    createPageSection(firstPage, 1),

    ...remainingPages.map(
      (page, index) =>
        createPageSection(page, index + 2)
    ),
  ];

  const doc = new Document({
    title: options.title,

    creator: "PDF to Word Converter",

    description:
      "Visual PDF to Word conversion.",

    sections,
  });

  const output = await Packer.toBuffer(doc);

  if (!Buffer.isBuffer(output) || output.length === 0) {
    throw new Error(
      "Failed to generate visual DOCX document."
    );
  }

  return output;
}
