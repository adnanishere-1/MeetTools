
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import { spawn } from "node:child_process";

import {
  pdfToVisualPptx,
  type PdfToVisualPptxAdapters,
  type PdfVisualPage,
} from "../../powerpoint engine/conversion/pdfToVisualPptx.js";

import {
  pdfToEditablePptx,
  type EditablePdfParser,
} from "../../powerpoint engine/conversion/pdfToEditablePptx.js";

// ======================================================
// TYPES
// ======================================================

export type PowerPointConversionType =
  | "powerpoint-to-pdf"
  | "pdf-to-powerpoint";

export type PowerPointConversionMode =
  | "editable"
  | "visual";

export interface PowerPointProcessorInput {
  inputPath: string;
  outputDir: string;
  conversionType: PowerPointConversionType;
  conversionMode?: PowerPointConversionMode;

  editableParser?: EditablePdfParser;

  visualAdapters?: PdfToVisualPptxAdapters<PdfVisualPage>;
}

export interface PowerPointProcessorResult {
  outputFiles: string[];
  outputFormat: "pdf" | "pptx";
  pageCount: number;
}

// ======================================================
// CONFIGURATION
// ======================================================

const MAX_INPUT_SIZE = 100 * 1024 * 1024;
const MAX_OUTPUT_SIZE = 1024 * 1024 * 1024;

const PROCESS_TIMEOUT = 120_000;
const MAX_PDF_PAGES = 200;

const OFFICE_EXTENSIONS = [".ppt", ".pptx"];

// ======================================================
// ERROR HELPER
// ======================================================

function getErrorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : String(error);
}

// ======================================================
// LIBREOFFICE PATH
// PowerPoint -> PDF only.
// ======================================================

function getLibreOfficePath(): string {
  const configuredPath = process.env.LIBREOFFICE_PATH;

  if (!configuredPath?.trim()) {
    throw new Error(
      "LIBREOFFICE_PATH is not configured in environment variables.",
    );
  }

  return path.resolve(configuredPath);
}

// ======================================================
// INPUT VALIDATION
// ======================================================

async function validateInput(
  inputPath: string,
  conversionType: PowerPointConversionType,
): Promise<string> {
  if (!inputPath?.trim()) {
    throw new Error("Input file path is required.");
  }

  const resolvedPath = path.resolve(inputPath);
  const stats = await fs.stat(resolvedPath);

  if (!stats.isFile()) {
    throw new Error("Input path is not a file.");
  }

  if (stats.size <= 0) {
    throw new Error("Input file is empty.");
  }

  if (stats.size > MAX_INPUT_SIZE) {
    throw new Error("Input file exceeds the 100 MB limit.");
  }

  const extension = path.extname(resolvedPath).toLowerCase();

  if (conversionType === "powerpoint-to-pdf") {
    if (!OFFICE_EXTENSIONS.includes(extension)) {
      throw new Error("Only PPT and PPTX files are supported.");
    }
  } else if (conversionType === "pdf-to-powerpoint") {
    if (extension !== ".pdf") {
      throw new Error("Only PDF files are supported.");
    }
  } else {
    throw new Error("Unsupported conversion type.");
  }

  return resolvedPath;
}

// ======================================================
// OUTPUT DIRECTORY
// ======================================================

async function ensureDirectory(
  directory: string,
): Promise<string> {
  if (!directory?.trim()) {
    throw new Error("Output directory is required.");
  }

  const resolved = path.resolve(directory);

  await fs.mkdir(resolved, {
    recursive: true,
    mode: 0o700,
  });

  const stats = await fs.stat(resolved);

  if (!stats.isDirectory()) {
    throw new Error("Output path is not a directory.");
  }

  return resolved;
}

// ======================================================
// OUTPUT VALIDATION
// ======================================================

async function validateGeneratedFile(
  outputPath: string,
): Promise<void> {
  const stats = await fs.stat(outputPath);

  if (!stats.isFile() || stats.size <= 0) {
    throw new Error(
      "Converter did not generate a valid output file.",
    );
  }

  if (stats.size > MAX_OUTPUT_SIZE) {
    throw new Error(
      "Generated file exceeds the maximum output size.",
    );
  }
}

// ======================================================
// PROCESS RUNNER
// ======================================================

function runCommand(
  executable: string,
  args: string[],
  timeoutMs: number,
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
      child.kill("SIGKILL");

      reject(
        new Error("Document conversion process timed out."),
      );
    }, timeoutMs);

    child.stderr?.on("data", (chunk: Buffer) => {
      if (stderr.length < 10_000) {
        stderr += chunk.toString();
      }
    });

    child.once("error", (error) => {
      if (settled) return;

      settled = true;
      clearTimeout(timeout);
      reject(error);
    });

    child.once("close", (code, signal) => {
      if (settled) return;

      settled = true;
      clearTimeout(timeout);

      if (code !== 0) {
        reject(
          new Error(
            [
              "Conversion process failed.",
              `Exit code: ${code}`,
              `Signal: ${signal ?? "none"}`,
              stderr.slice(0, 2000),
            ].join(" "),
          ),
        );

        return;
      }

      resolve();
    });
  });
}

// ======================================================
// FILE URL HELPER
// ======================================================

function pathToFileUrl(directory: string): string {
  const normalized = path
    .resolve(directory)
    .replace(/\\/g, "/");

  const fileUrl = normalized.startsWith("/")
    ? `file://${normalized}`
    : `file:///${normalized}`;

  return encodeURI(fileUrl);
}

// ======================================================
// PDF PAGE COUNT
// Lightweight fallback for LibreOffice-generated PDFs.
// ======================================================

async function getPdfPageCount(
  inputPath: string,
): Promise<number> {
  const buffer = await fs.readFile(inputPath);

  const header = buffer
    .subarray(0, Math.min(buffer.length, 1024))
    .toString("latin1");

  if (!header.includes("%PDF-")) {
    throw new Error("Generated file is not a valid PDF.");
  }

  const pageCount =
    buffer
      .toString("latin1")
      .match(/\/Type\s*\/Page\b/g)?.length ?? 0;

  if (pageCount <= 0) {
    throw new Error("Could not determine PDF page count.");
  }

  if (pageCount > MAX_PDF_PAGES) {
    throw new Error(
      `PDF exceeds the maximum limit of ${MAX_PDF_PAGES} pages.`,
    );
  }

  return pageCount;
}

// ======================================================
// PDF -> POWERPOINT
// CUSTOM MEETTOOLS ENGINE
// ======================================================

async function convertPdfToPowerPoint(
  inputPath: string,
  outputDir: string,
  conversionMode: PowerPointConversionMode,
  editableParser?: EditablePdfParser,
  visualAdapters?: PdfToVisualPptxAdapters<PdfVisualPage>,
): Promise<PowerPointProcessorResult> {
  const outputPath = path.join(
    outputDir,
    `${crypto.randomUUID()}.pptx`,
  );

  try {
    const pdfData = await fs.readFile(inputPath);

    if (pdfData.length === 0) {
      throw new Error("PDF file is empty.");
    }

    let pptxData: Uint8Array;
    let pageCount: number;

    // --------------------------------------------------
    // VISUAL MODE
    // --------------------------------------------------

    if (conversionMode === "visual") {
      if (!visualAdapters) {
        throw new Error(
          "Visual PDF conversion requires custom PDF parser and renderer adapters.",
        );
      }

      const visualResult = await pdfToVisualPptx(
        pdfData,
        visualAdapters,
      );

      pptxData = visualResult.data;
      pageCount = visualResult.pageCount;
    }

    // --------------------------------------------------
    // EDITABLE MODE
    // --------------------------------------------------

    else {
      if (!editableParser) {
        throw new Error(
          "Editable PDF conversion requires a custom PDF parser.",
        );
      }

      const editableResult = await pdfToEditablePptx(
        pdfData,
        editableParser,
      );

      pptxData = editableResult.data;
      pageCount = editableResult.pageCount;
    }

    // --------------------------------------------------
    // VALIDATE RESULT
    // --------------------------------------------------

    if (
      !(pptxData instanceof Uint8Array) ||
      pptxData.length === 0
    ) {
      throw new Error(
        "PDF to PowerPoint converter returned invalid data.",
      );
    }

    if (
      !Number.isInteger(pageCount) ||
      pageCount <= 0 ||
      pageCount > MAX_PDF_PAGES
    ) {
      throw new Error(
        "PDF to PowerPoint converter returned an invalid page count.",
      );
    }

    if (pptxData.length > MAX_OUTPUT_SIZE) {
      throw new Error(
        "Generated PPTX exceeds the maximum output size.",
      );
    }

    // --------------------------------------------------
    // WRITE PPTX OUTPUT
    // --------------------------------------------------

    await fs.writeFile(outputPath, pptxData, {
      flag: "wx",
      mode: 0o600,
    });

    await validateGeneratedFile(outputPath);

    return {
      outputFiles: [outputPath],
      outputFormat: "pptx",
      pageCount,
    };
  } catch (error) {
    await fs.rm(outputPath, {
      force: true,
    }).catch(() => undefined);

    throw new Error(
      `PDF to PowerPoint conversion failed: ${getErrorMessage(error)}`,
    );
  }
}

// ======================================================
// POWERPOINT -> PDF
// LIBREOFFICE ONLY
// ======================================================

async function convertPowerPointToPdf(
  inputPath: string,
  outputDir: string,
): Promise<PowerPointProcessorResult> {
  const libreOffice = getLibreOfficePath();

  const tempDir = await fs.mkdtemp(
    path.join(os.tmpdir(), "meettools-ppt-"),
  );

  const profileDir = path.join(tempDir, "lo-profile");

  const generatedName = `${path.basename(
    inputPath,
    path.extname(inputPath),
  )}.pdf`;

  const generatedPath = path.join(tempDir, generatedName);

  const outputPath = path.join(
    outputDir,
    `${crypto.randomUUID()}.pdf`,
  );

  try {
    await fs.mkdir(profileDir, {
      recursive: true,
      mode: 0o700,
    });

    await runCommand(
      libreOffice,
      [
        `-env:UserInstallation=${pathToFileUrl(profileDir)}`,
        "--headless",
        "--convert-to",
        "pdf",
        "--outdir",
        tempDir,
        inputPath,
      ],
      PROCESS_TIMEOUT,
    );

    await validateGeneratedFile(generatedPath);

    await fs.copyFile(generatedPath, outputPath);
    await validateGeneratedFile(outputPath);

    const pageCount = await getPdfPageCount(outputPath);

    return {
      outputFiles: [outputPath],
      outputFormat: "pdf",
      pageCount,
    };
  } catch (error) {
    await fs.rm(outputPath, {
      force: true,
    }).catch(() => undefined);

    throw new Error(
      `PowerPoint to PDF conversion failed: ${getErrorMessage(error)}`,
    );
  } finally {
    await fs.rm(tempDir, {
      recursive: true,
      force: true,
    }).catch(() => undefined);
  }
}

// ======================================================
// MAIN PROCESSOR
// ======================================================

export async function processPowerPointPdfConversion(
  input: PowerPointProcessorInput,
): Promise<PowerPointProcessorResult> {
  if (!input || typeof input !== "object") {
    throw new Error("Processor input is required.");
  }

  const inputPath = await validateInput(
    input.inputPath,
    input.conversionType,
  );

  const outputDir = await ensureDirectory(input.outputDir);

  switch (input.conversionType) {
    case "powerpoint-to-pdf": {
      return convertPowerPointToPdf(
        inputPath,
        outputDir,
      );
    }

    case "pdf-to-powerpoint": {
      const conversionMode =
        input.conversionMode ?? "editable";

      if (
        conversionMode !== "editable" &&
        conversionMode !== "visual"
      ) {
        throw new Error("Invalid PDF to PowerPoint conversion mode.");
      }

      return convertPdfToPowerPoint(
        inputPath,
        outputDir,
        conversionMode,
        input.editableParser,
        input.visualAdapters,
      );
    }

    default: {
      const unsupportedType: never = input.conversionType;

      throw new Error(
        `Unsupported conversion type: ${unsupportedType}`,
      );
    }
  }
}
