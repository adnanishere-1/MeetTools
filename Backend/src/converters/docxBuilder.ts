
import {
  AlignmentType,
  BorderStyle,
  Document,
  HeadingLevel,
  ImageRun,
  Packer,
  Paragraph,
  SectionType,
  ShadingType,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from "docx";

import JSZip from "jszip";

import type {
  ConvertedPdfDocument,
  ConvertedPdfPage,
  DocumentBlock,
} from "./pdfToWord.converter.js";

// ============================================================
// TYPES
// ============================================================

export type DocxBuildOptions = {
  mode?: "visual" | "editable";
  preserveFormatting?: boolean;
};

type NormalizedBlock = {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  fontSize: number;
  fontFamily: string;
  bold: boolean;
  italic: boolean;
  type: DocumentBlock["type"];
  direction: "ltr" | "rtl";
  alignment: (typeof AlignmentType)[keyof typeof AlignmentType];
  listLevel: number;
  cells: string[];
};

type TextLine = {
  y: number;
  height: number;
  blocks: NormalizedBlock[];
};

type ContentEvent = {
  y: number;
  type: "line" | "table";
  line?: TextLine;
  blocks?: NormalizedBlock[];
};

// ============================================================
// CONSTANTS
// ============================================================

const MIN_FONT_SIZE = 7;
const MAX_FONT_SIZE = 48;

const DEFAULT_FONT_SIZE = 10;
const DEFAULT_FONT_FAMILY = "Arial";

const MAX_PAGE_DIMENSION_POINTS = 1584;

const TABLE_BORDER = {
  style: BorderStyle.SINGLE,
  size: 1,
  color: "D1D5DB",
};

const TABLE_BORDERS = {
  top: TABLE_BORDER,
  bottom: TABLE_BORDER,
  left: TABLE_BORDER,
  right: TABLE_BORDER,
  insideHorizontal: TABLE_BORDER,
  insideVertical: TABLE_BORDER,
};

const NO_BORDERS = {
  top: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
  bottom: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
  left: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
  right: { style: BorderStyle.NONE, size: 0, color: "FFFFFF" },
  insideHorizontal: {
    style: BorderStyle.NONE,
    size: 0,
    color: "FFFFFF",
  },
  insideVertical: {
    style: BorderStyle.NONE,
    size: 0,
    color: "FFFFFF",
  },
};

// ============================================================
// GENERAL HELPERS
// ============================================================

function clamp(
  value: number,
  min: number,
  max: number
): number {
  return Math.min(max, Math.max(min, value));
}

function pointsToTwips(value: number): number {
  if (!Number.isFinite(value)) return 0;

  return Math.max(0, Math.round(value * 20));
}

function pointsToPixels(value: number): number {
  if (!Number.isFinite(value)) return 1;

  return Math.max(1, Math.round(value * (96 / 72)));
}

function normalizeText(value: string): string {
  return value
    .replace(/\u0000/g, "")
    .replace(/\r/g, "")
    .trim();
}

function normalizeFontFamily(
  fontFamily?: string,
  fontName?: string
): string {
  let family =
    fontFamily?.trim() ||
    fontName?.trim() ||
    DEFAULT_FONT_FAMILY;

  family = family
    .replace(/^[A-Z]{6}\+/, "")
    .replace(/[,;]/g, "")
    .replace(/\s+/g, " ")
    .trim();

  if (!family || family.length > 64) {
    return DEFAULT_FONT_FAMILY;
  }

  const safeFonts = [
    "Arial",
    "Calibri",
    "Times New Roman",
    "Courier New",
    "Verdana",
    "Georgia",
    "Tahoma",
    "Trebuchet MS",
  ];

  return (
    safeFonts.find(
      (font) => font.toLowerCase() === family.toLowerCase()
    ) || DEFAULT_FONT_FAMILY
  );
}

// ============================================================
// PAGE VALIDATION
// ============================================================

function validatePage(
  page: ConvertedPdfPage,
  mode: "visual" | "editable"
): void {
  if (
    !Number.isFinite(page.width) ||
    !Number.isFinite(page.height) ||
    page.width <= 0 ||
    page.height <= 0
  ) {
    throw new Error(
      `Invalid page dimensions on page ${page.pageNumber}.`
    );
  }

  if (
    page.width > MAX_PAGE_DIMENSION_POINTS ||
    page.height > MAX_PAGE_DIMENSION_POINTS
  ) {
    throw new Error(
      `Page dimensions exceed Microsoft Word limits on page ${page.pageNumber}.`
    );
  }

  if (!Array.isArray(page.blocks)) {
    throw new Error(
      `Invalid blocks on page ${page.pageNumber}.`
    );
  }

  // Page images are required only in visual mode.
  if (mode === "visual") {
    if (
      !Buffer.isBuffer(page.image) ||
      page.image.length === 0
    ) {
      throw new Error(
        `Missing page image on page ${page.pageNumber}.`
      );
    }

    const signature = page.image
      .subarray(0, 8)
      .toString("hex");

    if (signature !== "89504e470d0a1a0a") {
      throw new Error(
        `Invalid PNG image on page ${page.pageNumber}.`
      );
    }
  }
}

// ============================================================
// BLOCK NORMALIZATION
// ============================================================

function normalizeBlock(
  block: DocumentBlock,
  page: ConvertedPdfPage,
  preserveFormatting: boolean
): NormalizedBlock | null {
  const text = normalizeText(block.text);

  if (!text) return null;

  const x = clamp(
    Number.isFinite(block.x) ? block.x! : 0,
    0,
    page.width
  );

  const originalY = Number.isFinite(block.y)
    ? block.y!
    : 0;

  const width = clamp(
    Number.isFinite(block.width) ? block.width! : 0,
    0,
    Math.max(0, page.width - x)
  );

  const height = clamp(
    Number.isFinite(block.height)
      ? block.height!
      : DEFAULT_FONT_SIZE,
    1,
    page.height
  );

  /*
   * PDF coordinates start at the bottom-left.
   * Word document flow starts at the top-left.
   *
   * Convert PDF baseline coordinates to top-down
   * coordinates for correct reading order and spacing.
   */
  const y = clamp(
    page.height - originalY - height,
    0,
    page.height
  );

  const fontSize = preserveFormatting
    ? clamp(
        Number.isFinite(block.fontSize)
          ? block.fontSize!
          : DEFAULT_FONT_SIZE,
        MIN_FONT_SIZE,
        MAX_FONT_SIZE
      )
    : DEFAULT_FONT_SIZE;

  const fontFamily = preserveFormatting
    ? normalizeFontFamily(
        block.fontFamily,
        block.fontName
      )
    : DEFAULT_FONT_FAMILY;

  const direction =
    block.direction === "rtl" ? "rtl" : "ltr";

  let alignment: (typeof AlignmentType)[keyof typeof AlignmentType];

  if (!preserveFormatting) {
    alignment =
      direction === "rtl"
        ? AlignmentType.RIGHT
        : AlignmentType.LEFT;
  } else {
    alignment =
      block.alignment === "center"
        ? AlignmentType.CENTER
        : block.alignment === "right" ||
            direction === "rtl"
          ? AlignmentType.RIGHT
          : AlignmentType.LEFT;
  }

  return {
    text,
    x,
    y,
    width,
    height,
    fontSize,
    fontFamily,
    bold: preserveFormatting && block.bold === true,
    italic: preserveFormatting && block.italic === true,
    type: block.type,
    direction,
    alignment,
    listLevel: clamp(block.listLevel || 0, 0, 3),
    cells: Array.isArray(block.cells)
      ? block.cells
      : [],
  };
}

// ============================================================
// TEXT RUN
// ============================================================

function createTextRun(
  block: NormalizedBlock
): TextRun {
  return new TextRun({
    text: block.text,
    font: {
      name: block.fontFamily,
      eastAsia: block.fontFamily,
      cs: block.fontFamily,
    },
    size: Math.round(block.fontSize * 2),
    bold: block.bold,
    italics: block.italic,
    color: "222222",
  });
}

// ============================================================
// PARAGRAPH CREATION
// ============================================================

function createHeadingParagraph(
  block: NormalizedBlock,
  pageWidth: number,
  positioned = false
): Paragraph {
  let heading: (typeof HeadingLevel)[keyof typeof HeadingLevel] | undefined;

  switch (block.type) {
    case "title":
      heading = HeadingLevel.TITLE;
      break;

    case "heading":
      heading = HeadingLevel.HEADING_1;
      break;

    case "subheading":
      heading = HeadingLevel.HEADING_2;
      break;
  }

  return new Paragraph({
    heading,
    alignment: block.alignment,

    indent: positioned
      ? undefined
      : block.alignment === AlignmentType.RIGHT
        ? {
            right: pointsToTwips(
              Math.max(
                0,
                pageWidth - block.x - block.width
              )
            ),
          }
        : block.alignment === AlignmentType.LEFT
          ? {
              left: pointsToTwips(block.x),
            }
          : undefined,

    spacing: {
      before: 0,
      after: pointsToTwips(4),
      line: 276,
    },

    keepNext: true,

    children: [
      new TextRun({
        text: block.text,
        font: {
          name: block.fontFamily,
          eastAsia: block.fontFamily,
          cs: block.fontFamily,
        },
        size: Math.round(block.fontSize * 2),
        bold: block.bold || true,
        italics: block.italic,
        color: "222222",
      }),
    ],
  });
}

function createNormalParagraph(
  block: NormalizedBlock,
  pageWidth: number,
  positioned = false
): Paragraph {
  const indent = positioned
    ? undefined
    : block.alignment === AlignmentType.RIGHT
      ? {
          right: pointsToTwips(
            Math.max(
              0,
              pageWidth - block.x - block.width
            )
          ),
        }
      : block.alignment === AlignmentType.LEFT
        ? {
            left: pointsToTwips(block.x),
          }
        : undefined;

  return new Paragraph({
    alignment: block.alignment,
    indent,

    spacing: {
      before: 0,
      after: pointsToTwips(2),
      line: 276,
    },

    children: [createTextRun(block)],
  });
}

function createBulletParagraph(
  block: NormalizedBlock,
  pageWidth: number,
  positioned = false
): Paragraph {
  return new Paragraph({
    alignment: block.alignment,

    bullet: {
      level: block.listLevel,
    },

    indent: positioned
      ? undefined
      : {
          left: pointsToTwips(
            block.x + block.listLevel * 18
          ),
        },

    spacing: {
      before: 0,
      after: pointsToTwips(2),
      line: 276,
    },

    children: [createTextRun(block)],
  });
}

function createNumberedParagraph(
  block: NormalizedBlock,
  pageWidth: number,
  positioned = false
): Paragraph {
  return new Paragraph({
    alignment: block.alignment,

    numbering: {
      reference: "pdf-numbering",
      level: block.listLevel,
    },

    indent: positioned
      ? undefined
      : {
          left: pointsToTwips(
            block.x + block.listLevel * 18
          ),
        },

    spacing: {
      before: 0,
      after: pointsToTwips(2),
      line: 276,
    },

    children: [createTextRun(block)],
  });
}

function createBlockParagraph(
  block: NormalizedBlock,
  pageWidth: number,
  positioned = false
): Paragraph {
  switch (block.type) {
    case "title":
    case "heading":
    case "subheading":
      return createHeadingParagraph(
        block,
        pageWidth,
        positioned
      );

    case "bullet":
      return createBulletParagraph(
        block,
        pageWidth,
        positioned
      );

    case "numbered":
      return createNumberedParagraph(
        block,
        pageWidth,
        positioned
      );

    default:
      return createNormalParagraph(
        block,
        pageWidth,
        positioned
      );
  }
}

// ============================================================
// DETECTED TABLE CREATION
// ============================================================

function createDetectedTable(
  blocks: NormalizedBlock[]
): Table {
  const rows = blocks.map((block, rowIndex) => {
    const cells =
      block.cells.length > 0
        ? block.cells
        : block.text
            .split("\t")
            .map((cell) => cell.trim());

    const safeCells =
      cells.length > 0 ? cells : [""];

    return new TableRow({
      children: safeCells.map(
        (cellText) =>
          new TableCell({
            width: {
              size: 100 / safeCells.length,
              type: WidthType.PERCENTAGE,
            },

            shading:
              rowIndex === 0
                ? {
                    type: ShadingType.CLEAR,
                    fill: "F3F4F6",
                  }
                : undefined,

            margins: {
              top: 80,
              bottom: 80,
              left: 100,
              right: 100,
            },

            children: [
              new Paragraph({
                spacing: {
                  before: 0,
                  after: 0,
                },
                children: [
                  new TextRun({
                    text: cellText,
                    bold: rowIndex === 0,
                    size: 20,
                    font: {
                      name: DEFAULT_FONT_FAMILY,
                    },
                  }),
                ],
              }),
            ],
          })
      ),
    });
  });

  return new Table({
    width: {
      size: 100,
      type: WidthType.PERCENTAGE,
    },
    borders: TABLE_BORDERS,
    rows,
  });
}

// ============================================================
// GROUP BLOCKS INTO VISUAL LINES
// ============================================================

function groupBlocksIntoLines(
  blocks: NormalizedBlock[]
): TextLine[] {
  const sorted = [...blocks].sort((a, b) => {
    if (Math.abs(a.y - b.y) <= 1) {
      return a.x - b.x;
    }

    return a.y - b.y;
  });

  const lines: TextLine[] = [];

  for (const block of sorted) {
    const tolerance = Math.max(
      2,
      Math.min(6, block.fontSize * 0.3)
    );

    let matchingLine: TextLine | undefined;
    let smallestDifference = Infinity;

    for (const line of lines) {
      const difference = Math.abs(
        line.y - block.y
      );

      if (
        difference <= tolerance &&
        difference < smallestDifference
      ) {
        matchingLine = line;
        smallestDifference = difference;
      }
    }

    if (!matchingLine) {
      matchingLine = {
        y: block.y,
        height: block.height,
        blocks: [],
      };

      lines.push(matchingLine);
    }

    matchingLine.blocks.push(block);

    matchingLine.y =
      matchingLine.blocks.reduce(
        (sum, item) => sum + item.y,
        0
      ) / matchingLine.blocks.length;

    matchingLine.height = Math.max(
      matchingLine.height,
      block.height
    );
  }

  for (const line of lines) {
    const isRtl = line.blocks.every(
      (block) => block.direction === "rtl"
    );

    line.blocks.sort((a, b) =>
      isRtl ? b.x - a.x : a.x - b.x
    );
  }

  return lines.sort(
    (a, b) => a.y - b.y
  );
}

// ============================================================
// POSITIONED LINE TABLE
// Used for LTR text blocks sharing the same visual line.
// ============================================================

function createPositionedLineTable(
  line: TextLine,
  pageWidth: number
): Table {
  const sortedBlocks = [...line.blocks].sort(
    (a, b) => a.x - b.x
  );

  const segments: Array<{
    width: number;
    block?: NormalizedBlock;
  }> = [];

  let cursor = 0;

  for (let index = 0; index < sortedBlocks.length; index++) {
    const block = sortedBlocks[index];

    const start = clamp(
      block.x,
      cursor,
      pageWidth
    );

    const nextBlock = sortedBlocks[index + 1];

    const estimatedEnd =
      block.width > 0
        ? block.x + block.width
        : nextBlock
          ? nextBlock.x
          : pageWidth;

    const end = clamp(
      Math.max(estimatedEnd, start + 8),
      start,
      pageWidth
    );

    const gap = start - cursor;

    if (gap > 1) {
      segments.push({
        width: gap,
      });
    }

    const blockWidth = Math.max(
      8,
      end - start
    );

    segments.push({
      width: blockWidth,
      block,
    });

    cursor = Math.max(cursor, end);
  }

  if (cursor < pageWidth) {
    segments.push({
      width: pageWidth - cursor,
    });
  }

  if (segments.length === 0) {
    segments.push({
      width: pageWidth,
    });
  }

  const totalWidth = segments.reduce(
    (sum, segment) => sum + segment.width,
    0
  );

  let assignedPercentage = 0;

  const cells = segments.map(
    (segment, index) => {
      const percentage =
        index === segments.length - 1
          ? Math.max(1, 100 - assignedPercentage)
          : Math.max(
              1,
              Math.round(
                (segment.width / totalWidth) * 100
              )
            );

      assignedPercentage += percentage;

      const paragraph = segment.block
        ? createBlockParagraph(
            segment.block,
            pageWidth,
            true
          )
        : new Paragraph({
            spacing: {
              before: 0,
              after: 0,
            },
            children: [new TextRun("")],
          });

      return new TableCell({
        width: {
          size: percentage,
          type: WidthType.PERCENTAGE,
        },

        margins: {
          top: 0,
          bottom: 0,
          left: 0,
          right: 0,
        },

        children: [paragraph],
      });
    }
  );

  return new Table({
    width: {
      size: 100,
      type: WidthType.PERCENTAGE,
    },

    columnWidths: segments.map((segment) =>
      Math.max(1, Math.round(
        (segment.width / totalWidth) * 9000
      ))
    ),

    borders: NO_BORDERS,

    rows: [
      new TableRow({
        cantSplit: true,
        children: cells,
      }),
    ],
  });
}

// ============================================================
// RTL LINE PARAGRAPH
// Keep RTL text together instead of using LTR-positioned cells.
// ============================================================

function createRtlLineParagraph(
  line: TextLine,
  pageWidth: number
): Paragraph {
  const children: TextRun[] = [];

  for (const block of line.blocks) {
    children.push(createTextRun(block));
  }

  return new Paragraph({
    alignment: AlignmentType.RIGHT,

    spacing: {
      before: 0,
      after: pointsToTwips(2),
      line: 276,
    },

    indent: {
      right: pointsToTwips(
        Math.max(
          0,
          pageWidth -
            Math.max(
              ...line.blocks.map(
                (block) => block.x + block.width
              )
            )
        )
      ),
    },

    children,
  });
}

// ============================================================
// VERTICAL SPACING
// ============================================================

function createVerticalSpacing(
  points: number
): Paragraph {
  return new Paragraph({
    spacing: {
      before: 0,
      after: pointsToTwips(
        Math.max(0, points)
      ),
      line: 1,
    },
    children: [new TextRun("")],
  });
}

// ============================================================
// FULL PAGE IMAGE - VISUAL MODE ONLY
// ============================================================

function createPageImageParagraph(
  page: ConvertedPdfPage
): Paragraph {
  return new Paragraph({
    spacing: {
      before: 0,
      after: 0,
      line: 1,
    },

    children: [
      new ImageRun({
        data: page.image,
        type: "png",
        transformation: {
          width: pointsToPixels(page.width),
          height: pointsToPixels(page.height),
        },
      }),
    ],
  });
}

// ============================================================
// EDITABLE PAGE CONTENT
// ============================================================

function createEditablePageContent(
  page: ConvertedPdfPage,
  preserveFormatting: boolean
): (Paragraph | Table)[] {
  const blocks = page.blocks
    .map((block) =>
      normalizeBlock(
        block,
        page,
        preserveFormatting
      )
    )
    .filter(
      (block): block is NormalizedBlock =>
        block !== null
    )
    .sort((a, b) => a.y - b.y);

  if (blocks.length === 0) {
    return [
      new Paragraph({
        children: [
          new TextRun(
            page.extractedText?.trim() ||
              "No extractable text was found on this page."
          ),
        ],
      }),
    ];
  }

  const nonTableBlocks = blocks.filter(
    (block) => block.type !== "tableRow"
  );

  const lines = groupBlocksIntoLines(
    nonTableBlocks
  );

  const tableGroups: NormalizedBlock[][] = [];

  let currentTable: NormalizedBlock[] = [];

  for (const block of blocks) {
    if (block.type === "tableRow") {
      currentTable.push(block);
    } else if (currentTable.length > 0) {
      tableGroups.push(currentTable);
      currentTable = [];
    }
  }

  if (currentTable.length > 0) {
    tableGroups.push(currentTable);
  }

  const events: ContentEvent[] = [];

  for (const line of lines) {
    events.push({
      y: line.y,
      type: "line",
      line,
    });
  }

  for (const group of tableGroups) {
    events.push({
      y: Math.min(
        ...group.map((block) => block.y)
      ),
      type: "table",
      blocks: group,
    });
  }

  events.sort((a, b) => a.y - b.y);

  const output: (Paragraph | Table)[] = [];

  let previousBottom = 0;

  for (const event of events) {
    const verticalGap = Math.max(
      0,
      event.y - previousBottom
    );

    if (verticalGap > 2) {
      output.push(
        createVerticalSpacing(verticalGap)
      );
    }

    if (
      event.type === "table" &&
      event.blocks
    ) {
      output.push(
        createDetectedTable(event.blocks)
      );

      previousBottom = Math.max(
        ...event.blocks.map(
          (block) => block.y + block.height
        )
      );

      continue;
    }

    if (event.line) {
      const line = event.line;

      const isRtl = line.blocks.every(
        (block) => block.direction === "rtl"
      );

      if (line.blocks.length === 1) {
        output.push(
          createBlockParagraph(
            line.blocks[0],
            page.width
          )
        );
      } else if (isRtl) {
        output.push(
          createRtlLineParagraph(
            line,
            page.width
          )
        );
      } else {
        output.push(
          createPositionedLineTable(
            line,
            page.width
          )
        );
      }

      previousBottom = Math.max(
        line.y + line.height,
        ...line.blocks.map(
          (block) => block.y + block.height
        )
      );
    }
  }

  if (output.length === 0) {
    output.push(
      new Paragraph({
        children: [
          new TextRun(
            page.extractedText?.trim() || ""
          ),
        ],
      })
    );
  }

  return output;
}

// ============================================================
// PAGE CONTENT BY MODE
// ============================================================

function createPageContent(
  page: ConvertedPdfPage,
  mode: "visual" | "editable",
  preserveFormatting: boolean
): (Paragraph | Table)[] {
  if (mode === "visual") {
    return [
      createPageImageParagraph(page),
    ];
  }

  return createEditablePageContent(
    page,
    preserveFormatting
  );
}

// ============================================================
// PAGE SECTION
// ============================================================

function createPageSection(
  page: ConvertedPdfPage,
  index: number,
  mode: "visual" | "editable",
  preserveFormatting: boolean
) {
  validatePage(page, mode);

  return {
    properties: {
      type:
        index === 0
          ? SectionType.CONTINUOUS
          : SectionType.NEXT_PAGE,

      page: {
        size: {
          width: pointsToTwips(page.width),
          height: pointsToTwips(page.height),
        },

        margin: {
          top: 0,
          right: 0,
          bottom: 0,
          left: 0,
          header: 0,
          footer: 0,
          gutter: 0,
        },
      },
    },

    children: createPageContent(
      page,
      mode,
      preserveFormatting
    ),
  };
}

// ============================================================
// DOCX ZIP VERIFICATION
// ============================================================

async function verifyDocx(
  output: Buffer,
  expectedPages: number,
  mode: "visual" | "editable"
): Promise<void> {
  console.log(
    "\n========== DOCX VERIFICATION =========="
  );

  console.log(
    "[DOCX VERIFY] File size:",
    output.length
  );

  const zip = await JSZip.loadAsync(output);

  const mediaFiles = Object.keys(zip.files).filter(
    (name) =>
      name.startsWith("word/media/") &&
      !zip.files[name].dir
  );

  const documentFile = zip.file(
    "word/document.xml"
  );

  const relationshipsFile = zip.file(
    "word/_rels/document.xml.rels"
  );

  const documentXml = documentFile
    ? await documentFile.async("string")
    : "";

  const relationshipsXml = relationshipsFile
    ? await relationshipsFile.async("string")
    : "";

  const hasDrawing =
    /<w:drawing(?:\s|>)/.test(documentXml);

  const hasImageRelationship =
    relationshipsXml.includes("/image");

  const hasText =
    /<w:t(?:\s|>)/.test(documentXml);

  console.log(
    "[DOCX VERIFY] Mode:",
    mode
  );

  console.log(
    "[DOCX VERIFY] Expected PDF pages:",
    expectedPages
  );

  console.log(
    "[DOCX VERIFY] Embedded media count:",
    mediaFiles.length
  );

  console.log(
    "[DOCX VERIFY] document.xml exists:",
    Boolean(documentFile)
  );

  console.log(
    "[DOCX VERIFY] relationships file exists:",
    Boolean(relationshipsFile)
  );

  console.log(
    "[DOCX VERIFY] Has image drawing:",
    hasDrawing
  );

  console.log(
    "[DOCX VERIFY] Has image relationship:",
    hasImageRelationship
  );

  console.log(
    "[DOCX VERIFY] Has editable text:",
    hasText
  );

  if (!documentFile || !relationshipsFile) {
    throw new Error(
      "DOCX verification failed: required Word XML files are missing."
    );
  }

  if (mode === "visual") {
    const mediaDetails = await Promise.all(
      mediaFiles.map(async (name) => {
        const file = zip.file(name);

        if (!file) {
          return {
            name,
            exists: false,
            validPng: false,
          };
        }

        const buffer = await file.async(
          "nodebuffer"
        );

        return {
          name,
          exists: true,
          size: buffer.length,
          validPng:
            buffer.subarray(0, 8).toString("hex") ===
            "89504e470d0a1a0a",
        };
      })
    );

    console.log(
      "[DOCX VERIFY] Visual media:",
      mediaDetails
    );

    const allImagesValid =
      mediaDetails.length === expectedPages &&
      mediaDetails.every(
        (item) =>
          item.exists && item.validPng
      );

    console.log(
      "[DOCX VERIFY] All visual page images valid:",
      allImagesValid
    );

    if (!allImagesValid || !hasDrawing) {
      throw new Error(
        "Visual DOCX verification failed."
      );
    }
  }

  if (mode === "editable") {
    if (!hasText) {
      throw new Error(
        "Editable DOCX contains no text elements."
      );
    }

    if (mediaFiles.length > 0 || hasDrawing) {
      throw new Error(
        "Editable DOCX unexpectedly contains embedded page images."
      );
    }

    console.log(
      "[DOCX VERIFY] Editable document contains no page images."
    );
  }

  console.log(
    "========== END DOCX VERIFICATION ==========\n"
  );
}

// ============================================================
// BUILD DOCX
// ============================================================

export async function buildDocxFromBlocks(
  convertedDocument: ConvertedPdfDocument,
  options: DocxBuildOptions = {}
): Promise<Buffer> {
  if (
    !convertedDocument ||
    !Array.isArray(convertedDocument.pages) ||
    convertedDocument.pages.length === 0
  ) {
    throw new Error(
      "No converted PDF pages were provided."
    );
  }

  // Editable is now the default mode.
  const mode = options.mode ?? "editable";

  const preserveFormatting =
    options.preserveFormatting ?? true;

  if (
    mode !== "visual" &&
    mode !== "editable"
  ) {
    throw new Error(
      `Unsupported PDF to Word mode: ${String(mode)}`
    );
  }

  console.log(
    "[DOCX BUILD] Starting DOCX generation."
  );

  console.log(
    "[DOCX BUILD] Mode:",
    mode
  );

  console.log(
    "[DOCX BUILD] Preserve formatting:",
    preserveFormatting
  );

  console.log(
    "[DOCX BUILD] Total pages:",
    convertedDocument.pages.length
  );

  const sections = convertedDocument.pages.map(
    (page, index) =>
      createPageSection(
        page,
        index,
        mode,
        preserveFormatting
      )
  );

  const doc = new Document({
    creator: "MeetTools Document Converter",
    title: "PDF to Word",

    description:
      mode === "visual"
        ? "Visual PDF to Word conversion"
        : "Editable PDF to Word conversion",

    styles: {
      default: {
        document: {
          run: {
            font: DEFAULT_FONT_FAMILY,
            size: 20,
            color: "222222",
          },

          paragraph: {
            spacing: {
              line: 276,
              after: 40,
            },
          },
        },
      },
    },

    numbering: {
      config: [
        {
          reference: "pdf-numbering",

          levels: [
            {
              level: 0,
              format: "decimal",
              text: "%1.",
              alignment: AlignmentType.LEFT,
              style: {
                paragraph: {
                  indent: {
                    left: 720,
                    hanging: 360,
                  },
                },
              },
            },

            {
              level: 1,
              format: "lowerLetter",
              text: "%2.",
              alignment: AlignmentType.LEFT,
              style: {
                paragraph: {
                  indent: {
                    left: 1080,
                    hanging: 360,
                  },
                },
              },
            },

            {
              level: 2,
              format: "lowerRoman",
              text: "%3.",
              alignment: AlignmentType.LEFT,
              style: {
                paragraph: {
                  indent: {
                    left: 1440,
                    hanging: 360,
                  },
                },
              },
            },

            {
              level: 3,
              format: "decimal",
              text: "%4.",
              alignment: AlignmentType.LEFT,
              style: {
                paragraph: {
                  indent: {
                    left: 1800,
                    hanging: 360,
                  },
                },
              },
            },
          ],
        },
      ],
    },

    sections,
  });

  const output = await Packer.toBuffer(doc);

  if (!output || output.length === 0) {
    throw new Error(
      "DOCX generation produced an empty file."
    );
  }

  const result = Buffer.from(output);

  await verifyDocx(
    result,
    convertedDocument.pages.length,
    mode
  );

  console.log(
    "[DOCX BUILD] DOCX generation completed:",
    result.length,
    "bytes"
  );

  return result;
}
