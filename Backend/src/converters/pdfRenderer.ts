
import { createCanvas } from "@napi-rs/canvas";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import type { PDFDocumentProxy } from "pdfjs-dist/types/src/display/api";
import path from "node:path";
import { createRequire } from "node:module";

// --------------------------------------------------
// Configuration
// --------------------------------------------------

const DEFAULT_RENDER_SCALE = 3;
const MIN_RENDER_SCALE = 2;
const MAX_RENDER_SCALE = 4;

const MAX_PAGE_PIXELS =
  Number(process.env.PDF_MAX_RENDER_PIXELS) ||
  100_000_000;

const MAX_PAGE_DIMENSION =
  Number(process.env.PDF_MAX_RENDER_DIMENSION) ||
  20_000;

const MAX_TOTAL_RENDERED_BYTES =
  Number(process.env.PDF_MAX_RENDERED_BYTES) ||
  512 * 1024 * 1024;

// --------------------------------------------------
// Types
// --------------------------------------------------

export interface RenderedPdfPage {
  pageNumber: number;

  // Original PDF dimensions in points.
  width: number;
  height: number;

  // Actual rendered image dimensions in pixels.
  pixelWidth: number;
  pixelHeight: number;

  image: Buffer;
  mimeType: "image/png";
}

export interface PdfRenderOptions {
  scale?: number;
  startPage?: number;
  endPage?: number;
  maxTotalBytes?: number;
}

export interface RenderedPdfDocument {
  pageCount: number;
  renderedPageCount: number;
  pages: RenderedPdfPage[];
  totalImageBytes: number;
}

// --------------------------------------------------
// PDF.js asset paths (CommonJS compatible)
// --------------------------------------------------

const pdfRequire = createRequire(__filename);

const pdfJsPackagePath = path.dirname(
  pdfRequire.resolve("pdfjs-dist/package.json")
);

const standardFontDataUrl = path.join(
  pdfJsPackagePath,
  "standard_fonts/"
);

const cMapUrl = path.join(
  pdfJsPackagePath,
  "cmaps/"
);

// --------------------------------------------------
// Helpers
// --------------------------------------------------

function getRenderScale(scale?: number): number {
  const environmentScale = Number(
    process.env.PDF_RENDER_SCALE
  );

  const requestedScale =
    scale ??
    (Number.isFinite(environmentScale) &&
    environmentScale > 0
      ? environmentScale
      : DEFAULT_RENDER_SCALE);

  if (!Number.isFinite(requestedScale)) {
    return DEFAULT_RENDER_SCALE;
  }

  return Math.max(
    MIN_RENDER_SCALE,
    Math.min(MAX_RENDER_SCALE, requestedScale)
  );
}

function validateBuffer(buffer: Buffer): void {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new Error("Invalid or empty PDF buffer.");
  }

  if (
    buffer.subarray(0, 5).toString("ascii") !== "%PDF-"
  ) {
    throw new Error("Input file is not a valid PDF.");
  }
}

function validatePageRange(
  startPage: number,
  endPage: number,
  pageCount: number
): void {
  if (
    !Number.isInteger(startPage) ||
    !Number.isInteger(endPage)
  ) {
    throw new Error("Page range must use integers.");
  }

  if (
    startPage < 1 ||
    endPage < startPage ||
    endPage > pageCount
  ) {
    throw new Error("Invalid PDF page range.");
  }
}

function validateDimensions(
  width: number,
  height: number
): void {
  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width <= 0 ||
    height <= 0
  ) {
    throw new Error("Invalid PDF page dimensions.");
  }

  if (
    width > MAX_PAGE_DIMENSION ||
    height > MAX_PAGE_DIMENSION
  ) {
    throw new Error(
      "PDF page dimensions exceed the rendering limit."
    );
  }

  const pixels = width * height;

  if (
    !Number.isFinite(pixels) ||
    pixels > MAX_PAGE_PIXELS
  ) {
    throw new Error(
      "PDF page exceeds the maximum rendering pixel limit."
    );
  }
}

// --------------------------------------------------
// Render one PDF page
// --------------------------------------------------

async function renderSinglePage(
  pdf: PDFDocumentProxy,
  pageNumber: number,
  scale: number
): Promise<RenderedPdfPage> {
  const page = await pdf.getPage(pageNumber);

  try {
    const originalViewport = page.getViewport({
      scale: 1,
    });

    const renderViewport = page.getViewport({
      scale,
    });

    const pixelWidth = Math.ceil(
      renderViewport.width
    );

    const pixelHeight = Math.ceil(
      renderViewport.height
    );

    validateDimensions(pixelWidth, pixelHeight);

    const canvas = createCanvas(
      pixelWidth,
      pixelHeight
    );

    const context = canvas.getContext("2d");

    context.fillStyle = "#FFFFFF";

    context.fillRect(
      0,
      0,
      pixelWidth,
      pixelHeight
    );

    await page.render({
      canvas: canvas as never,
      canvasContext: context as never,
      viewport: renderViewport,
    } as never).promise;

    const image = canvas.toBuffer("image/png");

    if (!image || image.length === 0) {
      throw new Error(
        `Failed to render PDF page ${pageNumber}.`
      );
    }

    return {
      pageNumber,

      width: originalViewport.width,
      height: originalViewport.height,

      pixelWidth,
      pixelHeight,

      image,
      mimeType: "image/png",
    };
  } finally {
    page.cleanup();
  }
}

// --------------------------------------------------
// Render complete PDF or selected page range
// --------------------------------------------------

export async function renderPdfPages(
  inputBuffer: Buffer,
  options: PdfRenderOptions = {}
): Promise<RenderedPdfDocument> {
  validateBuffer(inputBuffer);

  const scale = getRenderScale(options.scale);

  const maxTotalBytes =
    options.maxTotalBytes ??
    MAX_TOTAL_RENDERED_BYTES;

  if (
    !Number.isSafeInteger(maxTotalBytes) ||
    maxTotalBytes <= 0
  ) {
    throw new Error(
      "Invalid maximum rendered output size."
    );
  }

  const loadingTask = getDocument({
    data: new Uint8Array(inputBuffer),

    standardFontDataUrl,
    cMapUrl,

    cMapPacked: true,
    useSystemFonts: true,
    isEvalSupported: false,
    stopAtErrors: false,
  });

  let pdf: PDFDocumentProxy | undefined;

  try {
    pdf = await loadingTask.promise;

    const pageCount = pdf.numPages;

    const startPage = options.startPage ?? 1;
    const endPage = options.endPage ?? pageCount;

    validatePageRange(
      startPage,
      endPage,
      pageCount
    );

    const pages: RenderedPdfPage[] = [];

    let totalImageBytes = 0;

    for (
      let pageNumber = startPage;
      pageNumber <= endPage;
      pageNumber++
    ) {
      const renderedPage = await renderSinglePage(
        pdf,
        pageNumber,
        scale
      );

      totalImageBytes += renderedPage.image.length;

      if (totalImageBytes > maxTotalBytes) {
        throw new Error(
          "Rendered PDF images exceed the maximum total output size."
        );
      }

      pages.push(renderedPage);
    }

    return {
      pageCount,
      renderedPageCount: pages.length,
      pages,
      totalImageBytes,
    };
  } catch (error: unknown) {
    const message =
      error instanceof Error
        ? error.message
        : "PDF rendering failed.";

    throw new Error(
      `PDF rendering failed: ${message}`,
      { cause: error }
    );
  } finally {
    if (pdf) {
      await pdf.destroy().catch(() => undefined);
    } else {
      await loadingTask.destroy().catch(() => undefined);
    }
  }
}

// --------------------------------------------------
// Render a single page
// --------------------------------------------------

export async function renderPdfPage(
  inputBuffer: Buffer,
  pageNumber: number,
  scale?: number
): Promise<RenderedPdfPage> {
  const result = await renderPdfPages(
    inputBuffer,
    {
      scale,
      startPage: pageNumber,
      endPage: pageNumber,
    }
  );

  const page = result.pages[0];

  if (!page) {
    throw new Error(
      `Could not render PDF page ${pageNumber}.`
    );
  }

  return page;
}
