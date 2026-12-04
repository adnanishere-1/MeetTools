import {
  PDFiumLibrary,
  type PDFiumPageRenderOptions,
} from "@hyzyla/pdfium";

import sharp from "sharp";
import path from "node:path";
import { pathToFileURL } from "node:url";
import fs from "node:fs";

// ============================================================
// TYPES
// ============================================================

export type DocumentBlockType =
  | "title"
  | "heading"
  | "subheading"
  | "paragraph"
  | "bullet"
  | "numbered"
  | "tableRow";

export type DocumentBlock = {
  type: DocumentBlockType;
  text: string;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  fontSize?: number;
  fontFamily?: string;
  fontName?: string;
  bold?: boolean;
  italic?: boolean;
  direction?: "ltr" | "rtl";
  alignment?: "left" | "center" | "right";
  listLevel?: number;
  listMarker?: string;
  cells?: string[];
  ascent?: number;
  descent?: number;
};

export type ConvertedPdfPage = {
  pageNumber: number;
  width: number;
  height: number;
  image: Buffer;
  blocks: DocumentBlock[];
  extractedText: string;
  usedOcr: false;
};

export type ConvertedPdfDocument = {
  pages: ConvertedPdfPage[];
};

type PdfTextTransform = [
  number,
  number,
  number,
  number,
  number,
  number
];

type PdfTextStyle = {
  fontFamily?: string;
  ascent?: number;
  descent?: number;
  vertical?: boolean;
};

type PdfTextItem = {
  str?: string;
  transform?: number[];
  width?: number;
  height?: number;
  fontName?: string;
  dir?: string;
  hasEOL?: boolean;
};

type TextItem = {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  fontSize: number;
  fontName: string;
  fontFamily: string;
  bold: boolean;
  italic: boolean;
  direction: "ltr" | "rtl";
  ascent?: number;
  descent?: number;
  hasEOL: boolean;
};

type TextLine = {
  items: TextItem[];
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  fontSize: number;
  fontName: string;
  fontFamily: string;
  bold: boolean;
  italic: boolean;
  direction: "ltr" | "rtl";
  ascent?: number;
  descent?: number;
};

// ============================================================
// CONFIGURATION
// ============================================================

const RENDER_SCALE = Math.max(
  2,
  Math.min(4, Number(process.env.PDF_RENDER_SCALE) || 2)
);

const MAX_PDF_PAGES = 500;
const MAX_RENDER_PIXELS = 100_000_000;
const MAX_RENDER_DIMENSION = 20_000;
const MAX_PDF_BUFFER_SIZE = 100 * 1024 * 1024;

const PDFJS_ROOT = path.join(
  process.cwd(),
  "node_modules",
  "pdfjs-dist"
);

const STANDARD_FONTS_DIR = path.join(
  PDFJS_ROOT,
  "standard_fonts"
);

const CMAPS_DIR = path.join(
  PDFJS_ROOT,
  "cmaps"
);

function getDirectoryUrl(directory: string): string {
  if (!fs.existsSync(directory)) {
    throw new Error(
      `Required PDF.js directory not found: ${directory}`
    );
  }

  return pathToFileURL(
    `${directory}${path.sep}`
  ).href;
}

const STANDARD_FONTS_URL =
  getDirectoryUrl(STANDARD_FONTS_DIR);

const CMAPS_URL =
  getDirectoryUrl(CMAPS_DIR);

// ============================================================
// PDF.JS DYNAMIC IMPORT
// PDF.js is used only for text extraction.
// PDFium is used for visual rendering.
// ============================================================

type PdfJsModule = typeof import(
  "pdfjs-dist/legacy/build/pdf.mjs"
);

let pdfJsModulePromise: Promise<PdfJsModule> | null = null;

async function getPdfJs(): Promise<PdfJsModule> {
  if (!pdfJsModulePromise) {
    pdfJsModulePromise = import(
      "pdfjs-dist/legacy/build/pdf.mjs"
    );
  }

  return pdfJsModulePromise;
}

// ============================================================
// TEXT HELPERS
// ============================================================

function cleanText(value: string): string {
  return value
    .replace(/\u0000/g, "")
    .replace(/\r/g, "")
    .replace(/[ \t]+/g, " ")
    .trim();
}

function isFiniteNumber(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isFinite(value)
  );
}

function getTransform(
  transform?: number[]
): PdfTextTransform {
  if (
    !Array.isArray(transform) ||
    transform.length < 6 ||
    !transform.every(Number.isFinite)
  ) {
    return [1, 0, 0, 1, 0, 0];
  }

  return [
    transform[0],
    transform[1],
    transform[2],
    transform[3],
    transform[4],
    transform[5],
  ];
}

function normalizeFontFamily(value?: string): string {
  if (!value) return "Arial";

  const normalized = value
    .replace(/["']/g, "")
    .replace(/^[A-Z]{6}\+/, "")
    .replace(/[-_](Bold|Italic|Regular|Light|Medium|Black|Oblique).*$/i, "")
    .trim();

  return normalized || "Arial";
}

function detectBold(fontName: string): boolean {
  return /\b(bold|black|heavy|demi|semibold)\b/i.test(
    fontName
  );
}

function detectItalic(fontName: string): boolean {
  return /\b(italic|oblique|slanted)\b/i.test(
    fontName
  );
}

function getFontSize(
  transform: PdfTextTransform,
  itemHeight?: number
): number {
  const verticalScale = Math.hypot(
    transform[2],
    transform[3]
  );

  const horizontalScale = Math.hypot(
    transform[0],
    transform[1]
  );

  const result =
    verticalScale ||
    horizontalScale ||
    (isFiniteNumber(itemHeight)
      ? Math.abs(itemHeight)
      : 0);

  return Math.max(1, Math.min(200, result));
}

// ============================================================
// TEXT NORMALIZATION
// ============================================================

function normalizeTextItem(
  item: PdfTextItem,
  styles: Record<string, PdfTextStyle>
): TextItem | null {
  if (
    typeof item.str !== "string" ||
    !item.str.trim()
  ) {
    return null;
  }

  const transform = getTransform(item.transform);
  const fontName = item.fontName || "";
  const style = styles[fontName] || {};

  const fontSize = getFontSize(
    transform,
    item.height
  );

  return {
    text: item.str,

    x: transform[4],
    y: transform[5],

    width: isFiniteNumber(item.width)
      ? Math.abs(item.width)
      : 0,

    height: Math.max(
      isFiniteNumber(item.height)
        ? Math.abs(item.height)
        : fontSize,
      fontSize * 0.5
    ),

    fontSize,
    fontName,

    fontFamily: normalizeFontFamily(
      style.fontFamily
    ),

    bold: detectBold(fontName),
    italic: detectItalic(fontName),

    direction:
      item.dir === "rtl" ? "rtl" : "ltr",

    ascent: isFiniteNumber(style.ascent)
      ? style.ascent
      : undefined,

    descent: isFiniteNumber(style.descent)
      ? style.descent
      : undefined,

    hasEOL: item.hasEOL === true,
  };
}

// ============================================================
// LINE GROUPING
// ============================================================

function getLineTolerance(
  a: TextItem,
  b: TextItem
): number {
  return Math.max(
    1.5,
    Math.min(
      5,
      Math.min(a.fontSize, b.fontSize) * 0.25
    )
  );
}

function joinItems(items: TextItem[]): string {
  let result = "";
  let previous: TextItem | undefined;

  for (const item of items) {
    if (!item.text) continue;

    if (!previous) {
      result = item.text;
      previous = item;
      continue;
    }

    const gap =
      item.direction === "rtl"
        ? previous.x - (item.x + item.width)
        : item.x - (previous.x + previous.width);

    const threshold = Math.max(
      0.8,
      ((previous.fontSize + item.fontSize) / 2) * 0.12
    );

    if (
      gap > threshold &&
      !/\s$/.test(result) &&
      !/^\s/.test(item.text)
    ) {
      result += " ";
    }

    result += item.text;
    previous = item;
  }

  return cleanText(result);
}

function groupItemsIntoLines(
  items: TextItem[]
): TextLine[] {
  const sorted = [...items].sort((a, b) => {
    if (Math.abs(b.y - a.y) > 1) {
      return b.y - a.y;
    }

    return a.x - b.x;
  });

  const lines: TextLine[] = [];

  for (const item of sorted) {
    let match: TextLine | undefined;
    let distance = Infinity;

    for (const line of lines) {
      const diff = Math.abs(line.y - item.y);

      const tolerance = getLineTolerance(
        line.items[0],
        item
      );

      if (diff <= tolerance && diff < distance) {
        match = line;
        distance = diff;
      }
    }

    if (match) {
      match.items.push(item);

      match.y =
        match.items.reduce(
          (sum, current) => sum + current.y,
          0
        ) / match.items.length;

      match.x = Math.min(match.x, item.x);

      const right = Math.max(
        ...match.items.map(
          (current) => current.x + current.width
        )
      );

      match.width = right - match.x;

      match.height = Math.max(
        match.height,
        item.height
      );

      match.fontSize = Math.max(
        match.fontSize,
        item.fontSize
      );

      match.bold ||= item.bold;
      match.italic ||= item.italic;
    } else {
      lines.push({
        items: [item],
        text: "",
        x: item.x,
        y: item.y,
        width: item.width,
        height: item.height,
        fontSize: item.fontSize,
        fontName: item.fontName,
        fontFamily: item.fontFamily,
        bold: item.bold,
        italic: item.italic,
        direction: item.direction,
        ascent: item.ascent,
        descent: item.descent,
      });
    }
  }

  for (const line of lines) {
    line.items.sort((a, b) =>
      line.direction === "rtl"
        ? b.x - a.x
        : a.x - b.x
    );

    line.text = joinItems(line.items);

    line.x = Math.min(
      ...line.items.map((item) => item.x)
    );

    const right = Math.max(
      ...line.items.map(
        (item) => item.x + item.width
      )
    );

    line.width = Math.max(0, right - line.x);

    line.fontSize = Math.max(
      ...line.items.map((item) => item.fontSize)
    );

    line.height = Math.max(
      ...line.items.map((item) => item.height)
    );
  }

  return lines.sort(
    (a, b) => b.y - a.y || a.x - b.x
  );
}

// ============================================================
// READING ORDER
// ============================================================

function orderLines(lines: TextLine[]): TextLine[] {
  return [...lines].sort((a, b) => {
    const verticalDifference = b.y - a.y;

    if (Math.abs(verticalDifference) > 1) {
      return verticalDifference;
    }

    return a.x - b.x;
  });
}

// ============================================================
// CLASSIFICATION
// ============================================================

function getMedian(values: number[]): number {
  if (!values.length) return 0;

  const sorted = [...values].sort(
    (a, b) => a - b
  );

  const middle = Math.floor(sorted.length / 2);

  return sorted.length % 2
    ? sorted[middle]
    : (sorted[middle - 1] + sorted[middle]) / 2;
}

function classifyHeading(
  line: TextLine,
  index: number,
  medianFontSize: number,
  previousLine?: TextLine
): DocumentBlockType {
  const text = line.text;

  const ratio =
    medianFontSize > 0
      ? line.fontSize / medianFontSize
      : 1;

  const shortLine = text.length < 100;

  const gapAbove = previousLine
    ? previousLine.y - line.y
    : 0;

  if (
    index === 0 &&
    text.length < 120 &&
    ratio >= 1.35
  ) {
    return "title";
  }

  if (shortLine && ratio >= 1.4) {
    return "heading";
  }

  if (
    shortLine &&
    ratio >= 1.15 &&
    (line.bold || gapAbove > line.fontSize)
  ) {
    return "subheading";
  }

  if (
    shortLine &&
    line.bold &&
    /^[A-Z0-9][A-Z0-9\s:&/-]{2,}$/.test(text)
  ) {
    return "heading";
  }

  return "paragraph";
}

// ============================================================
// LIST DETECTION
// ============================================================

function detectList(
  text: string
): {
  type: "bullet" | "numbered";
  text: string;
  level: number;
  marker: string;
} | null {
  const patterns = [
    /^(\s*)([•●▪◦‣⁃❖◆◇\-*])\s+(.+)$/,
    /^(\s*)(\d{1,3}[.)])\s+(.+)$/,
    /^(\s*)([a-zA-Z][.)])\s+(.+)$/,
    /^(\s*)([ivxlcdmIVXLCDM]{1,6}[.)])\s+(.+)$/,
  ];

  for (const pattern of patterns) {
    const match = text.match(pattern);

    if (!match) continue;

    const indentation = match[1].length;
    const marker = match[2];
    const content = match[3];

    const level = Math.min(
      3,
      Math.floor(indentation / 2)
    );

    const isBullet =
      /^[•●▪◦‣⁃❖◆◇\-*]$/.test(marker);

    return {
      type: isBullet ? "bullet" : "numbered",
      text: content.trim(),
      level,
      marker,
    };
  }

  return null;
}

// ============================================================
// TABLE DETECTION
// ============================================================

function detectTableCells(
  line: TextLine
): string[] | null {
  const items = [...line.items].sort(
    (a, b) => a.x - b.x
  );

  if (items.length < 3) return null;

  const cells: string[] = [];
  let current = "";
  let previous: TextItem | undefined;

  for (const item of items) {
    if (previous) {
      const gap =
        item.x - (previous.x + previous.width);

      const threshold = Math.max(
        12,
        line.fontSize * 1.5
      );

      if (gap > threshold) {
        cells.push(cleanText(current));
        current = "";
      } else if (current) {
        current += " ";
      }
    }

    current += item.text;
    previous = item;
  }

  cells.push(cleanText(current));

  if (
    cells.length >= 2 &&
    cells.every((cell) => cell.length > 0)
  ) {
    return cells;
  }

  return null;
}

// ============================================================
// PARAGRAPH GROUPING
// ============================================================

function shouldJoinParagraph(
  previous: TextLine,
  current: TextLine,
  pageWidth: number
): boolean {
  const verticalGap = previous.y - current.y;

  const lineHeight = Math.max(
    previous.height,
    current.height,
    previous.fontSize
  );

  const horizontalDifference = Math.abs(
    previous.x - current.x
  );

  const sameFont =
    Math.abs(
      previous.fontSize - current.fontSize
    ) <= 1.5;

  const sameStyle =
    previous.bold === current.bold &&
    previous.italic === current.italic;

  const reasonableGap =
    verticalGap > 0 &&
    verticalGap <= lineHeight * 1.8;

  const aligned =
    horizontalDifference <=
    Math.max(8, previous.fontSize * 1.2);

  const notHeading =
    current.text.length > 60 &&
    !current.bold;

  return (
    reasonableGap &&
    aligned &&
    sameFont &&
    sameStyle &&
    notHeading &&
    previous.x < pageWidth * 0.9
  );
}

// ============================================================
// ALIGNMENT DETECTION
// ============================================================

function detectAlignment(
  line: TextLine,
  pageWidth: number
): "left" | "center" | "right" {
  const pageCenter = pageWidth / 2;
  const lineCenter = line.x + line.width / 2;

  const centerDifference = Math.abs(
    pageCenter - lineCenter
  );

  if (
    centerDifference <= pageWidth * 0.04 &&
    line.width < pageWidth * 0.85
  ) {
    return "center";
  }

  if (
    line.x + line.width >= pageWidth * 0.88 &&
    line.x > pageWidth * 0.25
  ) {
    return "right";
  }

  return "left";
}

// ============================================================
// NATIVE TEXT EXTRACTION
// ============================================================

function extractNativeText(
  items: PdfTextItem[],
  styles: Record<string, PdfTextStyle>,
  pageWidth: number
): DocumentBlock[] {
  const normalized = items
    .map((item) =>
      normalizeTextItem(item, styles)
    )
    .filter(
      (item): item is TextItem =>
        item !== null
    );

  if (!normalized.length) return [];

  const lines = orderLines(
    groupItemsIntoLines(normalized)
  );

  const fontSizes = lines.map(
    (line) => line.fontSize
  );

  const medianFontSize = getMedian(fontSizes);

  const blocks: DocumentBlock[] = [];
  const blockLines: TextLine[] = [];

  let previousLine: TextLine | undefined;

  for (let index = 0; index < lines.length; index++) {
    const line = lines[index];
    const text = cleanText(line.text);

    if (!text) continue;

    const list = detectList(text);
    const cells = detectTableCells(line);

    const type = list
      ? list.type
      : cells
        ? "tableRow"
        : classifyHeading(
            line,
            index,
            medianFontSize,
            previousLine
          );

    let finalText = text;

    if (list) {
      finalText = list.text;
    }

    if (cells) {
      finalText = cells.join("\t");
    }

    blocks.push({
      type,
      text: finalText,

      x: line.x,
      y: line.y,
      width: line.width,
      height: line.height,

      fontSize: line.fontSize,
      fontFamily: line.fontFamily,
      fontName: line.fontName,

      bold: line.bold,
      italic: line.italic,

      direction: line.direction,

      alignment: detectAlignment(
        line,
        pageWidth
      ),

      listLevel: list?.level,
      listMarker: list?.marker,

      cells: cells || undefined,

      ascent: line.ascent,
      descent: line.descent,
    });

    blockLines.push(line);
    previousLine = line;
  }

  const merged: DocumentBlock[] = [];
  const mergedLines: TextLine[] = [];

  for (let index = 0; index < blocks.length; index++) {
    const block = blocks[index];
    const line = blockLines[index];

    const previous = merged[merged.length - 1];

    const previousLineForBlock =
      mergedLines[mergedLines.length - 1];

    if (
      previous &&
      previousLineForBlock &&
      previous.type === "paragraph" &&
      block.type === "paragraph" &&
      shouldJoinParagraph(
        previousLineForBlock,
        line,
        pageWidth
      )
    ) {
      previous.text += " " + block.text;

      const previousRight =
        (previous.x || 0) +
        (previous.width || 0);

      const currentRight =
        (block.x || 0) +
        (block.width || 0);

      previous.width =
        Math.max(previousRight, currentRight) -
        (previous.x || 0);

      previous.height =
        (previous.height || 0) +
        (block.height || 0);

      mergedLines[mergedLines.length - 1] = line;
      continue;
    }

    merged.push({ ...block });
    mergedLines.push(line);
  }

  return merged;
}

// ============================================================
// PDFIUM PAGE RENDERING
// ============================================================

async function renderPageToPng(
  page: any,
  scale: number,
  pageNumber: number
): Promise<Buffer> {
  let visiblePixels = 0;
  let renderWidth = 0;
  let renderHeight = 0;

  const rendered = await page.render({
    scale,

    render: async (
      options: PDFiumPageRenderOptions
    ) => {
      renderWidth = options.width;
      renderHeight = options.height;

      if (
        renderWidth <= 0 ||
        renderHeight <= 0 ||
        renderWidth > MAX_RENDER_DIMENSION ||
        renderHeight > MAX_RENDER_DIMENSION ||
        renderWidth * renderHeight > MAX_RENDER_PIXELS
      ) {
        throw new Error(
          `PDF page ${pageNumber} dimensions exceed rendering limits.`
        );
      }

      const raw = Buffer.from(options.data);

      if (
        raw.length !== renderWidth * renderHeight * 4
      ) {
        throw new Error(
          `PDFium returned invalid RGBA data for page ${pageNumber}.`
        );
      }

      // Count non-white pixels.
      for (let i = 0; i < raw.length; i += 4) {
        if (
          raw[i] < 245 ||
          raw[i + 1] < 245 ||
          raw[i + 2] < 245
        ) {
          visiblePixels++;
        }
      }

      return sharp(raw, {
        raw: {
          width: renderWidth,
          height: renderHeight,
          channels: 4,
        },
      })
        .png()
        .toBuffer();
    },
  });

  const image = Buffer.from(rendered.data);

  if (visiblePixels === 0) {
    throw new Error(
      `PDFium rendered page ${pageNumber} completely blank.`
    );
  }

  const pngSignature = Buffer.from([
    0x89,
    0x50,
    0x4e,
    0x47,
    0x0d,
    0x0a,
    0x1a,
    0x0a,
  ]);

  if (
    image.length < 8 ||
    !image.subarray(0, 8).equals(pngSignature)
  ) {
    throw new Error(
      `PDFium did not produce a valid PNG for page ${pageNumber}.`
    );
  }

  const debugDir = path.join(
    process.cwd(),
    "debug-pdf-pages"
  );

  fs.mkdirSync(debugDir, {
    recursive: true,
  });

  fs.writeFileSync(
    path.join(
      debugDir,
      `page-${pageNumber}.png`
    ),
    image
  );

  console.info("[PDFIUM RENDER CHECK]", {
    page: pageNumber,
    width: renderWidth,
    height: renderHeight,
    imageBytes: image.length,
    visiblePixels,
  });

  return image;
}

// ============================================================
// MAIN CONVERTER
// PDFium: visual rendering
// PDF.js: native text extraction
// ============================================================

export async function convertPdfToWordBlocks(
  pdfBuffer: Buffer
): Promise<ConvertedPdfDocument> {
  // ----------------------------------------------------------
  // Validate input
  // ----------------------------------------------------------

  if (
    !Buffer.isBuffer(pdfBuffer) ||
    pdfBuffer.length === 0
  ) {
    throw new Error(
      "Invalid or empty PDF buffer."
    );
  }

  if (
    pdfBuffer.length > MAX_PDF_BUFFER_SIZE
  ) {
    throw new Error(
      "PDF exceeds the maximum supported size."
    );
  }

  if (
    pdfBuffer.subarray(0, 5).toString("ascii") !==
    "%PDF-"
  ) {
    throw new Error(
      "Invalid PDF file signature."
    );
  }

  // ----------------------------------------------------------
  // Resource references
  // ----------------------------------------------------------

  let pdfiumLibrary: any = null;
  let pdfiumDocument: any = null;

  let loadingTask: any = null;
  let pdf: any = null;

  const pages: ConvertedPdfPage[] = [];

  try {
    // --------------------------------------------------------
    // 1. Initialize PDFium
    // --------------------------------------------------------

    console.info(
      "[PDF Converter] Initializing PDFium..."
    );

    pdfiumLibrary = await PDFiumLibrary.init();

    pdfiumDocument = await pdfiumLibrary.loadDocument(
      pdfBuffer
    );

    const pdfiumPages = Array.from(
      pdfiumDocument.pages()
    ) as any[];

    if (
      pdfiumPages.length <= 0 ||
      pdfiumPages.length > MAX_PDF_PAGES
    ) {
      throw new Error(
        `PDF page count exceeds ${MAX_PDF_PAGES}.`
      );
    }

    console.info(
      "[PDF Converter] PDFium loaded:",
      {
        pages: pdfiumPages.length,
      }
    );

    // --------------------------------------------------------
    // 2. Load PDF.js for text extraction
    // --------------------------------------------------------

    const pdfjsLib = await getPdfJs();

    loadingTask = pdfjsLib.getDocument({
      data: new Uint8Array(pdfBuffer),

      useSystemFonts: true,
      isEvalSupported: false,

      standardFontDataUrl: STANDARD_FONTS_URL,

      cMapUrl: CMAPS_URL,
      cMapPacked: true,

      maxImageSize: MAX_RENDER_PIXELS,
    });

    pdf = await loadingTask.promise;

    if (
      !Number.isInteger(pdf.numPages) ||
      pdf.numPages <= 0 ||
      pdf.numPages > MAX_PDF_PAGES
    ) {
      throw new Error(
        `PDF page count exceeds ${MAX_PDF_PAGES}.`
      );
    }

    if (pdf.numPages !== pdfiumPages.length) {
      throw new Error(
        `PDF page count mismatch. PDFium: ${pdfiumPages.length}, PDF.js: ${pdf.numPages}.`
      );
    }

    // --------------------------------------------------------
    // 3. Process every page
    // --------------------------------------------------------

    for (
      let pageNumber = 1;
      pageNumber <= pdf.numPages;
      pageNumber++
    ) {
      const pdfiumPage = pdfiumPages[pageNumber - 1];

      let pdfjsPage: any = null;

      try {
        console.info(
          `[PDF Converter] Processing page ${pageNumber}/${pdf.numPages}`
        );

        // PDF.js page for text extraction.
        pdfjsPage = await pdf.getPage(pageNumber);

        const viewport = pdfjsPage.getViewport({
          scale: 1,
        });

        // PDFium page for visual rendering.
        const image = await renderPageToPng(
          pdfiumPage,
          RENDER_SCALE,
          pageNumber
        );

        // Extract native text with PDF.js.
        const textContent =
          await pdfjsPage.getTextContent();

        const blocks = extractNativeText(
          (textContent.items || []) as PdfTextItem[],

          (textContent.styles || {}) as Record<
            string,
            PdfTextStyle
          >,

          viewport.width
        );

        const extractedText = blocks
          .map((block) => block.text)
          .join("\n");

        console.info(
          `[PDF Converter] Page ${pageNumber}:`,
          {
            width: viewport.width,
            height: viewport.height,
            imageSize: image.length,
            blocks: blocks.length,
            extractedCharacters: extractedText.length,
          }
        );

        pages.push({
          pageNumber,

          width: viewport.width,
          height: viewport.height,

          image,

          blocks,

          extractedText,

          usedOcr: false,
        });

        console.info(
          `[PDF Converter] Page ${pageNumber}/${pdf.numPages} completed.`
        );
      } finally {
        // Release PDF.js page resources.
        if (pdfjsPage) {
          pdfjsPage.cleanup();
        }

        // Release PDFium page resources.
        pdfiumPage.close();
      }
    }

    console.info(
      "[PDF Converter] Conversion completed:",
      {
        totalPages: pages.length,

        totalCharacters: pages.reduce(
          (sum, page) =>
            sum + page.extractedText.length,
          0
        ),
      }
    );

    return {
      pages,
    };
  } finally {
    // --------------------------------------------------------
    // 4. Cleanup resources
    // --------------------------------------------------------

    if (pdf) {
      await pdf.destroy();
    } else if (loadingTask) {
      await loadingTask.destroy();
    }

    if (pdfiumDocument) {
      pdfiumDocument.destroy();
    }

    if (pdfiumLibrary) {
      pdfiumLibrary.destroy();
    }
  }
}