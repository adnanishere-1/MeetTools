
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import { spawn } from "node:child_process";
import { pathToFileURL } from "node:url";

import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";

import {
  AlignmentType,
  Document,
  Packer,
  Paragraph,
  SectionType,
  TextRun,
} from "docx";

// ------------------------------------------------------------
// Types
// ------------------------------------------------------------

export type PdfWordConversionType =
  | "pdf-to-word"
  | "word-to-pdf";

export interface ProcessPdfWordInput {
  conversionType: PdfWordConversionType;
  inputPath: string;
  outputPath: string;
  timeoutMs?: number;
  preserveFormatting?: boolean;
}

export interface ProcessPdfWordResult {
  outputPath: string;
  outputFormat: "docx" | "pdf";
  outputSize: number;
  pageCount?: number;
}

// ------------------------------------------------------------
// Configuration
// ------------------------------------------------------------

const MAX_INPUT_SIZE = 50 * 1024 * 1024;
const MAX_OUTPUT_SIZE = 100 * 1024 * 1024;

const DEFAULT_TIMEOUT = 120_000;
const MAX_PDF_PAGES = 500;

const LIBREOFFICE_COMMAND =
  process.env.LIBREOFFICE_PATH ||
  (process.platform === "win32"
    ? "soffice.exe"
    : "libreoffice");

// ------------------------------------------------------------
// Error handling
// ------------------------------------------------------------

class PdfWordProcessorError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PdfWordProcessorError";
  }
}

// ------------------------------------------------------------
// File validation
// ------------------------------------------------------------

async function validateInput(
  inputPath: string,
  conversionType: PdfWordConversionType
): Promise<Buffer> {
  const absolutePath = path.resolve(inputPath);
  const stats = await fs.stat(absolutePath);

  if (!stats.isFile()) {
    throw new PdfWordProcessorError(
      "Input path is not a valid file."
    );
  }

  if (stats.size === 0) {
    throw new PdfWordProcessorError(
      "Input file is empty."
    );
  }

  if (stats.size > MAX_INPUT_SIZE) {
    throw new PdfWordProcessorError(
      "Input file exceeds the maximum allowed size of 50 MB."
    );
  }

  const extension = path.extname(absolutePath).toLowerCase();

  const allowedExtensions =
    conversionType === "pdf-to-word"
      ? [".pdf"]
      : [".doc", ".docx"];

  if (!allowedExtensions.includes(extension)) {
    throw new PdfWordProcessorError(
      `Unsupported input extension: ${extension}`
    );
  }

  const buffer = await fs.readFile(absolutePath);

  if (extension === ".pdf") {
    if (
      !buffer
        .subarray(0, 5)
        .equals(Buffer.from("%PDF-"))
    ) {
      throw new PdfWordProcessorError(
        "Invalid PDF file signature."
      );
    }
  }

  if (extension === ".docx") {
    if (
      buffer[0] !== 0x50 ||
      buffer[1] !== 0x4b
    ) {
      throw new PdfWordProcessorError(
        "Invalid DOCX file signature."
      );
    }
  }

  if (extension === ".doc") {
    const oleSignature = Buffer.from([
      0xd0, 0xcf, 0x11, 0xe0,
      0xa1, 0xb1, 0x1a, 0xe1,
    ]);

    if (!buffer.subarray(0, 8).equals(oleSignature)) {
      throw new PdfWordProcessorError(
        "Invalid DOC file signature."
      );
    }
  }

  return buffer;
}

// ------------------------------------------------------------
// Output validation
// ------------------------------------------------------------

async function validateOutput(
  outputPath: string,
  expectedFormat: "docx" | "pdf"
): Promise<number> {
  const stats = await fs.stat(outputPath);

  if (!stats.isFile() || stats.size === 0) {
    throw new PdfWordProcessorError(
      "Conversion generated an empty or invalid output file."
    );
  }

  if (stats.size > MAX_OUTPUT_SIZE) {
    throw new PdfWordProcessorError(
      "Generated output exceeds the maximum allowed size."
    );
  }

  const handle = await fs.open(outputPath, "r");

  try {
    const signature = Buffer.alloc(5);

    const { bytesRead } = await handle.read(
      signature,
      0,
      5,
      0
    );

    if (expectedFormat === "docx") {
      if (
        bytesRead < 2 ||
        signature[0] !== 0x50 ||
        signature[1] !== 0x4b
      ) {
        throw new PdfWordProcessorError(
          "Generated file is not a valid DOCX ZIP-based document."
        );
      }
    }

    if (expectedFormat === "pdf") {
      if (
        bytesRead < 5 ||
        signature.subarray(0, 5).toString() !== "%PDF-"
      ) {
        throw new PdfWordProcessorError(
          "Generated file is not a valid PDF."
        );
      }
    }
  } finally {
    await handle.close();
  }

  return stats.size;
}

// ------------------------------------------------------------
// Command execution
// ------------------------------------------------------------

function runCommand(
  command: string,
  args: string[],
  timeoutMs: number
): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      shell: false,
      windowsHide: true,
      stdio: ["ignore", "ignore", "pipe"],
    });

    let stderr = "";
    let settled = false;
    let timedOut = false;

    let timeout: ReturnType<typeof setTimeout>;

    const finish = (error?: Error) => {
      if (settled) return;

      settled = true;
      clearTimeout(timeout);

      if (error) {
        reject(error);
      } else {
        resolve();
      }
    };

    child.stderr?.on("data", (chunk: Buffer) => {
      if (stderr.length < 20_000) {
        stderr += chunk.toString();
      }
    });

    timeout = setTimeout(() => {
      timedOut = true;

      if (child.pid && process.platform === "win32") {
        const killer = spawn(
          "taskkill",
          ["/pid", String(child.pid), "/t", "/f"],
          {
            windowsHide: true,
            stdio: "ignore",
          }
        );

        killer.on("error", () => {
          child.kill("SIGKILL");
        });
      } else {
        child.kill("SIGKILL");
      }
    }, timeoutMs);

    child.once("error", (error) => {
      finish(
        new PdfWordProcessorError(
          `Unable to start conversion engine: ${error.message}`
        )
      );
    });

    child.once("close", (code) => {
      if (timedOut) {
        finish(
          new PdfWordProcessorError(
            `Conversion timed out after ${timeoutMs} ms.`
          )
        );
        return;
      }

      if (code !== 0) {
        finish(
          new PdfWordProcessorError(
            `Conversion failed (exit code ${code}). ${stderr.slice(-5000)}`
          )
        );
        return;
      }

      finish();
    });
  });
}

// ------------------------------------------------------------
// Word to PDF
// ------------------------------------------------------------

async function convertWordToPdf(
  inputPath: string,
  outputPath: string,
  timeoutMs: number
): Promise<void> {
  const tempDirectory = await fs.mkdtemp(
    path.join(os.tmpdir(), "meettools-word-pdf-")
  );

  try {
    const outputDirectory = path.join(
      tempDirectory,
      "output"
    );

    const profileDirectory = path.join(
      tempDirectory,
      "lo-profile"
    );

    await fs.mkdir(outputDirectory, {
      recursive: true,
    });

    await fs.mkdir(profileDirectory, {
      recursive: true,
    });

    const expectedOutput = path.join(
      outputDirectory,
      `${path.parse(inputPath).name}.pdf`
    );

    const profileUrl = pathToFileURL(
      profileDirectory
    ).href;

    await runCommand(
      LIBREOFFICE_COMMAND,
      [
        `-env:UserInstallation=${profileUrl}`,
        "--headless",
        "--nologo",
        "--nodefault",
        "--nofirststartwizard",
        "--convert-to",
        "pdf",
        "--outdir",
        outputDirectory,
        inputPath,
      ],
      timeoutMs
    );

    await fs.access(expectedOutput);

    await fs.copyFile(
      expectedOutput,
      outputPath
    );
  } finally {
    await fs.rm(tempDirectory, {
      recursive: true,
      force: true,
    });
  }
}

// ------------------------------------------------------------
// PDF text extraction types
// ------------------------------------------------------------

interface PdfTextItem {
  str: string;
  width: number;
  height: number;
  transform: number[];
  fontName?: string;
}

interface PositionedText {
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  fontSize: number;
  bold: boolean;
  italic: boolean;
}

interface PdfTextLine {
  x: number;
  y: number;
  height: number;
  items: PositionedText[];
}

// ------------------------------------------------------------
// Extract text positions
// ------------------------------------------------------------

function getTextPosition(
  item: PdfTextItem
): PositionedText | null {
  const transform = item.transform;

  if (!transform || transform.length < 6) {
    return null;
  }

  const x = Number(transform[4]);
  const y = Number(transform[5]);

  const fontSize = Math.max(
    5,
    Math.min(
      96,
      Math.abs(Number(transform[3])) ||
        item.height ||
        12
    )
  );

  if (
    !Number.isFinite(x) ||
    !Number.isFinite(y) ||
    !Number.isFinite(fontSize)
  ) {
    return null;
  }

  const fontName = item.fontName || "";

  return {
    text: item.str,
    x,
    y,
    width: Math.max(0, item.width || 0),
    height: Math.max(1, item.height || fontSize),
    fontSize,
    bold: /bold|black|heavy|demi/i.test(fontName),
    italic: /italic|oblique/i.test(fontName),
  };
}

// ------------------------------------------------------------
// Group PDF text into lines
// ------------------------------------------------------------

function groupTextIntoLines(
  items: PositionedText[]
): PdfTextLine[] {
  const sortedItems = [...items].sort((a, b) => {
    if (Math.abs(b.y - a.y) > 2) {
      return b.y - a.y;
    }

    return a.x - b.x;
  });

  const lines: PdfTextLine[] = [];

  for (const item of sortedItems) {
    let matchingLine: PdfTextLine | undefined;

    for (const line of lines) {
      const tolerance = Math.max(
        2,
        Math.min(item.height, line.height) * 0.35
      );

      if (Math.abs(line.y - item.y) <= tolerance) {
        matchingLine = line;
        break;
      }
    }

    if (!matchingLine) {
      lines.push({
        x: item.x,
        y: item.y,
        height: item.height,
        items: [item],
      });

      continue;
    }

    matchingLine.items.push(item);

    matchingLine.x = Math.min(
      matchingLine.x,
      item.x
    );

    matchingLine.height = Math.max(
      matchingLine.height,
      item.height
    );

    matchingLine.y =
      matchingLine.items.reduce(
        (sum, current) => sum + current.y,
        0
      ) / matchingLine.items.length;
  }

  for (const line of lines) {
    line.items.sort((a, b) => a.x - b.x);
  }

  return lines.sort((a, b) => b.y - a.y);
}

// ------------------------------------------------------------
// Create editable Word paragraph
// ------------------------------------------------------------

function createWordParagraph(
  line: PdfTextLine,
  previousY: number | null,
  pageWidth: number
): Paragraph {
  const children: TextRun[] = [];

  let previousRight = line.x;

  for (const item of line.items) {
    const gap = item.x - previousRight;

    if (gap > Math.max(2, item.fontSize * 0.2)) {
      const spaces = Math.min(
        30,
        Math.max(
          1,
          Math.round(
            gap / Math.max(2, item.fontSize * 0.25)
          )
        )
      );

      children.push(
        new TextRun({
          text: " ".repeat(spaces),
        })
      );
    }

    if (item.text) {
      children.push(
        new TextRun({
          text: item.text,
          bold: item.bold,
          italics: item.italic,
          size: Math.max(
            10,
            Math.round(item.fontSize * 2)
          ),
        })
      );
    }

    previousRight = Math.max(
      previousRight,
      item.x + item.width
    );
  }

  const leftIndent = Math.min(
    Math.max(0, Math.round(line.x * 20)),
    Math.round(pageWidth * 20)
  );

  const verticalGap =
    previousY === null
      ? 0
      : Math.max(
          0,
          Math.min(
            120,
            Math.round(
              (previousY - line.y - line.height) * 20
            )
          )
        );

  return new Paragraph({
    alignment: AlignmentType.LEFT,

    spacing: {
      before: verticalGap,
      after: 0,
      line: 240,
    },

    indent: {
      left: leftIndent,
      right: 0,
      firstLine: 0,
    },

    children,
  });
}

// ------------------------------------------------------------
// PDF to editable Word
// ------------------------------------------------------------

async function convertPdfToWord(
  inputBuffer: Buffer,
  outputPath: string
): Promise<number> {
  const loadingTask = getDocument({
    data: new Uint8Array(inputBuffer),
    isEvalSupported: false,
    useSystemFonts: true,
  });

  const pdf = await loadingTask.promise;

  try {
    const pageCount = pdf.numPages;

    if (pageCount === 0) {
      throw new PdfWordProcessorError(
        "The PDF contains no pages."
      );
    }

    if (pageCount > MAX_PDF_PAGES) {
      throw new PdfWordProcessorError(
        `PDF exceeds the maximum allowed page count of ${MAX_PDF_PAGES}.`
      );
    }

    const sections = [];

    for (
      let pageNumber = 1;
      pageNumber <= pageCount;
      pageNumber++
    ) {
      const page = await pdf.getPage(pageNumber);

      try {
        const viewport = page.getViewport({
          scale: 1,
        });

        const pageWidth = viewport.width;
        const pageHeight = viewport.height;

        if (
          !Number.isFinite(pageWidth) ||
          !Number.isFinite(pageHeight) ||
          pageWidth <= 0 ||
          pageHeight <= 0
        ) {
          throw new PdfWordProcessorError(
            `Invalid page dimensions on PDF page ${pageNumber}.`
          );
        }

        const textContent = await page.getTextContent();

        const positionedItems: PositionedText[] = [];

        for (const rawItem of textContent.items) {
          if (!("str" in rawItem)) {
            continue;
          }

          const item = getTextPosition(
            rawItem as PdfTextItem
          );

          if (item && item.text.trim()) {
            positionedItems.push(item);
          }
        }

        const lines = groupTextIntoLines(
          positionedItems
        );

        const paragraphs: Paragraph[] = [];

        let previousY: number | null = null;

        for (const line of lines) {
          paragraphs.push(
            createWordParagraph(
              line,
              previousY,
              pageWidth
            )
          );

          previousY = line.y;
        }

        if (paragraphs.length === 0) {
          paragraphs.push(
            new Paragraph({
              children: [new TextRun("")],
            })
          );
        }

        sections.push({
          properties: {
            type:
              pageNumber === 1
                ? SectionType.CONTINUOUS
                : SectionType.NEXT_PAGE,

            page: {
              size: {
                width: Math.round(pageWidth * 20),
                height: Math.round(pageHeight * 20),
              },

              margin: {
                top: 0,
                right: 0,
                bottom: 0,
                left: 0,
              },
            },
          },

          children: paragraphs,
        });

        console.info(
          `[PDF Word Processor] Converted page ${pageNumber}/${pageCount}.`
        );
      } finally {
        page.cleanup();
      }
    }

    const document = new Document({
      creator: "MeetTools Document Converter",
      title: "PDF to Editable Word",
      description:
        "PDF text extracted into editable Word paragraphs.",

      sections,
    });

    const outputBuffer = await Packer.toBuffer(document);

    await fs.writeFile(outputPath, outputBuffer);

    return pageCount;
  } finally {
    await pdf.destroy();
  }
}

// ------------------------------------------------------------
// Main processor
// ------------------------------------------------------------

export async function processPdfWord(
  input: ProcessPdfWordInput
): Promise<ProcessPdfWordResult> {
  const {
    conversionType,
    inputPath,
    outputPath,
    timeoutMs = DEFAULT_TIMEOUT,
  } = input;

  if (
    conversionType !== "pdf-to-word" &&
    conversionType !== "word-to-pdf"
  ) {
    throw new PdfWordProcessorError(
      "Unsupported PDF/Word conversion type."
    );
  }

  if (
    !path.isAbsolute(inputPath) ||
    !path.isAbsolute(outputPath)
  ) {
    throw new PdfWordProcessorError(
      "Input and output paths must be absolute paths."
    );
  }

  if (
    !Number.isInteger(timeoutMs) ||
    timeoutMs < 1_000 ||
    timeoutMs > 600_000
  ) {
    throw new PdfWordProcessorError(
      "Timeout must be between 1000 and 600000 milliseconds."
    );
  }

  const resolvedInput = path.resolve(inputPath);
  const resolvedOutput = path.resolve(outputPath);

  if (
    process.platform === "win32"
      ? resolvedInput.toLowerCase() ===
        resolvedOutput.toLowerCase()
      : resolvedInput === resolvedOutput
  ) {
    throw new PdfWordProcessorError(
      "Input and output paths cannot be the same."
    );
  }

  const expectedOutputExtension =
    conversionType === "pdf-to-word"
      ? ".docx"
      : ".pdf";

  if (
    path.extname(resolvedOutput).toLowerCase() !==
    expectedOutputExtension
  ) {
    throw new PdfWordProcessorError(
      `Output file must have the ${expectedOutputExtension} extension.`
    );
  }

  const inputBuffer = await validateInput(
    resolvedInput,
    conversionType
  );

  await fs.mkdir(
    path.dirname(resolvedOutput),
    { recursive: true }
  );

  const tempOutput =
    `${resolvedOutput}.${crypto.randomUUID()}.tmp`;

  const generatedOutput =
    `${tempOutput}${expectedOutputExtension}`;

  try {
    let pageCount: number | undefined;

    if (conversionType === "pdf-to-word") {
      pageCount = await convertPdfToWord(
        inputBuffer,
        generatedOutput
      );
    } else {
      await convertWordToPdf(
        resolvedInput,
        generatedOutput,
        timeoutMs
      );
    }

    await fs.rename(
      generatedOutput,
      tempOutput
    );

    const outputSize = await validateOutput(
      tempOutput,
      expectedOutputExtension === ".docx"
        ? "docx"
        : "pdf"
    );

    await fs.rename(
      tempOutput,
      resolvedOutput
    );

    return {
      outputPath: resolvedOutput,
      outputFormat:
        conversionType === "pdf-to-word"
          ? "docx"
          : "pdf",
      outputSize,
      pageCount,
    };
  } catch (error) {
    throw error instanceof PdfWordProcessorError
      ? error
      : new PdfWordProcessorError(
          error instanceof Error
            ? error.message
            : "Document conversion failed."
        );
  } finally {
    await fs.rm(tempOutput, {
      force: true,
    }).catch(() => undefined);

    await fs.rm(generatedOutput, {
      force: true,
    }).catch(() => undefined);
  }
}
