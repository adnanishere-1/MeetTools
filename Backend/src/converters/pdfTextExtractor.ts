
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import type { PDFDocumentProxy } from "pdfjs-dist/types/src/display/api";

// --------------------------------------------------
// Configuration
// --------------------------------------------------

const MAX_PDF_SIZE =
  Number(process.env.PDF_MAX_FILE_SIZE) || 100 * 1024 * 1024;

const MAX_PDF_PAGES =
  Number(process.env.PDF_MAX_PAGES) || 500;

const MAX_TEXT_ITEMS_PER_PAGE =
  Number(process.env.PDF_MAX_TEXT_ITEMS_PER_PAGE) || 100_000;

// --------------------------------------------------
// Types
// --------------------------------------------------

export interface ExtractedPdfTextItem {
  text: string;

  x: number;
  y: number;
  width: number;
  height: number;

  fontName: string;
  fontFamily: string;
  fontSize: number;

  bold: boolean;
  italic: boolean;

  direction: string;
  hasEOL: boolean;
}

export interface ExtractedPdfTextPage {
  pageNumber: number;
  width: number;
  height: number;
  items: ExtractedPdfTextItem[];
  fullText: string;
}

export interface PdfTextExtractionOptions {
  startPage?: number;
  endPage?: number;
}

export interface ExtractedPdfTextDocument {
  pageCount: number;
  extractedPageCount: number;
  pages: ExtractedPdfTextPage[];
  totalTextItems: number;
  fullText: string;
}

// --------------------------------------------------
// Internal PDF.js types
// --------------------------------------------------

interface PdfTextTransform extends Array<number> {
  0: number;
  1: number;
  2: number;
  3: number;
  4: number;
  5: number;
}

interface PdfTextItem {
  str?: string;
  dir?: string;
  width?: number;
  height?: number;
  transform?: PdfTextTransform;
  fontName?: string;
  hasEOL?: boolean;
}

interface PdfTextStyle {
  fontFamily?: string;
  ascent?: number;
  descent?: number;
  vertical?: boolean;
}

interface PdfViewport {
  width: number;
  height: number;

  convertToViewportRectangle(
    rectangle: number[]
  ): number[];
}

// --------------------------------------------------
// Validation
// --------------------------------------------------

function validatePdfBuffer(buffer: Buffer): void {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new Error("PDF input buffer is empty or invalid.");
  }

  if (buffer.length > MAX_PDF_SIZE) {
    throw new Error(
      "PDF exceeds the maximum supported file size."
    );
  }

  if (buffer.subarray(0, 5).toString("ascii") !== "%PDF-") {
    throw new Error("Invalid PDF file signature.");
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
    throw new Error(
      "PDF page range must contain integer values."
    );
  }

  if (
    startPage < 1 ||
    endPage < startPage ||
    endPage > pageCount
  ) {
    throw new Error("Invalid PDF page range.");
  }
}

// --------------------------------------------------
// Font helpers
// --------------------------------------------------

function normalizeFontFamily(
  fontName: string,
  fontFamily: string
): string {
  let family = fontFamily || fontName || "Arial";

  family = family
    .replace(/^[A-Z]{6}\+/, "")
    .replace(/[-_](Bold|Italic|Regular|Light|Medium|Black|Oblique).*$/i, "")
    .replace(/,.*/, "")
    .trim();

  return family || "Arial";
}

function detectBold(
  fontName: string,
  fontFamily: string
): boolean {
  const value = `${fontName} ${fontFamily}`;

  return /bold|black|heavy|demi|semibold/i.test(value);
}

function detectItalic(
  fontName: string,
  fontFamily: string
): boolean {
  const value = `${fontName} ${fontFamily}`;

  return /italic|oblique|slanted/i.test(value);
}

// --------------------------------------------------
// Text item conversion
// --------------------------------------------------

function getTextPosition(
  item: PdfTextItem,
  viewport: PdfViewport
): {
  x: number;
  y: number;
  width: number;
  height: number;
  fontSize: number;
} | null {
  const transform = item.transform;

  if (!transform || transform.length < 6) {
    return null;
  }

  const [a, b, c, d, e, f] = transform;

  if (![a, b, c, d, e, f].every(Number.isFinite)) {
    return null;
  }

  const textWidth = Number(item.width) || 0;
  const fontSize = Math.hypot(a, b);

  const rawHeight =
    Number(item.height) ||
    Math.hypot(c, d) ||
    fontSize;

  if (
    !Number.isFinite(fontSize) ||
    fontSize <= 0 ||
    textWidth < 0 ||
    rawHeight <= 0
  ) {
    return null;
  }

  const rectangle = viewport.convertToViewportRectangle([
    e,
    f,
    e + textWidth,
    f + rawHeight,
  ]);

  if (
    rectangle.length < 4 ||
    !rectangle.every(Number.isFinite)
  ) {
    return null;
  }

  const x1 = Math.min(rectangle[0], rectangle[2]);
  const x2 = Math.max(rectangle[0], rectangle[2]);

  const y1 = Math.min(rectangle[1], rectangle[3]);
  const y2 = Math.max(rectangle[1], rectangle[3]);

  return {
    x: x1,
    y: y1,
    width: x2 - x1,
    height: y2 - y1,
    fontSize,
  };
}

function convertTextItem(
  item: PdfTextItem,
  styles: Record<string, PdfTextStyle>,
  viewport: PdfViewport
): ExtractedPdfTextItem | null {
  const text = item.str ?? "";

  if (!text.trim()) {
    return null;
  }

  const fontName = item.fontName ?? "Unknown";
  const style = styles[fontName];

  const rawFontFamily =
    style?.fontFamily ?? fontName;

  const fontFamily = normalizeFontFamily(
    fontName,
    rawFontFamily
  );

  const position = getTextPosition(item, viewport);

  if (!position) {
    return null;
  }

  return {
    text,

    x: position.x,
    y: position.y,
    width: position.width,
    height: position.height,

    fontName,
    fontFamily,
    fontSize: position.fontSize,

    bold: detectBold(fontName, rawFontFamily),
    italic: detectItalic(fontName, rawFontFamily),

    direction: item.dir ?? "ltr",
    hasEOL: item.hasEOL === true,
  };
}

// --------------------------------------------------
// Extract one page
// --------------------------------------------------

async function extractSinglePage(
  pdf: PDFDocumentProxy,
  pageNumber: number
): Promise<ExtractedPdfTextPage> {
  const page = await pdf.getPage(pageNumber);

  try {
    const viewport = page.getViewport({
      scale: 1,
    }) as PdfViewport;

    const textContent = await page.getTextContent({
      includeMarkedContent: false,
    });

    const styles =
      (textContent.styles ?? {}) as Record<
        string,
        PdfTextStyle
      >;

    // PDF.js may include marked-content objects in its item array.
    // Only objects containing a string are processed.
    const rawItems = textContent.items as unknown as PdfTextItem[];

    if (rawItems.length > MAX_TEXT_ITEMS_PER_PAGE) {
      throw new Error(
        `Page ${pageNumber} contains too many text items.`
      );
    }

    const extractedItems: ExtractedPdfTextItem[] = [];

    for (const item of rawItems) {
      if (!item || typeof item.str !== "string") {
        continue;
      }

      const extracted = convertTextItem(
        item,
        styles,
        viewport
      );

      if (extracted) {
        extractedItems.push(extracted);
      }
    }

    const fullText = extractedItems
      .map((item) => item.text)
      .join(" ");

    return {
      pageNumber,
      width: viewport.width,
      height: viewport.height,
      items: extractedItems,
      fullText,
    };
  } finally {
    page.cleanup();
  }
}

// --------------------------------------------------
// Extract complete PDF text
// --------------------------------------------------

export async function extractPdfText(
  inputBuffer: Buffer,
  options: PdfTextExtractionOptions = {}
): Promise<ExtractedPdfTextDocument> {
  validatePdfBuffer(inputBuffer);

  const loadingTask = getDocument({
    data: new Uint8Array(inputBuffer),
    isEvalSupported: false,
    useSystemFonts: true,
  });

  let pdf: PDFDocumentProxy | undefined;

  try {
    pdf = await loadingTask.promise;

    const pageCount = pdf.numPages;

    if (
      !Number.isInteger(pageCount) ||
      pageCount < 1
    ) {
      throw new Error("PDF contains no valid pages.");
    }

    if (pageCount > MAX_PDF_PAGES) {
      throw new Error(
        `PDF exceeds the maximum limit of ${MAX_PDF_PAGES} pages.`
      );
    }

    const startPage = options.startPage ?? 1;
    const endPage = options.endPage ?? pageCount;

    validatePageRange(
      startPage,
      endPage,
      pageCount
    );

    const pages: ExtractedPdfTextPage[] = [];
    let totalTextItems = 0;

    for (
      let pageNumber = startPage;
      pageNumber <= endPage;
      pageNumber++
    ) {
      const extractedPage = await extractSinglePage(
        pdf,
        pageNumber
      );

      totalTextItems += extractedPage.items.length;
      pages.push(extractedPage);
    }

    return {
      pageCount,
      extractedPageCount: pages.length,
      pages,
      totalTextItems,
      fullText: pages
        .map((page) => page.fullText)
        .join("\n\n"),
    };
  } catch (error: unknown) {
    const message =
      error instanceof Error
        ? error.message
        : "Text extraction failed.";

    throw new Error(
      `PDF text extraction failed: ${message}`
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
// Extract text from one page
// --------------------------------------------------

export async function extractPdfPageText(
  inputBuffer: Buffer,
  pageNumber: number
): Promise<ExtractedPdfTextPage> {
  const result = await extractPdfText(
    inputBuffer,
    {
      startPage: pageNumber,
      endPage: pageNumber,
    }
  );

  const page = result.pages[0];

  if (!page) {
    throw new Error(
      `Could not extract text from page ${pageNumber}.`
    );
  }

  return page;
}
