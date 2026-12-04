import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import * as XLSX from "xlsx";
import JSZip from "jszip";

export type ExcelPdfConversionType = "excel-to-pdf" | "pdf-to-excel";

export interface ExcelPdfProcessorInput {
  inputPath: string;
  outputDir: string;
  conversionType: ExcelPdfConversionType;
  options?: {
    pageSelection?: string;
    orientation?: "auto" | "portrait" | "landscape";
    fitMode?: "normal" | "fit-width" | "fit-one-page";
    selectedSheets?: string[];
    preserveFormatting?: boolean;
  };
}

export interface ExcelPdfProcessorResult {
  outputFiles: string[];
  outputFormat: "pdf" | "xlsx";
  pageCount: number;
}

interface PdfTextItem {
  str: string;
  transform: number[];
  width: number;
  height: number;
  hasEOL?: boolean;
}

interface PositionedText {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  hasEOL: boolean;
}

interface ExtractedRow {
  y: number;
  items: PositionedText[];
}

const MAX_INPUT_SIZE = 100 * 1024 * 1024;
const PROCESS_TIMEOUT = 120_000;
const MAX_STDERR_SIZE = 10_000;
const EXCEL_EXTENSIONS = [".xls", ".xlsx", ".csv"];


function getLibreOfficePath(): string {
  const configuredPath = process.env.LIBREOFFICE_PATH;
  if (!configuredPath) {
    throw new Error("LIBREOFFICE_PATH is not configured in environment variables.");
  }
  return path.resolve(configuredPath);
}

// =====================================
// INPUT VALIDATION
// =====================================

async function validateInput(
  inputPath: string,
  conversionType: ExcelPdfConversionType
): Promise<string> {
  const resolvedPath = path.resolve(inputPath);
  const stats = await fs.stat(resolvedPath);

  if (!stats.isFile()) throw new Error("Input path is not a file.");
  if (stats.size <= 0) throw new Error("Input file is empty.");
  if (stats.size > MAX_INPUT_SIZE) throw new Error("Input file exceeds the 100 MB limit.");

  const extension = path.extname(resolvedPath).toLowerCase();

  if (conversionType === "excel-to-pdf") {
    if (!EXCEL_EXTENSIONS.includes(extension)) {
      throw new Error("Only XLS, XLSX and CSV files are supported.");
    }
    return resolvedPath;
  }

  if (conversionType === "pdf-to-excel") {
    if (extension !== ".pdf") throw new Error("Only PDF files are supported.");

    const fileHandle = await fs.open(resolvedPath, "r");
    try {
      const header = Buffer.alloc(5);
      await fileHandle.read(header, 0, 5, 0);
      if (header.toString("ascii") !== "%PDF-") {
        throw new Error("Invalid PDF file.");
      }
    } finally {
      await fileHandle.close();
    }
    return resolvedPath;
  }

  throw new Error("Unsupported Excel conversion type.");
}

// =====================================
// OUTPUT DIRECTORY
// =====================================

async function ensureOutputDirectory(outputDir: string): Promise<string> {
  const resolvedDir = path.resolve(outputDir);
  await fs.mkdir(resolvedDir, { recursive: true, mode: 0o700 });
  const stats = await fs.stat(resolvedDir);
  if (!stats.isDirectory()) throw new Error("Output path is not a directory.");
  return resolvedDir;
}

// =====================================
// LIBREOFFICE PROCESS
// =====================================

function runLibreOffice(
  executable: string,
  args: string[],
  timeoutMs: number
): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(executable, args, {
      windowsHide: true,
      shell: false,
      stdio: ["ignore", "ignore", "pipe"],
    });

    let stderr = "";
    let settled = false;

    const timeout = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill();
      reject(new Error("LibreOffice conversion timed out."));
    }, timeoutMs);

    child.stderr?.on("data", (chunk: Buffer) => {
      if (stderr.length < MAX_STDERR_SIZE) stderr += chunk.toString();
    });

    child.once("error", (error) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);
      reject(new Error(`Unable to start LibreOffice: ${error.message}`));
    });

    child.once("close", (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timeout);

      if (code !== 0) {
        reject(new Error(
          `LibreOffice conversion failed (exit ${code}): ${stderr.slice(0, 2000)}`
        ));
        return;
      }
      resolve();
    });
  });
}

function pathToFileUrl(directory: string): string {
  const normalized = path.resolve(directory).replace(/\\/g, "/");
  return `file:///${normalized.replace(/^\/+/, "")}`;
}

// =====================================
// WORKBOOK PRINT SETTINGS / SHEET PICK
// =====================================

function getXmlAttribute(tag: string, attribute: string): string | undefined {
  const escaped = attribute.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const match = tag.match(new RegExp(`\\b${escaped}="([^"]*)"`, "i"));
  return match?.[1];
}

function setXmlAttribute(attributes: string, name: string, value: string): string {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const expression = new RegExp(`\\s${escaped}="[^"]*"`, "i");
  if (expression.test(attributes)) {
    return attributes.replace(expression, ` ${name}="${value}"`);
  }
  return `${attributes} ${name}="${value}"`;
}

function patchPageSetupXml(
  xml: string,
  options?: ExcelPdfProcessorInput["options"]
): string {
  const orientation = options?.orientation;
  const fitMode = options?.fitMode;
  const shouldPatchOrientation = orientation === "landscape" || orientation === "portrait";
  const shouldPatchFit = fitMode === "fit-width" || fitMode === "fit-one-page" || fitMode === "normal";
  if (!shouldPatchOrientation && !shouldPatchFit) return xml;

  const attributes: Record<string, string> = {};
  if (shouldPatchOrientation) {
    attributes.orientation = orientation!;
    attributes.paperSize = "9"; // Standard A4; do not set custom paperWidth/paperHeight.
  }
  if (fitMode === "fit-width") {
    attributes.fitToWidth = "1";
    attributes.fitToHeight = "0";
  } else if (fitMode === "fit-one-page") {
    attributes.fitToWidth = "1";
    attributes.fitToHeight = "1";
  } else if (fitMode === "normal") {
    attributes.fitToWidth = "0";
    attributes.fitToHeight = "0";
  }

  const setupMatch = xml.match(/<pageSetup\b([^>]*?)(\/?)>/i);
  if (setupMatch) {
    let attrs = setupMatch[1];
    if (shouldPatchOrientation) {
      attrs = attrs.replace(/\spaperWidth="[^"]*"/gi, "")
        .replace(/\spaperHeight="[^"]*"/gi, "");
    }
    if (shouldPatchFit) {
      attrs = attrs.replace(/\sscale="[^"]*"/gi, "")
        .replace(/\sfitToWidth="[^"]*"/gi, "")
        .replace(/\sfitToHeight="[^"]*"/gi, "");
    }
    for (const [key, value] of Object.entries(attributes)) attrs = setXmlAttribute(attrs, key, value);
    xml = xml.replace(setupMatch[0], `<pageSetup${attrs}/>`);
  } else {
    const setup = `<pageSetup ${Object.entries(attributes).map(([key, value]) => `${key}="${value}"`).join(" ")}/>`;
    if (/<pageMargins\b[^>]*\/>/i.test(xml)) {
      xml = xml.replace(/(<pageMargins\b[^>]*\/>)/i, `$1${setup}`);
    } else {
      xml = xml.replace(/<\/worksheet>/i, `${setup}</worksheet>`);
    }
  }

  if (shouldPatchFit) {
    const fitToPage = fitMode === "normal" ? "0" : "1";
    const updatePageSetUpPr = (inner: string): string => {
      if (/<pageSetUpPr\b[^>]*\/>/i.test(inner)) {
        return inner.replace(/<pageSetUpPr\b([^>]*)\/>/i,
          (_tag, attrs: string) => `<pageSetUpPr${setXmlAttribute(attrs, "fitToPage", fitToPage)}/>`);
      }
      if (/<pageSetUpPr\b[^>]*>[\s\S]*?<\/pageSetUpPr>/i.test(inner)) {
        return inner.replace(/<pageSetUpPr\b([^>]*)>([\s\S]*?)<\/pageSetUpPr>/i,
          (_tag, attrs: string, content: string) => `<pageSetUpPr${setXmlAttribute(attrs, "fitToPage", fitToPage)}>${content}</pageSetUpPr>`);
      }
      return `${inner}<pageSetUpPr fitToPage="${fitToPage}"/>`;
    };

    if (/<sheetPr\b[^>]*>[\s\S]*?<\/sheetPr>/i.test(xml)) {
      xml = xml.replace(/<sheetPr\b([^>]*)>([\s\S]*?)<\/sheetPr>/i,
        (_whole, attrs: string, inner: string) => `<sheetPr${attrs}>${updatePageSetUpPr(inner)}</sheetPr>`);
    } else if (/<sheetPr\b[^>]*\/>/i.test(xml)) {
      xml = xml.replace(/<sheetPr\b([^>]*)\/>/i,
        (_tag, attrs: string) => `<sheetPr${attrs}><pageSetUpPr fitToPage="${fitToPage}"/></sheetPr>`);
    } else {
      xml = xml.replace(/<\/worksheet>/i,
        `<sheetPr><pageSetUpPr fitToPage="${fitToPage}"/></sheetPr></worksheet>`);
    }
  }
  return xml;
}

async function patchWorkbookXml(
  stagingPath: string,
  options?: ExcelPdfProcessorInput["options"]
): Promise<void> {
  const zip = await JSZip.loadAsync(await fs.readFile(stagingPath));
  const workbookFile = zip.file("xl/workbook.xml");
  const relsFile = zip.file("xl/_rels/workbook.xml.rels");
  if (!workbookFile || !relsFile) {
    throw new Error("Unable to locate workbook XML relationships for print setup.");
  }

  const workbookXml = await workbookFile.async("string");
  const relsXml = await relsFile.async("string");
  const relationshipTargets = new Map<string, string>();

  for (const match of relsXml.matchAll(/<Relationship\b([^>]*)\/?>/gi)) {
    const attrs = match[1];
    const id = getXmlAttribute(attrs, "Id");
    const target = getXmlAttribute(attrs, "Target");
    if (!id || !target) continue;
    const resolved = target.startsWith("/")
      ? target.replace(/^\/+/, "")
      : path.posix.normalize(path.posix.join("xl", target));
    relationshipTargets.set(id, resolved);
  }

  const sheetTags = [...workbookXml.matchAll(/<sheet\b[^>]*\/?>/gi)];
  for (const match of sheetTags) {
    const tag = match[0];
    const relationshipId =
      getXmlAttribute(tag, "r:id") ??
      getXmlAttribute(tag, "id");
    if (!relationshipId) continue;

    const target = relationshipTargets.get(relationshipId);
    if (!target) continue;

    const worksheetFile = zip.file(target);
    if (!worksheetFile) continue;

    const worksheetXml = await worksheetFile.async("string");
    zip.file(target, patchPageSetupXml(worksheetXml, options));
  }

  await fs.writeFile(
    stagingPath,
    await zip.generateAsync({ type: "nodebuffer", compression: "DEFLATE" })
  );
}

async function prepareWorkbookForPdf(
  inputPath: string,
  stagingPath: string,
  options?: ExcelPdfProcessorInput["options"]
): Promise<void> {
  const workbook = XLSX.readFile(inputPath, {
    cellStyles: true,
    cellDates: true,
  });

  const requestedSheets =
    options?.selectedSheets?.filter(
      (name) => typeof name === "string" && name.trim()
    ) ?? [];

  if (requestedSheets.length) {
    const missing = requestedSheets.filter(
      (name) => !workbook.SheetNames.includes(name)
    );
    if (missing.length) {
      throw new Error(`Selected sheet(s) not found: ${missing.join(", ")}`);
    }
    workbook.SheetNames = requestedSheets;
    workbook.Sheets = Object.fromEntries(
      requestedSheets.map((name) => [name, workbook.Sheets[name]])
    );
  }

  if (!workbook.SheetNames.length) {
    throw new Error("No worksheets available for PDF conversion.");
  }

  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    if (!sheet) continue;
    const pageSetup = (sheet["!pageSetup"] ?? {}) as Record<string, unknown>;
    const sheetProperties = (sheet["!sheetPr"] ?? {}) as Record<string, unknown>;
    const pageSetUpPr = (sheetProperties.pageSetUpPr ?? {}) as Record<string, unknown>;

    if (options?.orientation === "landscape" || options?.orientation === "portrait") {
      pageSetup.orientation = options.orientation;
      // Use standard A4 paper size. Avoid custom width/height values because
      // they can be interpreted inconsistently by LibreOffice during PDF export.
      pageSetup.paperSize = 9;
      delete pageSetup.paperWidth;
      delete pageSetup.paperHeight;
    }

    if (options?.fitMode === "fit-width") {
      pageSetup.fitToWidth = 1;
      pageSetup.fitToHeight = 0;
      pageSetup.scale = undefined;
      pageSetUpPr.fitToPage = true;
    } else if (options?.fitMode === "fit-one-page") {
      pageSetup.fitToWidth = 1;
      pageSetup.fitToHeight = 1;
      pageSetup.scale = undefined;
      pageSetUpPr.fitToPage = true;
    } else if (options?.fitMode === "normal") {
      pageSetUpPr.fitToPage = false;
    }

    sheet["!pageSetup"] = pageSetup as XLSX.WorkSheet["!pageSetup"];
    sheetProperties.pageSetUpPr = pageSetUpPr;
    sheet["!sheetPr"] = sheetProperties as XLSX.WorkSheet["!sheetPr"];
  }

  XLSX.writeFile(workbook, stagingPath, {
    bookType: "xlsx",
    compression: true,
    cellStyles: true,
  });

  await patchWorkbookXml(stagingPath, options);
}

// =====================================
// PAGE SELECTION (LENIENT — clamps to available pages)
// =====================================

function parsePageSelection(
  selection: string | undefined,
  totalPages: number
): number[] {
  if (totalPages < 1) throw new Error("Generated PDF contains no pages.");

  if (!selection || selection.trim().toLowerCase() === "all") {
    return Array.from({ length: totalPages }, (_, index) => index);
  }

  const pages = new Set<number>();

  for (const part of selection.split(",")) {
    const value = part.trim();
    if (!value) throw new Error("Page selection contains an empty value.");

    // Range: "1-5"
    const rangeMatch = value.match(/^(\d+)\s*-\s*(\d+)$/);
    if (rangeMatch) {
      const start = Number(rangeMatch[1]);
      let end = Number(rangeMatch[2]);

      if (
        !Number.isSafeInteger(start) ||
        !Number.isSafeInteger(end) ||
        start < 1 ||
        end < start
      ) {
        throw new Error(`Invalid page range "${value}".`);
      }

      // LENIENT: clamp end to totalPages
      if (end > totalPages) {
        console.warn(
          `[ExcelPdf] Page range "${value}" exceeds PDF page count (${totalPages}). Clamping.`
        );
        end = totalPages;
      }

      // If start is beyond available pages, skip this range
      if (start > totalPages) {
        console.warn(
          `[ExcelPdf] Page start ${start} exceeds PDF page count (${totalPages}). Skipping.`
        );
        continue;
      }

      for (let page = start; page <= end; page++) pages.add(page - 1);
      continue;
    }

    // Single page: "3"
    if (!/^\d+$/.test(value)) {
      throw new Error(`Invalid page selection "${value}". Use e.g. 1,3-5.`);
    }

    const page = Number(value);
    if (!Number.isSafeInteger(page) || page < 1) {
      throw new Error(`Invalid page number "${value}".`);
    }

    // LENIENT: skip pages beyond available count
    if (page > totalPages) {
      console.warn(
        `[ExcelPdf] Page ${page} exceeds PDF page count (${totalPages}). Skipping.`
      );
      continue;
    }

    pages.add(page - 1);
  }

  if (!pages.size) {
    throw new Error(
      `No valid pages selected. PDF has ${totalPages} page(s).`
    );
  }

  return [...pages].sort((a, b) => a - b);
}

// =====================================
// EXCEL / CSV -> PDF
// =====================================

async function convertExcelToPdf(
  inputPath: string,
  outputDir: string,
  options?: ExcelPdfProcessorInput["options"]
): Promise<ExcelPdfProcessorResult> {
  const libreOffice = getLibreOfficePath();
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "meektools-excel-"));
  const profileDir = path.join(tempDir, "lo-profile");
  await fs.mkdir(profileDir, { recursive: true });

  const stagingPath = path.join(tempDir, "prepared-workbook.xlsx");
  const generatedPath = path.join(tempDir, "prepared-workbook.pdf");
  const outputPath = path.join(outputDir, `${crypto.randomUUID()}.pdf`);

  try {
    await prepareWorkbookForPdf(inputPath, stagingPath, options);

    await runLibreOffice(
      libreOffice,
      [
        `-env:UserInstallation=${pathToFileUrl(profileDir)}`,
        "--headless",
        "--convert-to",
        "pdf",
        "--outdir",
        tempDir,
        stagingPath,
      ],
      PROCESS_TIMEOUT
    );

    const stats = await fs.stat(generatedPath);
    if (!stats.isFile() || stats.size === 0) {
      throw new Error("LibreOffice did not generate a valid PDF.");
    }

    // Check the page geometry before copying pages. This catches the malformed
    // near-zero-sized blank PDF seen when custom Excel paper dimensions are misread.
    const { PDFDocument } = await import("pdf-lib");
    const sourcePdf = await PDFDocument.load(
      await fs.readFile(generatedPath),
      { updateMetadata: false }
    );
    if (sourcePdf.getPageCount() < 1) {
      throw new Error("Excel conversion produced a PDF with no pages.");
    }
    for (const [pageIndex, page] of sourcePdf.getPages().entries()) {
      const { width, height } = page.getSize();
      if (!Number.isFinite(width) || !Number.isFinite(height) || width < 72 || height < 72) {
        throw new Error(`Excel conversion failed: page ${pageIndex + 1} has invalid dimensions (${width.toFixed(2)} x ${height.toFixed(2)} pt). Check the Excel print area and page setup, then try again.`);
      }
    }

    // Preserve LibreOffice's page content; do not redraw/re-embed to force orientation.

    const indices = parsePageSelection(
      options?.pageSelection,
      sourcePdf.getPageCount()
    );

    const selectedPdf = await PDFDocument.create();
    const pages = await selectedPdf.copyPages(sourcePdf, indices);
    pages.forEach((page) => selectedPdf.addPage(page));

    await fs.writeFile(outputPath, await selectedPdf.save());

    const finalStats = await fs.stat(outputPath);
    if (!finalStats.isFile() || finalStats.size === 0) {
      throw new Error("Selected-page PDF generation failed.");
    }

    return {
      outputFiles: [outputPath],
      outputFormat: "pdf",
      pageCount: selectedPdf.getPageCount(),
    };
  } catch (error) {
    await fs.rm(outputPath, { force: true }).catch(() => undefined);
    throw error;
  } finally {
    await fs.rm(tempDir, { recursive: true, force: true }).catch(() => undefined);
  }
}

// =====================================
// PDF TEXT EXTRACTION
// =====================================

async function extractPdfPages(inputPath: string): Promise<PositionedText[][]> {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const buffer = await fs.readFile(inputPath);

  const loadingTask = pdfjs.getDocument({
    data: new Uint8Array(buffer),
    useSystemFonts: true,
    isEvalSupported: false,
  });

  const pdf = await loadingTask.promise;
  const pages: PositionedText[][] = [];

  try {
    for (let pageNumber = 1; pageNumber <= pdf.numPages; pageNumber++) {
      const page = await pdf.getPage(pageNumber);
      const content = await page.getTextContent();
      const items: PositionedText[] = [];

      for (const rawItem of content.items) {
        if (!("str" in rawItem)) continue;

        const item = rawItem as PdfTextItem;
        const text = item.str?.trim();
        if (!text) continue;

        const transform = item.transform;
        if (!transform || transform.length < 6) continue;

        items.push({
          text,
          x: transform[4],
          y: transform[5],
          width: Math.abs(item.width || 0),
          height: Math.abs(item.height || transform[3] || 10),
          hasEOL: item.hasEOL === true,
        });
      }

      pages.push(items);
      page.cleanup();
    }
  } finally {
    await pdf.destroy();
  }

  return pages;
}

// =====================================
// GROUP TEXT INTO ROWS
// =====================================

function groupItemsIntoRows(items: PositionedText[]): ExtractedRow[] {
  const sorted = [...items].sort((a, b) => {
    if (Math.abs(b.y - a.y) > 3) return b.y - a.y;
    return a.x - b.x;
  });

  const rows: ExtractedRow[] = [];
  const rowTolerance = 3;

  for (const item of sorted) {
    let row = rows.find(
      (candidate) => Math.abs(candidate.y - item.y) <= rowTolerance
    );

    if (!row) {
      row = { y: item.y, items: [] };
      rows.push(row);
    }
    row.items.push(item);
  }

  for (const row of rows) row.items.sort((a, b) => a.x - b.x);
  return rows.sort((a, b) => b.y - a.y);
}

// =====================================
// DETECT COLUMNS
// =====================================

function convertRowToCells(row: ExtractedRow): string[] {
  if (!row.items.length) return [];

  const cells: string[] = [];
  let currentText = row.items[0].text;
  let previousItem = row.items[0];

  for (let index = 1; index < row.items.length; index++) {
    const item = row.items[index];
    const gap = item.x - (previousItem.x + previousItem.width);
    const estimatedCharacterWidth =
      previousItem.width / Math.max(previousItem.text.length, 1);
    const columnGap = Math.max(18, estimatedCharacterWidth * 2.5);

    if (gap > columnGap || previousItem.hasEOL) {
      cells.push(currentText.trim());
      currentText = item.text;
    } else {
      currentText += ` ${item.text}`;
    }
    previousItem = item;
  }

  cells.push(currentText.trim());
  return cells;
}

// =====================================
// PDF -> EXCEL / XLSX
// =====================================

async function convertPdfToExcel(
  inputPath: string,
  outputDir: string
): Promise<ExcelPdfProcessorResult> {
  const pages = await extractPdfPages(inputPath);
  if (!pages.length) throw new Error("PDF does not contain readable pages.");

  const workbook = XLSX.utils.book_new();
  let totalRows = 0;

  for (let pageIndex = 0; pageIndex < pages.length; pageIndex++) {
    const pageItems = pages[pageIndex];
    const worksheetName = `Page ${pageIndex + 1}`;
    const rows = groupItemsIntoRows(pageItems);
    const worksheetData: string[][] = [];

    for (const row of rows) {
      const cells = convertRowToCells(row);
      if (cells.length) {
        worksheetData.push(cells);
        totalRows++;
      }
    }

    if (!worksheetData.length) {
      worksheetData.push(["No readable text found on this page."]);
    }

    const worksheet = XLSX.utils.aoa_to_sheet(worksheetData);
    worksheet["!cols"] = [];

    const maxColumns = Math.max(
      ...worksheetData.map((row) => row.length),
      1
    );

    for (let column = 0; column < maxColumns; column++) {
      const maxLength = Math.max(
        ...worksheetData.map(
          (row) => String(row[column] ?? "").length
        ),
        10
      );

      worksheet["!cols"]![column] = {
        wch: Math.min(maxLength + 2, 50),
      };
    }

    XLSX.utils.book_append_sheet(workbook, worksheet, worksheetName);
  }

  if (totalRows === 0) {
    throw new Error("No extractable text was found in the PDF.");
  }

  const outputPath = path.join(outputDir, `${crypto.randomUUID()}.xlsx`);

  try {
    XLSX.writeFile(workbook, outputPath, {
      bookType: "xlsx",
      compression: true,
    });

    const stats = await fs.stat(outputPath);
    if (!stats.isFile() || stats.size === 0) {
      throw new Error("Excel workbook generation failed.");
    }

    return {
      outputFiles: [outputPath],
      outputFormat: "xlsx",
      pageCount: pages.length,
    };
  } catch (error) {
    await fs.rm(outputPath, { force: true }).catch(() => undefined);
    throw error;
  }
}

// =====================================
// MAIN PROCESSOR
// =====================================

export async function processExcelPdfConversion(
  input: ExcelPdfProcessorInput
): Promise<ExcelPdfProcessorResult> {
  const inputPath = await validateInput(input.inputPath, input.conversionType);
  const outputDir = await ensureOutputDirectory(input.outputDir);

  switch (input.conversionType) {
    case "excel-to-pdf":
      return convertExcelToPdf(inputPath, outputDir, input.options);

    case "pdf-to-excel":
      return convertPdfToExcel(inputPath, outputDir);

    default: {
      const unsupportedType: never = input.conversionType;
      throw new Error(`Unsupported conversion type: ${unsupportedType}`);
    }
  }
}
