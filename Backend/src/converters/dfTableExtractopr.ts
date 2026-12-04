
import type {
  ExtractedPdfTextItem,
  ExtractedPdfTextPage,
} from "./pdfTextExtractor.js";

import type {
  AnalyzedTextLine,
} from "./pdfLayoutAnalyzer.js";

// --------------------------------------------------
// Types
// --------------------------------------------------

export interface PdfTableCell {
  text: string;

  rowIndex: number;
  columnIndex: number;

  x: number;
  y: number;
  width: number;
  height: number;

  items: ExtractedPdfTextItem[];
}

export interface PdfTableRow {
  rowIndex: number;
  y: number;
  height: number;

  cells: PdfTableCell[];
}

export interface PdfTable {
  id: string;
  pageNumber: number;

  x: number;
  y: number;
  width: number;
  height: number;

  rowCount: number;
  columnCount: number;

  rows: PdfTableRow[];

  confidence: number;

  detectionMethod:
    | "text-alignment"
    | "border-lines"
    | "mixed";

  hasHeader: boolean;
}

export interface PdfTableExtractionOptions {
  minimumRows?: number;
  minimumColumns?: number;

  horizontalTolerance?: number;
  verticalTolerance?: number;

  minimumConfidence?: number;

  includeBorderlessTables?: boolean;
}

export interface PdfTableExtractionResult {
  pageNumber: number;

  tables: PdfTable[];

  totalTables: number;
  totalRows: number;
  totalCells: number;
}

// --------------------------------------------------
// Configuration
// --------------------------------------------------

const DEFAULT_OPTIONS: Required<PdfTableExtractionOptions> = {
  minimumRows: 2,
  minimumColumns: 2,

  horizontalTolerance: 12,
  verticalTolerance: 4,

  minimumConfidence: 0.55,

  includeBorderlessTables: true,
};

// --------------------------------------------------
// Helpers
// --------------------------------------------------

function normalizeText(text: string): string {
  return text
    .replace(/\u00A0/g, " ")
    .replace(/\s+/g, " ")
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

  return sorted.length % 2 === 0
    ? (sorted[middle - 1] + sorted[middle]) / 2
    : sorted[middle];
}

function getLineText(
  line: AnalyzedTextLine
): string {
  return normalizeText(line.text);
}

// --------------------------------------------------
// Detect possible column positions
// --------------------------------------------------

interface ColumnPosition {
  center: number;
  left: number;
  right: number;
  count: number;
}

function clusterColumnPositions(
  lines: AnalyzedTextLine[],
  tolerance: number
): ColumnPosition[] {
  const positions = lines
    .flatMap((line) =>
      line.items.map((item) => ({
        center: item.x + item.width / 2,
        left: item.x,
        right: item.x + item.width,
      }))
    )
    .sort((a, b) => a.center - b.center);

  const clusters: ColumnPosition[] = [];

  for (const position of positions) {
    const existing = clusters.find(
      (cluster) =>
        Math.abs(cluster.center - position.center) <=
        tolerance
    );

    if (!existing) {
      clusters.push({
        center: position.center,
        left: position.left,
        right: position.right,
        count: 1,
      });

      continue;
    }

    existing.count += 1;

    existing.center =
      (
        existing.center * (existing.count - 1) +
        position.center
      ) / existing.count;

    existing.left = Math.min(
      existing.left,
      position.left
    );

    existing.right = Math.max(
      existing.right,
      position.right
    );
  }

  return clusters.sort(
    (a, b) => a.center - b.center
  );
}

// --------------------------------------------------
// Assign text items to columns
// --------------------------------------------------

function findColumnIndex(
  item: ExtractedPdfTextItem,
  columns: ColumnPosition[]
): number {
  const center = item.x + item.width / 2;

  let bestIndex = 0;
  let bestDistance = Number.POSITIVE_INFINITY;

  columns.forEach((column, index) => {
    const distance = Math.abs(
      center - column.center
    );

    if (distance < bestDistance) {
      bestDistance = distance;
      bestIndex = index;
    }
  });

  return bestIndex;
}

// --------------------------------------------------
// Convert lines to table rows
// --------------------------------------------------

interface CandidateRow {
  y: number;
  height: number;

  cells: PdfTableCell[];
}

function createCandidateRows(
  lines: AnalyzedTextLine[],
  columns: ColumnPosition[],
  verticalTolerance: number
): CandidateRow[] {
  const sortedLines = [...lines].sort(
    (a, b) => a.y - b.y
  );

  const rows: CandidateRow[] = [];

  for (const line of sortedLines) {
    const rowCells: PdfTableCell[] = [];

    const groupedItems = new Map<
      number,
      ExtractedPdfTextItem[]
    >();

    for (const item of line.items) {
      const columnIndex = findColumnIndex(
        item,
        columns
      );

      const existing =
        groupedItems.get(columnIndex) ?? [];

      existing.push(item);

      groupedItems.set(
        columnIndex,
        existing
      );
    }

    for (const [columnIndex, items] of groupedItems) {
      const sortedItems = [...items].sort(
        (a, b) => a.x - b.x
      );

      const text = sortedItems
        .map((item) => normalizeText(item.text))
        .filter(Boolean)
        .join(" ");

      if (!text) {
        continue;
      }

      const left = Math.min(
        ...sortedItems.map((item) => item.x)
      );

      const right = Math.max(
        ...sortedItems.map(
          (item) => item.x + item.width
        )
      );

      const top = Math.min(
        ...sortedItems.map((item) => item.y)
      );

      const bottom = Math.max(
        ...sortedItems.map(
          (item) => item.y + item.height
        )
      );

      rowCells.push({
        text,

        rowIndex: 0,
        columnIndex,

        x: left,
        y: top,
        width: right - left,
        height: bottom - top,

        items: sortedItems,
      });
    }

    if (rowCells.length === 0) {
      continue;
    }

    const rowY = line.y;
    const existingRow = rows.find(
      (row) =>
        Math.abs(row.y - rowY) <= verticalTolerance
    );

    if (existingRow) {
      existingRow.cells.push(...rowCells);

      existingRow.height = Math.max(
        existingRow.height,
        line.height
      );

      continue;
    }

    rows.push({
      y: rowY,
      height: line.height,
      cells: rowCells,
    });
  }

  return rows.sort(
    (a, b) => a.y - b.y
  );
}

// --------------------------------------------------
// Calculate table confidence
// --------------------------------------------------

function calculateConfidence(
  rows: CandidateRow[],
  columnCount: number
): number {
  if (rows.length < 2 || columnCount < 2) {
    return 0;
  }

  const rowConsistency =
    rows.reduce((total, row) => {
      const populated = new Set(
        row.cells.map((cell) => cell.columnIndex)
      ).size;

      return total + populated / columnCount;
    }, 0) / rows.length;

  const columnConsistency =
    columnCount > 0
      ? Math.min(
          1,
          rows.filter(
            (row) =>
              new Set(
                row.cells.map(
                  (cell) => cell.columnIndex
                ).values()
              ).size >= 2
          ).length / rows.length
        )
      : 0;

  const rowSpacing = rows
    .slice(1)
    .map(
      (row, index) =>
        row.y - rows[index].y
    );

  const spacingMedian = median(rowSpacing);

  const spacingVariation =
    spacingMedian > 0
      ? averageDeviation(
          rowSpacing,
          spacingMedian
        ) / spacingMedian
      : 1;

  const spacingConsistency = Math.max(
    0,
    1 - Math.min(1, spacingVariation)
  );

  return Math.max(
    0,
    Math.min(
      1,
      rowConsistency * 0.45 +
      columnConsistency * 0.35 +
      spacingConsistency * 0.2
    )
  );
}

function averageDeviation(
  values: number[],
  center: number
): number {
  if (values.length === 0) {
    return 0;
  }

  return (
    values.reduce(
      (total, value) =>
        total + Math.abs(value - center),
      0
    ) / values.length
  );
}

// --------------------------------------------------
// Detect table header
// --------------------------------------------------

function detectHeader(
  rows: CandidateRow[]
): boolean {
  if (rows.length < 2) {
    return false;
  }

  const firstRow = rows[0];
  const secondRow = rows[1];

  const firstCells = firstRow.cells;
  const secondCells = secondRow.cells;

  if (
    firstCells.length < 2 ||
    secondCells.length < 2
  ) {
    return false;
  }

  const firstBoldCount = firstCells.filter(
    (cell) =>
      cell.items.some((item) => item.bold)
  ).length;

  const secondBoldCount = secondCells.filter(
    (cell) =>
      cell.items.some((item) => item.bold)
  ).length;

  const firstBoldRatio =
    firstBoldCount / firstCells.length;

  const secondBoldRatio =
    secondBoldCount / secondCells.length;

  return (
    firstBoldRatio >= 0.5 &&
    firstBoldRatio > secondBoldRatio
  );
}

// --------------------------------------------------
// Build final table
// --------------------------------------------------

function buildTable(
  rows: CandidateRow[],
  pageNumber: number,
  tableIndex: number,
  columnCount: number,
  confidence: number
): PdfTable {
  const allCells = rows.flatMap(
    (row) => row.cells
  );

  const minX = Math.min(
    ...allCells.map((cell) => cell.x)
  );

  const maxX = Math.max(
    ...allCells.map(
      (cell) => cell.x + cell.width
    )
  );

  const minY = Math.min(
    ...rows.map((row) => row.y)
  );

  const maxY = Math.max(
    ...rows.map(
      (row) => row.y + row.height
    )
  );

  const finalRows: PdfTableRow[] = rows.map(
    (row, rowIndex) => {
      const cells: PdfTableCell[] = [];

      for (
        let columnIndex = 0;
        columnIndex < columnCount;
        columnIndex++
      ) {
        const existingCell = row.cells.find(
          (cell) =>
            cell.columnIndex === columnIndex
        );

        cells.push(
          existingCell
            ? {
                ...existingCell,
                rowIndex,
                columnIndex,
              }
            : {
                text: "",
                rowIndex,
                columnIndex,

                x: 0,
                y: row.y,
                width: 0,
                height: row.height,

                items: [],
              }
        );
      }

      return {
        rowIndex,
        y: row.y,
        height: row.height,
        cells,
      };
    }
  );

  return {
    id: `pdf-table-${pageNumber}-${tableIndex}`,

    pageNumber,

    x: minX,
    y: minY,
    width: maxX - minX,
    height: maxY - minY,

    rowCount: finalRows.length,
    columnCount,

    rows: finalRows,

    confidence,

    detectionMethod: "text-alignment",

    hasHeader: detectHeader(rows),
  };
}

// --------------------------------------------------
// Detect candidate tables
// --------------------------------------------------

function detectCandidateTables(
  lines: AnalyzedTextLine[],
  pageNumber: number,
  options: Required<PdfTableExtractionOptions>
): PdfTable[] {
  if (lines.length < options.minimumRows) {
    return [];
  }

  const columns = clusterColumnPositions(
    lines,
    options.horizontalTolerance
  );

  if (columns.length < options.minimumColumns) {
    return [];
  }

  const candidateRows = createCandidateRows(
    lines,
    columns,
    options.verticalTolerance
  );

  const validRows = candidateRows.filter(
    (row) =>
      new Set(
        row.cells.map((cell) => cell.columnIndex)
      ).size >= options.minimumColumns
  );

  if (validRows.length < options.minimumRows) {
    return [];
  }

  const confidence = calculateConfidence(
    validRows,
    columns.length
  );

  if (confidence < options.minimumConfidence) {
    return [];
  }

  return [
    buildTable(
      validRows,
      pageNumber,
      0,
      columns.length,
      confidence
    ),
  ];
}

// --------------------------------------------------
// Public API: Extract tables from analyzed lines
// --------------------------------------------------

export function extractTablesFromLines(
  lines: AnalyzedTextLine[],
  pageNumber: number,
  userOptions: PdfTableExtractionOptions = {}
): PdfTable[] {
  const options = {
    ...DEFAULT_OPTIONS,
    ...userOptions,
  };

  return detectCandidateTables(
    lines,
    pageNumber,
    options
  );
}

// --------------------------------------------------
// Public API: Extract tables from PDF page
// --------------------------------------------------

export function extractPdfPageTables(
  page: ExtractedPdfTextPage,
  lines: AnalyzedTextLine[],
  userOptions: PdfTableExtractionOptions = {}
): PdfTableExtractionResult {
  const tables = extractTablesFromLines(
    lines,
    page.pageNumber,
    userOptions
  );

  return {
    pageNumber: page.pageNumber,

    tables,

    totalTables: tables.length,

    totalRows: tables.reduce(
      (total, table) => total + table.rowCount,
      0
    ),

    totalCells: tables.reduce(
      (total, table) =>
        total +
        table.rows.reduce(
          (rowTotal, row) =>
            rowTotal + row.cells.length,
          0
        ),
      0
    ),
  };
}
