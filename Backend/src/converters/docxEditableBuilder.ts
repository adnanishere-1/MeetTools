
import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  SectionType,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
} from "docx";

import type {
  PdfLayoutAnalysisResult,
  AnalyzedPdfPage,
  LayoutBlock,
} from "./pdfLayoutAnalyzer.js";

import type {
  PdfTable,
  PdfTableRow,
  PdfTableCell,
} from "../converters/dfTableExtractopr.js";

// --------------------------------------------------
// Types
// --------------------------------------------------

export interface DocxEditableBuilderOptions {
  title?: string;
  author?: string;
  defaultFont?: string;
  defaultFontSize?: number;

  pageMargins?: {
    top?: number;
    bottom?: number;
    left?: number;
    right?: number;
  };

  preservePageBreaks?: boolean;
  includePageNumbers?: boolean;
  useTableBorders?: boolean;
  detectTableHeaders?: boolean;
}

interface NormalizedOptions {
  title: string;
  author: string;
  defaultFont: string;
  defaultFontSize: number;

  pageMargins: {
    top: number;
    bottom: number;
    left: number;
    right: number;
  };

  preservePageBreaks: boolean;
  includePageNumbers: boolean;
  useTableBorders: boolean;
  detectTableHeaders: boolean;
}

// --------------------------------------------------
// Configuration
// --------------------------------------------------

const DEFAULT_OPTIONS: NormalizedOptions = {
  title: "Converted PDF Document",
  author: "PDF to Word Converter",

  defaultFont: "Arial",
  defaultFontSize: 11,

  pageMargins: {
    top: 720,
    bottom: 720,
    left: 720,
    right: 720,
  },

  preservePageBreaks: true,
  includePageNumbers: false,
  useTableBorders: true,
  detectTableHeaders: true,
};

// --------------------------------------------------
// Normalize options
// --------------------------------------------------

function normalizeOptions(
  options: DocxEditableBuilderOptions
): NormalizedOptions {
  const normalized: NormalizedOptions = {
    ...DEFAULT_OPTIONS,

    title:
      options.title?.trim() ||
      DEFAULT_OPTIONS.title,

    author:
      options.author?.trim() ||
      DEFAULT_OPTIONS.author,

    defaultFont:
      options.defaultFont?.trim() ||
      DEFAULT_OPTIONS.defaultFont,

    defaultFontSize:
      options.defaultFontSize ??
      DEFAULT_OPTIONS.defaultFontSize,

    pageMargins: {
      ...DEFAULT_OPTIONS.pageMargins,
      ...options.pageMargins,
    },

    preservePageBreaks:
      options.preservePageBreaks ??
      DEFAULT_OPTIONS.preservePageBreaks,

    includePageNumbers:
      options.includePageNumbers ??
      DEFAULT_OPTIONS.includePageNumbers,

    useTableBorders:
      options.useTableBorders ??
      DEFAULT_OPTIONS.useTableBorders,

    detectTableHeaders:
      options.detectTableHeaders ??
      DEFAULT_OPTIONS.detectTableHeaders,
  };

  if (
    !Number.isFinite(normalized.defaultFontSize) ||
    normalized.defaultFontSize < 5 ||
    normalized.defaultFontSize > 100
  ) {
    throw new Error("Invalid default Word font size.");
  }

  for (const [key, value] of Object.entries(
    normalized.pageMargins
  )) {
    if (
      !Number.isFinite(value) ||
      value < 0 ||
      value > 5000
    ) {
      throw new Error(`Invalid page margin: ${key}.`);
    }
  }

  return normalized;
}

// --------------------------------------------------
// Text helpers
// --------------------------------------------------

function normalizeText(text: string): string {
  return text
    .replace(/\u0000/g, "")
    .replace(/\u00A0/g, " ")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/[ \t]+/g, " ")
    .trim();
}

function safeFontSize(
  fontSize: number,
  fallback: number
): number {
  if (
    !Number.isFinite(fontSize) ||
    fontSize < 4 ||
    fontSize > 100
  ) {
    return fallback;
  }

  return fontSize;
}

// --------------------------------------------------
// Alignment
// --------------------------------------------------

function getAlignment(
  alignment: LayoutBlock["alignment"]
): (typeof AlignmentType)[keyof typeof AlignmentType] {
  switch (alignment) {
    case "center":
      return AlignmentType.CENTER;

    case "right":
      return AlignmentType.RIGHT;

    case "justify":
      return AlignmentType.JUSTIFIED;

    default:
      return AlignmentType.LEFT;
  }
}

// --------------------------------------------------
// Text run creation
// --------------------------------------------------

function createTextRun(
  text: string,
  options: {
    bold?: boolean;
    italic?: boolean;
    fontSize?: number;
    fontFamily?: string;
    color?: string;
  },
  defaults: NormalizedOptions
): TextRun {
  return new TextRun({
    text,

    bold: options.bold ?? false,
    italics: options.italic ?? false,

    font: {
      name:
        options.fontFamily?.trim() ||
        defaults.defaultFont,
    },

    size:
      safeFontSize(
        options.fontSize ?? defaults.defaultFontSize,
        defaults.defaultFontSize
      ) * 2,

    color: options.color ?? "000000",
  });
}

// --------------------------------------------------
// Paragraph creation
// --------------------------------------------------

function createParagraph(
  text: string,
  block: LayoutBlock,
  defaults: NormalizedOptions,
  extra: {
    bold?: boolean;
    italic?: boolean;
    heading?: boolean;
    bullet?: boolean;
    numbered?: boolean;
  } = {}
): Paragraph {
  const normalizedText = normalizeText(text);

  const fontSize = safeFontSize(
    block.fontSize,
    defaults.defaultFontSize
  );

  const children = [
    createTextRun(
      normalizedText,
      {
        bold: extra.bold ?? block.bold,
        italic: extra.italic ?? block.italic,
        fontSize,
        fontFamily: block.fontFamily,
      },
      defaults
    ),
  ];

  // Build options once: docx paragraph properties are readonly.
  const paragraphOptions: ConstructorParameters<
    typeof Paragraph
  >[0] = {
    alignment: getAlignment(block.alignment),

    spacing: {
      before: extra.heading ? 180 : 0,
      after: extra.heading ? 100 : 80,
      line: 276,
    },

    children,

    ...(extra.heading
      ? {
          heading: HeadingLevel.HEADING_2,
          keepNext: true,
        }
      : {}),

    ...(extra.bullet
      ? {
          bullet: {
            level: block.listLevel ?? 0,
          },
          indent: {
            left: 360,
          },
        }
      : {}),

    ...(extra.numbered
      ? {
          numbering: {
            reference: "pdf-numbering",
            level: block.listLevel ?? 0,
          },
          indent: {
            left: 360,
          },
        }
      : {}),
  };

  return new Paragraph(paragraphOptions);
}

// --------------------------------------------------
// Convert layout block into Word paragraphs
// --------------------------------------------------

function convertLayoutBlock(
  block: LayoutBlock,
  defaults: NormalizedOptions
): Paragraph[] {
  const text = normalizeText(block.text);

  if (!text) {
    return [];
  }

  switch (block.type) {
    case "heading":
      return [
        createParagraph(text, block, defaults, {
          bold: true,
          heading: true,
        }),
      ];

    case "bullet":
      return [
        createParagraph(text, block, defaults, {
          bullet: true,
        }),
      ];

    case "numbered-list":
      return [
        createParagraph(text, block, defaults, {
          numbered: true,
        }),
      ];

    case "line":
    case "paragraph":
    default:
      return [
        createParagraph(text, block, defaults),
      ];
  }
}

// --------------------------------------------------
// Table borders
// --------------------------------------------------

function createTableBorders(enabled: boolean) {
  const border = enabled
    ? {
        style: BorderStyle.SINGLE,
        size: 1,
        color: "B7B7B7",
      }
    : {
        style: BorderStyle.NONE,
        size: 0,
        color: "FFFFFF",
      };

  return {
    top: border,
    bottom: border,
    left: border,
    right: border,
    insideHorizontal: border,
    insideVertical: border,
  };
}

// --------------------------------------------------
// Convert PDF table cell
// --------------------------------------------------

function convertTableCell(
  cell: PdfTableCell,
  isHeader: boolean,
  defaults: NormalizedOptions
): TableCell {
  const text = normalizeText(cell.text);

  const paragraph = new Paragraph({
    spacing: {
      before: 40,
      after: 40,
    },

    children: [
      new TextRun({
        text,
        bold: isHeader,

        font: {
          name: defaults.defaultFont,
        },

        size: defaults.defaultFontSize * 2,
      }),
    ],
  });

  return new TableCell({
    children: [paragraph],

    verticalAlign: VerticalAlign.CENTER,

    margins: {
      top: 80,
      bottom: 80,
      left: 100,
      right: 100,
    },

    ...(isHeader
      ? {
          shading: {
            fill: "EAEAEA",
          },
        }
      : {}),
  });
}

// --------------------------------------------------
// Convert table rows
// --------------------------------------------------

function convertTableRows(
  table: PdfTable,
  defaults: NormalizedOptions
): TableRow[] {
  return table.rows.map(
    (row: PdfTableRow, rowIndex: number) => {
      const isHeader =
        defaults.detectTableHeaders &&
        table.hasHeader &&
        rowIndex === 0;

      const cells = row.cells.map(
        (cell: PdfTableCell) =>
          convertTableCell(
            cell,
            isHeader,
            defaults
          )
      );

      return new TableRow({
        children: cells,
        tableHeader: isHeader,
      });
    }
  );
}

// --------------------------------------------------
// Create Word table
// --------------------------------------------------

function convertPdfTable(
  table: PdfTable,
  defaults: NormalizedOptions
): Table {
  const rows = convertTableRows(table, defaults);

  return new Table({
    rows,

    width: {
      size: 100,
      type: WidthType.PERCENTAGE,
    },

    layout: TableLayoutType.AUTOFIT,

    borders: createTableBorders(
      defaults.useTableBorders
    ),
  });
}

// --------------------------------------------------
// Match tables to layout blocks
// --------------------------------------------------

function isBlockInsideTable(
  block: LayoutBlock,
  table: PdfTable
): boolean {
  const blockCenterX =
    block.x + block.width / 2;

  const blockCenterY =
    block.y + block.height / 2;

  const tableRight = table.x + table.width;
  const tableBottom = table.y + table.height;

  return (
    blockCenterX >= table.x - 2 &&
    blockCenterX <= tableRight + 2 &&
    blockCenterY >= table.y - 2 &&
    blockCenterY <= tableBottom + 2
  );
}

// --------------------------------------------------
// Page content generation
// --------------------------------------------------

function createPageContent(
  page: AnalyzedPdfPage,
  tables: PdfTable[],
  defaults: NormalizedOptions
): (Paragraph | Table)[] {
  const content: (Paragraph | Table)[] = [];

  const sortedTables = [...tables].sort(
    (a, b) => a.y - b.y
  );

  const sortedBlocks = [...page.blocks].sort(
    (a, b) => {
      if (a.columnIndex !== b.columnIndex) {
        return a.columnIndex - b.columnIndex;
      }

      return a.y - b.y;
    }
  );

  const emittedTables = new Set<string>();

  for (const block of sortedBlocks) {
    const containingTable = sortedTables.find(
      (table) => isBlockInsideTable(block, table)
    );

    if (containingTable) {
      if (!emittedTables.has(containingTable.id)) {
        content.push(
          convertPdfTable(containingTable, defaults)
        );

        emittedTables.add(containingTable.id);
      }

      continue;
    }

    content.push(
      ...convertLayoutBlock(block, defaults)
    );
  }

  // Include tables even if no layout block overlaps them.
  for (const table of sortedTables) {
    if (!emittedTables.has(table.id)) {
      content.push(
        convertPdfTable(table, defaults)
      );
    }
  }

  if (content.length === 0) {
    content.push(
      new Paragraph({
        children: [],
      })
    );
  }

  return content;
}

// --------------------------------------------------
// Validate analysis result
// --------------------------------------------------

function validateAnalysis(
  analysis: PdfLayoutAnalysisResult
): void {
  if (
    !analysis ||
    !Array.isArray(analysis.pages) ||
    analysis.pages.length === 0
  ) {
    throw new Error(
      "No analyzed PDF pages were provided."
    );
  }

  for (const page of analysis.pages) {
    if (
      !Number.isFinite(page.width) ||
      !Number.isFinite(page.height) ||
      page.width <= 0 ||
      page.height <= 0
    ) {
      throw new Error(
        `Invalid dimensions on page ${page.pageNumber}.`
      );
    }

    if (!Array.isArray(page.blocks)) {
      throw new Error(
        `Invalid layout blocks on page ${page.pageNumber}.`
      );
    }
  }
}

// --------------------------------------------------
// Public API
// --------------------------------------------------

export async function buildEditableDocx(
  analysis: PdfLayoutAnalysisResult,
  tablesByPage: PdfTable[][] = [],
  userOptions: DocxEditableBuilderOptions = {}
): Promise<Buffer> {
  const defaults = normalizeOptions(userOptions);

  validateAnalysis(analysis);

  const sections = analysis.pages.map(
    (page, index) => {
      const pageTables =
        tablesByPage[index] ?? [];

      const children = createPageContent(
        page,
        pageTables,
        defaults
      );

      return {
        properties: {
          type:
            index === 0
              ? SectionType.CONTINUOUS
              : SectionType.NEXT_PAGE,

          page: {
            margin: {
              top: defaults.pageMargins.top,
              bottom: defaults.pageMargins.bottom,
              left: defaults.pageMargins.left,
              right: defaults.pageMargins.right,
            },
          },
        },

        children,
      };
    }
  );

  const numbering = {
    config: [
      {
        reference: "pdf-numbering",

        levels: [
          {
            level: 0,
            format: "decimal" as const,
            text: "%1.",
            alignment: AlignmentType.START,

            style: {
              paragraph: {
                indent: {
                  left: 720,
                  hanging: 360,
                },
              },
            },
          },
        ],
      },
    ],
  };

  const doc = new Document({
    title: defaults.title,
    creator: defaults.author,

    description:
      "Editable Word document converted from PDF.",

    numbering,

    styles: {
      default: {
        document: {
          run: {
            font: defaults.defaultFont,
            size: defaults.defaultFontSize * 2,
          },

          paragraph: {
            spacing: {
              after: 80,
            },
          },
        },
      },
    },

    sections,
  });

  const output = await Packer.toBuffer(doc);

  if (!Buffer.isBuffer(output) || output.length === 0) {
    throw new Error(
      "Failed to generate editable DOCX document."
    );
  }

  return output;
}
