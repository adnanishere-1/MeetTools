import type {
  ExtractedPdfTextItem,
  ExtractedPdfTextPage,
  ExtractedPdfTextDocument,
} from "./pdfTextExtractor.js";

// --------------------------------------------------
// Types
// --------------------------------------------------

export type LayoutBlockType =
  | "heading"
  | "paragraph"
  | "bullet"
  | "numbered-list"
  | "line";

export interface AnalyzedTextLine {
  text: string;

  x: number;
  y: number;
  width: number;
  height: number;

  fontSize: number;
  fontFamily: string;

  bold: boolean;
  italic: boolean;

  direction: string;
  hasEOL: boolean;

  items: ExtractedPdfTextItem[];

  columnIndex: number;
}

export interface LayoutBlock {
  type: LayoutBlockType;

  text: string;

  x: number;
  y: number;
  width: number;
  height: number;

  fontSize: number;
  fontFamily: string;

  bold: boolean;
  italic: boolean;

  alignment: "left" | "center" | "right" | "justify";

  columnIndex: number;

  listLevel?: number;
  listMarker?: string;

  lines: AnalyzedTextLine[];
}

export interface AnalyzedPdfPage {
  pageNumber: number;

  width: number;
  height: number;

  lines: AnalyzedTextLine[];
  blocks: LayoutBlock[];

  columnCount: number;
}

export interface PdfLayoutAnalysisResult {
  pageCount: number;
  analyzedPageCount: number;

  pages: AnalyzedPdfPage[];

  totalLines: number;
  totalBlocks: number;
}

// --------------------------------------------------
// Configuration
// --------------------------------------------------

const LINE_Y_TOLERANCE = 0.35;
const PARAGRAPH_GAP_FACTOR = 1.8;
const MIN_COLUMN_GUTTER = 35;
const MIN_COLUMN_LINES = 3;

const HEADING_FONT_FACTOR = 1.2;
const MIN_HEADING_FONT_SIZE = 14;

// --------------------------------------------------
// Text helpers
// --------------------------------------------------

function normalizeText(text: string): string {
  return text
    .replace(/\u00A0/g, " ")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/[ \t]+/g, " ")
    .trim();
}

function median(values: number[]): number {
  if (values.length === 0) {
    return 0;
  }

  const sorted = [...values].sort(
    (a, b) => a - b
  );

  const middle = Math.floor(sorted.length / 2);

  if (sorted.length % 2 === 0) {
    return (
      sorted[middle - 1] + sorted[middle]
    ) / 2;
  }

  return sorted[middle];
}

function average(values: number[]): number {
  if (values.length === 0) {
    return 0;
  }

  return (
    values.reduce((sum, value) => sum + value, 0) /
    values.length
  );
}

// --------------------------------------------------
// Text item ordering
// --------------------------------------------------

function compareItems(
  a: ExtractedPdfTextItem,
  b: ExtractedPdfTextItem
): number {
  const verticalDifference = a.y - b.y;

  const tolerance = Math.max(
    2,
    Math.min(a.fontSize, b.fontSize) *
      LINE_Y_TOLERANCE
  );

  if (Math.abs(verticalDifference) > tolerance) {
    return verticalDifference;
  }

  return a.x - b.x;
}

// --------------------------------------------------
// Group text items into lines
// --------------------------------------------------

function groupItemsIntoLines(
  items: ExtractedPdfTextItem[]
): AnalyzedTextLine[] {
  const sortedItems = [...items].sort(compareItems);

  const lines: AnalyzedTextLine[] = [];

  for (const item of sortedItems) {
    const normalized = normalizeText(item.text);

    if (!normalized) {
      continue;
    }

    const itemCenterY =
      item.y + item.height / 2;

    let targetLine: AnalyzedTextLine | undefined;

    for (let i = lines.length - 1; i >= 0; i--) {
      const candidate = lines[i];

      const candidateCenterY =
        candidate.y + candidate.height / 2;

      const tolerance = Math.max(
        2,
        Math.min(
          candidate.fontSize,
          item.fontSize
        ) * LINE_Y_TOLERANCE
      );

      if (
        Math.abs(candidateCenterY - itemCenterY) <=
        tolerance
      ) {
        targetLine = candidate;
        break;
      }

      if (
        candidateCenterY <
        itemCenterY - tolerance
      ) {
        break;
      }
    }

    if (!targetLine) {
      lines.push({
        text: normalized,

        x: item.x,
        y: item.y,
        width: item.width,
        height: item.height,

        fontSize: item.fontSize,
        fontFamily: item.fontFamily,

        bold: item.bold,
        italic: item.italic,

        direction: item.direction,
        hasEOL: item.hasEOL,

        items: [item],

        columnIndex: 0,
      });

      continue;
    }

    targetLine.items.push(item);

    targetLine.items.sort(
      (a, b) => a.x - b.x
    );

    targetLine.text = targetLine.items
      .map((entry) => normalizeText(entry.text))
      .filter(Boolean)
      .join(" ");

    const minX = Math.min(
      ...targetLine.items.map((entry) => entry.x)
    );

    const maxX = Math.max(
      ...targetLine.items.map(
        (entry) => entry.x + entry.width
      )
    );

    const minY = Math.min(
      ...targetLine.items.map((entry) => entry.y)
    );

    const maxY = Math.max(
      ...targetLine.items.map(
        (entry) => entry.y + entry.height
      )
    );

    targetLine.x = minX;
    targetLine.y = minY;
    targetLine.width = maxX - minX;
    targetLine.height = maxY - minY;

    targetLine.fontSize = average(
      targetLine.items.map((entry) => entry.fontSize)
    );

    targetLine.bold = targetLine.items.every(
      (entry) => entry.bold
    );

    targetLine.italic = targetLine.items.every(
      (entry) => entry.italic
    );

    targetLine.hasEOL =
      targetLine.items.some((entry) => entry.hasEOL);
  }

  return lines.sort((a, b) => {
    if (Math.abs(a.y - b.y) > 2) {
      return a.y - b.y;
    }

    return a.x - b.x;
  });
}

// --------------------------------------------------
// Column detection
// --------------------------------------------------

interface ColumnRegion {
  left: number;
  right: number;
  index: number;
}

function detectColumnRegions(
  lines: AnalyzedTextLine[],
  pageWidth: number
): ColumnRegion[] {
  if (lines.length < MIN_COLUMN_LINES * 2) {
    return [{
      left: 0,
      right: pageWidth,
      index: 0,
    }];
  }

  const starts = lines
    .map((line) => line.x)
    .filter(Number.isFinite)
    .sort((a, b) => a - b);

  const clusters: number[][] = [];

  for (const start of starts) {
    const lastCluster = clusters[clusters.length - 1];

    if (
      !lastCluster ||
      Math.abs(
        start - median(lastCluster)
      ) > Math.max(30, pageWidth * 0.08)
    ) {
      clusters.push([start]);
    } else {
      lastCluster.push(start);
    }
  }

  const validClusters = clusters
    .filter(
      (cluster) =>
        cluster.length >= MIN_COLUMN_LINES
    )
    .sort(
      (a, b) => median(a) - median(b)
    );

  if (validClusters.length < 2) {
    return [{
      left: 0,
      right: pageWidth,
      index: 0,
    }];
  }

  const columnStarts = validClusters.map(
    (cluster) => median(cluster)
  );

  const regions: ColumnRegion[] = [];

  for (
    let i = 0;
    i < columnStarts.length;
    i++
  ) {
    const left = i === 0
      ? 0
      : (
          columnStarts[i - 1] +
          columnStarts[i]
        ) / 2;

    const right = i === columnStarts.length - 1
      ? pageWidth
      : (
          columnStarts[i] +
          columnStarts[i + 1]
        ) / 2;

    if (right - left < MIN_COLUMN_GUTTER) {
      return [{
        left: 0,
        right: pageWidth,
        index: 0,
      }];
    }

    regions.push({
      left,
      right,
      index: i,
    });
  }

  // Reject weak column guesses.
  const assignedCounts = regions.map((region) =>
    lines.filter((line) => {
      const center = line.x + line.width / 2;

      return (
        center >= region.left &&
        center < region.right
      );
    }).length
  );

  if (
    assignedCounts.some(
      (count) => count < MIN_COLUMN_LINES
    )
  ) {
    return [{
      left: 0,
      right: pageWidth,
      index: 0,
    }];
  }

  return regions;
}

function assignColumns(
  lines: AnalyzedTextLine[],
  pageWidth: number
): number {
  const regions = detectColumnRegions(
    lines,
    pageWidth
  );

  for (const line of lines) {
    const center = line.x + line.width / 2;

    const region = regions.find(
      (candidate) =>
        center >= candidate.left &&
        (
          center < candidate.right ||
          candidate.index === regions.length - 1
        )
    );

    line.columnIndex = region?.index ?? 0;
  }

  return regions.length;
}

// --------------------------------------------------
// Font statistics
// --------------------------------------------------

function getBodyFontSize(
  lines: AnalyzedTextLine[]
): number {
  const sizes = lines
    .map((line) => line.fontSize)
    .filter(
      (size) =>
        Number.isFinite(size) &&
        size >= 4 &&
        size <= 50
    );

  return median(sizes);
}

// --------------------------------------------------
// Heading detection
// --------------------------------------------------

function isHeading(
  line: AnalyzedTextLine,
  bodyFontSize: number
): boolean {
  if (!line.text.trim()) {
    return false;
  }

  const significantlyLarger =
    line.fontSize >=
    Math.max(
      MIN_HEADING_FONT_SIZE,
      bodyFontSize * HEADING_FONT_FACTOR
    );

  const shortText =
    line.text.length <= 140;

  const headingStyle =
    line.bold || significantlyLarger;

  return (
    shortText &&
    headingStyle &&
    line.text.split(/\s+/).length <= 20
  );
}

// --------------------------------------------------
// List detection
// --------------------------------------------------

interface ListDetection {
  type: "bullet" | "numbered-list";
  marker: string;
  content: string;
  level: number;
}

function detectList(
  text: string
): ListDetection | null {
  const bulletMatch = text.match(
    /^(\s*)([•●▪◦‣⁃❖◆◇*+-])\s+(.+)$/
  );

  if (bulletMatch) {
    return {
      type: "bullet",
      marker: bulletMatch[2],
      content: bulletMatch[3].trim(),
      level: Math.min(
        5,
        Math.floor(bulletMatch[1].length / 2)
      ),
    };
  }

  const numberedMatch = text.match(
    /^(\s*)(\d{1,3}[.)]|[a-zA-Z][.)]|[ivxlcdmIVXLCDM]+[.)])\s+(.+)$/
  );

  if (numberedMatch) {
    return {
      type: "numbered-list",
      marker: numberedMatch[2],
      content: numberedMatch[3].trim(),
      level: Math.min(
        5,
        Math.floor(numberedMatch[1].length / 2)
      ),
    };
  }

  return null;
}

// --------------------------------------------------
// Alignment estimation
// --------------------------------------------------

function detectAlignment(
  line: AnalyzedTextLine,
  pageWidth: number
): "left" | "center" | "right" | "justify" {
  const center = line.x + line.width / 2;

  const pageCenter = pageWidth / 2;

  const centerDifference = Math.abs(
    center - pageCenter
  );

  if (
    centerDifference < pageWidth * 0.04 &&
    line.width < pageWidth * 0.85
  ) {
    return "center";
  }

  if (
    line.x + line.width >
    pageWidth * 0.92
  ) {
    return "right";
  }

  return "left";
}

// --------------------------------------------------
// Create block from lines
// --------------------------------------------------

function createBlock(
  type: LayoutBlockType,
  lines: AnalyzedTextLine[],
  pageWidth: number,
  list?: ListDetection
): LayoutBlock {
  const firstLine = lines[0];

  const minX = Math.min(
    ...lines.map((line) => line.x)
  );

  const maxX = Math.max(
    ...lines.map(
      (line) => line.x + line.width
    )
  );

  const minY = Math.min(
    ...lines.map((line) => line.y)
  );

  const maxY = Math.max(
    ...lines.map(
      (line) => line.y + line.height
    )
  );

  const text = lines
    .map((line) => line.text)
    .join(" ")
    .trim();

  return {
    type,
    text: list?.content ?? text,

    x: minX,
    y: minY,
    width: maxX - minX,
    height: maxY - minY,

    fontSize: median(
      lines.map((line) => line.fontSize)
    ),

    fontFamily: firstLine.fontFamily,

    bold: lines.every((line) => line.bold),
    italic: lines.every((line) => line.italic),

    alignment: detectAlignment(
      firstLine,
      pageWidth
    ),

    columnIndex: firstLine.columnIndex,

    ...(list
      ? {
          listLevel: list.level,
          listMarker: list.marker,
        }
      : {}),

    lines,
  };
}

// --------------------------------------------------
// Paragraph continuation
// --------------------------------------------------

function shouldMergeLines(
  previous: AnalyzedTextLine,
  current: AnalyzedTextLine
): boolean {
  if (
    previous.columnIndex !== current.columnIndex
  ) {
    return false;
  }

  if (previous.hasEOL) {
    return false;
  }

  const fontDifference = Math.abs(
    previous.fontSize - current.fontSize
  );

  if (
    fontDifference >
    Math.max(1.5, previous.fontSize * 0.15)
  ) {
    return false;
  }

  const verticalGap =
    current.y -
    (previous.y + previous.height);

  const maxGap = Math.max(
    5,
    previous.height * PARAGRAPH_GAP_FACTOR
  );

  if (
    verticalGap < -2 ||
    verticalGap > maxGap
  ) {
    return false;
  }

  const xDifference = Math.abs(
    current.x - previous.x
  );

  if (
    xDifference >
    Math.max(24, previous.fontSize * 2.5)
  ) {
    return false;
  }

  return true;
}

// --------------------------------------------------
// Reading order
// --------------------------------------------------

function sortReadingOrder(
  lines: AnalyzedTextLine[],
  columnCount: number
): AnalyzedTextLine[] {
  if (columnCount <= 1) {
    return [...lines].sort((a, b) => {
      if (Math.abs(a.y - b.y) > 2) {
        return a.y - b.y;
      }

      return a.x - b.x;
    });
  }

  return [...lines].sort((a, b) => {
    if (a.columnIndex !== b.columnIndex) {
      return a.columnIndex - b.columnIndex;
    }

    if (Math.abs(a.y - b.y) > 2) {
      return a.y - b.y;
    }

    return a.x - b.x;
  });
}

// --------------------------------------------------
// Build layout blocks
// --------------------------------------------------

function buildLayoutBlocks(
  lines: AnalyzedTextLine[],
  pageWidth: number
): LayoutBlock[] {
  const bodyFontSize = getBodyFontSize(lines);

  const blocks: LayoutBlock[] = [];

  let paragraphLines: AnalyzedTextLine[] = [];

  const flushParagraph = () => {
    if (paragraphLines.length === 0) {
      return;
    }

    blocks.push(
      createBlock(
        "paragraph",
        paragraphLines,
        pageWidth
      )
    );

    paragraphLines = [];
  };

  for (const line of lines) {
    const text = normalizeText(line.text);

    if (!text) {
      flushParagraph();
      continue;
    }

    const list = detectList(text);

    if (list) {
      flushParagraph();

      blocks.push(
        createBlock(
          list.type,
          [line],
          pageWidth,
          list
        )
      );

      continue;
    }

    if (isHeading(line, bodyFontSize)) {
      flushParagraph();

      blocks.push(
        createBlock(
          "heading",
          [line],
          pageWidth
        )
      );

      continue;
    }

    const previous =
      paragraphLines[paragraphLines.length - 1];

    if (
      previous &&
      !shouldMergeLines(previous, line)
    ) {
      flushParagraph();
    }

    paragraphLines.push(line);
  }

  flushParagraph();

  return blocks.sort((a, b) => {
    if (a.columnIndex !== b.columnIndex) {
      return a.columnIndex - b.columnIndex;
    }

    return a.y - b.y;
  });
}

// --------------------------------------------------
// Analyze one PDF page
// --------------------------------------------------

export function analyzePdfPageLayout(
  page: ExtractedPdfTextPage
): AnalyzedPdfPage {
  if (
    !Number.isFinite(page.width) ||
    !Number.isFinite(page.height) ||
    page.width <= 0 ||
    page.height <= 0
  ) {
    throw new Error(
      `Invalid dimensions on PDF page ${page.pageNumber}.`
    );
  }

  const lines = groupItemsIntoLines(page.items);

  const columnCount = assignColumns(
    lines,
    page.width
  );

  const orderedLines = sortReadingOrder(
    lines,
    columnCount
  );

  const blocks = buildLayoutBlocks(
    orderedLines,
    page.width
  );

  return {
    pageNumber: page.pageNumber,

    width: page.width,
    height: page.height,

    lines: orderedLines,
    blocks,

    columnCount,
  };
}

// --------------------------------------------------
// Analyze complete extracted document
// --------------------------------------------------

export function analyzePdfLayout(
  document: ExtractedPdfTextDocument
): PdfLayoutAnalysisResult {
  if (!document || !Array.isArray(document.pages)) {
    throw new Error(
      "Invalid extracted PDF text document."
    );
  }

  const pages = document.pages.map(
    analyzePdfPageLayout
  );

  return {
    pageCount: document.pageCount,
    analyzedPageCount: pages.length,

    pages,

    totalLines: pages.reduce(
      (total, page) => total + page.lines.length,
      0
    ),

    totalBlocks: pages.reduce(
      (total, page) => total + page.blocks.length,
      0
    ),
  };
}
