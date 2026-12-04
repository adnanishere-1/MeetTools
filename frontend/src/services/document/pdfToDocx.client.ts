
"use client";

import * as pdfjsLib from "pdfjs-dist";
import type { PDFPageProxy, TextItem } from "pdfjs-dist/types/src/display/api";

import {
  AlignmentType,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  TextRun,
} from "docx";

// Next.js compatible PDF.js worker URL
pdfjsLib.GlobalWorkerOptions.workerSrc =
  `https://unpkg.com/pdfjs-dist@${pdfjsLib.version}/build/pdf.worker.min.mjs`;

// =====================================
// TYPES
// =====================================

export interface PdfLayoutProgress {
  page: number;
  totalPages: number;
  phase: "reading" | "building";
}

export interface PdfToDocxClientResult {
  blob: Blob;
  fileName: string;
  pageCount: number;
}

interface LineRun {
  text: string;
  fontSizePt: number;
  bold: boolean;
  italic: boolean;
  font: string;
}

interface PdfLine {
  y: number;
  xMin: number;
  xMax: number;
  maxFontSize: number;
  runs: LineRun[];
}

// =====================================
// CONSTANTS
// =====================================

const LINE_TOLERANCE = 3;
const MAX_PAGES = 100;

// =====================================
// FONT HELPERS
// =====================================

const detectBold = (fontName: string): boolean =>
  /bold|black|heavy|demi/i.test(fontName);

const detectItalic = (fontName: string): boolean =>
  /italic|oblique/i.test(fontName);

const mapFont = (fontName: string): string => {
  const lower = fontName.toLowerCase();

  if (lower.includes("courier") || lower.includes("mono")) {
    return "Courier New";
  }

  if (
    lower.includes("times") ||
    lower.includes("georgia") ||
    lower.includes("serif")
  ) {
    return "Times New Roman";
  }

  if (lower.includes("arial") || lower.includes("helvetica")) {
    return "Arial";
  }

  return "Calibri";
};

const fontSizeOf = (transform: number[], height: number): number => {
  const fromMatrix = Math.abs(transform[3]);

  if (fromMatrix > 0.5) {
    return fromMatrix;
  }

  return height > 0.5 ? height : 11;
};

// =====================================
// ALIGNMENT GUESS
// =====================================

const guessAlignment = (
  line: PdfLine,
  pageWidth: number
): (typeof AlignmentType)[keyof typeof AlignmentType] => {
  const centerStart = pageWidth * 0.25;
  const centerEnd = pageWidth * 0.75;

  if (line.xMin >= centerStart && line.xMax <= centerEnd) {
    return AlignmentType.CENTER;
  }

  if (line.xMin > pageWidth * 0.55) {
    return AlignmentType.RIGHT;
  }

  return AlignmentType.LEFT;
};

// =====================================
// PAGE TEXT EXTRACTION
// =====================================

interface ExtractedPage {
  lines: PdfLine[];
  pageWidth: number;
}

const extractPageLines = async (
  page: PDFPageProxy
): Promise<ExtractedPage> => {
  const viewport = page.getViewport({ scale: 1 });
  const content = await page.getTextContent();
  const items: TextItem[] = content.items.filter(
    (item): item is TextItem => "str" in item
  );

  const rows: { y: number; items: TextItem[] }[] = [];

  for (const item of items) {
    if (typeof item.str !== "string") continue;

    const text = item.str;
    const y = item.transform[5];

    if (!text.trim() && !item.hasEOL) continue;

    let row = rows.find(
      (r) => Math.abs(r.y - y) <= LINE_TOLERANCE
    );

    if (!row) {
      row = { y, items: [] };
      rows.push(row);
    }

    row.items.push(item);
  }

  // PDF y-axis starts from bottom
  rows.sort((a, b) => b.y - a.y);

  const lines: PdfLine[] = rows
    .map((row) => {
      row.items.sort(
        (a, b) => a.transform[4] - b.transform[4]
      );

      const runs: LineRun[] = [];

      for (const item of row.items) {
        const size = fontSizeOf(item.transform, item.height);
        const fontName = item.fontName || "";
        const font = mapFont(fontName);
        const bold = detectBold(fontName);
        const italic = detectItalic(fontName);

        const last = runs[runs.length - 1];

        const sameStyle =
          last &&
          last.bold === bold &&
          last.italic === italic &&
          last.font === font &&
          Math.abs(last.fontSizePt - size) < 0.8;

        if (sameStyle && last) {
          last.text += item.str;
        } else {
          runs.push({
            text: item.str,
            fontSizePt: size,
            bold,
            italic,
            font,
          });
        }
      }

      const xs = row.items.map((i) => i.transform[4]);

      const ends = row.items.map(
        (i) => i.transform[4] + (i.width || 0)
      );

      const cleanRuns = runs.filter(
        (r) => r.text.length > 0
      );

      if (cleanRuns.length === 0) return null;

      return {
        y: row.y,
        xMin: Math.min(...xs),
        xMax: Math.max(...ends),
        maxFontSize: Math.max(
          ...cleanRuns.map((r) => r.fontSizePt)
        ),
        runs: cleanRuns,
      } as PdfLine;
    })
    .filter((line): line is PdfLine => line !== null);

  return {
    lines,
    pageWidth: viewport.width,
  };
};

// =====================================
// MAIN CONVERSION
// =====================================

export const convertPdfToDocxClient = async (
  file: File,
  onProgress?: (progress: PdfLayoutProgress) => void
): Promise<PdfToDocxClientResult> => {
  if (typeof File !== "undefined" && !(file instanceof File)) {
    throw new Error("Please select a valid PDF file.");
  }

  const data = await file.arrayBuffer();

  const pdf = await pdfjsLib.getDocument({ data }).promise;

  const totalPages = Math.min(pdf.numPages, MAX_PAGES);

  const pages: PdfLine[][] = [];
  let pageWidth = 612;

  let totalChars = 0;

  for (let p = 1; p <= totalPages; p++) {
    onProgress?.({
      page: p,
      totalPages,
      phase: "reading",
    });

    const page = await pdf.getPage(p);
    const extracted = await extractPageLines(page);

    if (p === 1) {
      pageWidth = extracted.pageWidth;
    }

    totalChars += extracted.lines.reduce(
      (sum, line) =>
        sum +
        line.runs.reduce(
          (s, r) => s + r.text.trim().length,
          0
        ),
      0
    );

    pages.push(extracted.lines);
  }

  // Scanned PDF detection
  if (totalChars < 30) {
    throw new Error(
      "Is PDF mein selectable text nahi hai (scanned/image PDF lagti hai). " +
        "OCR mode use karein."
    );
  }

  onProgress?.({
    page: totalPages,
    totalPages,
    phase: "building",
  });

  // DOCX build
  const children: Paragraph[] = [];

  pages.forEach((lines, index) => {
    if (index > 0) {
      children.push(
        new Paragraph({
          pageBreakBefore: true,
          children: [],
        })
      );
    }

    lines.forEach((line) => {
      const singleRun =
        line.runs.length === 1 ? line.runs[0] : null;

      const isHeading =
        Boolean(singleRun) &&
        singleRun?.bold === true &&
        (singleRun?.fontSizePt ?? 0) >= 15 &&
        (singleRun?.text.trim().length ?? 0) <= 80;

      children.push(
        new Paragraph({
          alignment: guessAlignment(line, pageWidth),

          heading: isHeading
            ? (singleRun?.fontSizePt ?? 0) >= 20
              ? HeadingLevel.HEADING_1
              : HeadingLevel.HEADING_2
            : undefined,

          spacing: {
            after: 80,
          },

          children: line.runs.map(
            (run) =>
              new TextRun({
                text: run.text,
                bold: run.bold || undefined,
                italics: run.italic || undefined,
                font: run.font,
                size: Math.max(
                  16,
                  Math.round(run.fontSizePt * 2)
                ),
              })
          ),
        })
      );
    });
  });

  const doc = new Document({
    styles: {
      default: {
        document: {
          run: {
            font: "Calibri",
            size: 22,
          },
        },
      },
    },

    sections: [
      {
        properties: {
          page: {
            margin: {
              top: 720,
              bottom: 720,
              left: 720,
              right: 720,
            },
          },
        },

        children,
      },
    ],
  });

  const blob = await Packer.toBlob(doc);

  const baseName = file.name.replace(/\.pdf$/i, "");

  return {
    blob,
    fileName: baseName + ".docx",
    pageCount: totalPages,
  };
};

export default convertPdfToDocxClient;
