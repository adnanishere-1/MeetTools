
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";

import { PDFDocument } from "pdf-lib";
import sharp from "sharp";
import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { createCanvas } from "@napi-rs/canvas";

// ======================================================
// TYPES
// ======================================================

export type JpgPdfConversionType =
  | "jpg-to-pdf"
  | "pdf-to-jpg"
  | "pdf-to-png";

export interface JpgPdfProcessorOptions {
  dpi?: number;
  quality?: number;
  pageRange?: {
    from: number;
    to: number;
  };
}

export interface JpgPdfProcessorInput {
  inputPath: string;
  outputDir: string;
  conversionType: JpgPdfConversionType;
  options?: JpgPdfProcessorOptions;
}

export interface JpgPdfProcessorResult {
  outputFiles: string[];
  outputFormat: "pdf" | "jpg" | "png";
  pageCount: number;
}

// ======================================================
// CONFIGURATION
// ======================================================

const DEFAULT_DPI = 150;
const MIN_DPI = 72;
const MAX_DPI = 300;

const DEFAULT_QUALITY = 85;

const MAX_INPUT_SIZE = 100 * 1024 * 1024;
const MAX_PDF_PAGES = 100;
const MAX_RENDER_PIXELS = 40_000_000;

const PDF_SIGNATURE = Buffer.from("%PDF-");
const JPEG_SIGNATURE = Buffer.from([0xff, 0xd8, 0xff]);

// ======================================================
// VALIDATION
// ======================================================

function validateDpi(dpi: number): number {
  if (
    !Number.isInteger(dpi) ||
    dpi < MIN_DPI ||
    dpi > MAX_DPI
  ) {
    throw new Error(
      `DPI must be an integer between ${MIN_DPI} and ${MAX_DPI}.`
    );
  }

  return dpi;
}

function validateQuality(quality: number): number {
  if (
    !Number.isInteger(quality) ||
    quality < 1 ||
    quality > 100
  ) {
    throw new Error(
      "Image quality must be between 1 and 100."
    );
  }

  return quality;
}

function validatePageRange(
  pageRange: JpgPdfProcessorOptions["pageRange"],
  totalPages: number
): { from: number; to: number } {
  const from = pageRange?.from ?? 1;
  const to = pageRange?.to ?? totalPages;

  if (
    !Number.isInteger(from) ||
    !Number.isInteger(to) ||
    from < 1 ||
    to < from ||
    to > totalPages
  ) {
    throw new Error("Invalid PDF page range.");
  }

  return { from, to };
}

// ======================================================
// INPUT VALIDATION
// ======================================================

async function validateInputFile(
  inputPath: string,
  expectedType: "pdf" | "jpeg"
): Promise<Buffer> {
  const resolvedPath = path.resolve(inputPath);

  const stats = await fs.stat(resolvedPath);

  if (!stats.isFile()) {
    throw new Error("Input path is not a file.");
  }

  if (stats.size === 0) {
    throw new Error("Input file is empty.");
  }

  if (stats.size > MAX_INPUT_SIZE) {
    throw new Error(
      "Input file exceeds the 100 MB size limit."
    );
  }

  const buffer = await fs.readFile(resolvedPath);

  if (expectedType === "pdf") {
    if (!buffer.subarray(0, 5).equals(PDF_SIGNATURE)) {
      throw new Error("Invalid PDF file.");
    }
  }

  if (expectedType === "jpeg") {
    if (!buffer.subarray(0, 3).equals(JPEG_SIGNATURE)) {
      throw new Error("Invalid JPEG file.");
    }

    const metadata = await sharp(buffer).metadata();

    if (
      metadata.format !== "jpeg" ||
      !metadata.width ||
      !metadata.height
    ) {
      throw new Error(
        "Input file is not a valid JPEG image."
      );
    }
  }

  return buffer;
}

// ======================================================
// OUTPUT DIRECTORY
// ======================================================

async function ensureOutputDirectory(
  outputDir: string
): Promise<string> {
  const resolvedDir = path.resolve(outputDir);

  await fs.mkdir(resolvedDir, {
    recursive: true,
    mode: 0o700,
  });

  const stats = await fs.stat(resolvedDir);

  if (!stats.isDirectory()) {
    throw new Error("Output path is not a directory.");
  }

  return resolvedDir;
}

// ======================================================
// ATOMIC OUTPUT WRITING
// ======================================================

async function writeOutputAtomically(
  outputPath: string,
  data: Buffer
): Promise<void> {
  const tempPath =
    `${outputPath}.${crypto.randomUUID()}.tmp`;

  try {
    await fs.writeFile(tempPath, data, {
      flag: "wx",
      mode: 0o600,
    });

    await fs.rename(tempPath, outputPath);
  } catch (error) {
    await fs.rm(tempPath, {
      force: true,
    }).catch(() => undefined);

    throw error;
  }
}

// ======================================================
// JPG TO PDF
// ======================================================

async function convertJpgToPdf(
  inputBuffer: Buffer,
  outputDir: string
): Promise<JpgPdfProcessorResult> {
  const metadata = await sharp(inputBuffer).metadata();

  if (!metadata.width || !metadata.height) {
    throw new Error(
      "Unable to read JPEG dimensions."
    );
  }

  let jpegBuffer = inputBuffer;

  // Avoid recompressing an already correctly oriented JPEG.
  // Only normalize when EXIF orientation requires rotation.
  if (
    metadata.orientation !== undefined &&
    metadata.orientation !== 1
  ) {
    jpegBuffer = await sharp(inputBuffer)
      .rotate()
      .jpeg({
        quality: 100,
        chromaSubsampling: "4:4:4",
      })
      .toBuffer();
  }

  const pdf = await PDFDocument.create();

  const embeddedImage = await pdf.embedJpg(jpegBuffer);

  const page = pdf.addPage([
    embeddedImage.width,
    embeddedImage.height,
  ]);

  page.drawImage(embeddedImage, {
    x: 0,
    y: 0,
    width: embeddedImage.width,
    height: embeddedImage.height,
  });

  const pdfBytes = await pdf.save({
    useObjectStreams: true,
  });

  const outputPath = path.join(
    outputDir,
    `${crypto.randomUUID()}.pdf`
  );

  await writeOutputAtomically(
    outputPath,
    Buffer.from(pdfBytes)
  );

  return {
    outputFiles: [outputPath],
    outputFormat: "pdf",
    pageCount: 1,
  };
}

// ======================================================
// PDF TO JPG / PNG
// ======================================================

async function convertPdfToImages(
  inputBuffer: Buffer,
  outputDir: string,
  format: "jpg" | "png",
  options: JpgPdfProcessorOptions
): Promise<JpgPdfProcessorResult> {
  const dpi = validateDpi(
    options.dpi ?? DEFAULT_DPI
  );

  const quality = validateQuality(
    options.quality ?? DEFAULT_QUALITY
  );

  const loadingTask = getDocument({
    // Copy the input because PDF.js may transfer its typed array.
    data: new Uint8Array(inputBuffer),
    useSystemFonts: false,
  });

  const outputFiles: string[] = [];

  try {
    const pdf = await loadingTask.promise;

    const totalPages = pdf.numPages;

    if (
      totalPages < 1 ||
      totalPages > MAX_PDF_PAGES
    ) {
      throw new Error(
        `PDF must contain between 1 and ${MAX_PDF_PAGES} pages.`
      );
    }

    const { from, to } = validatePageRange(
      options.pageRange,
      totalPages
    );

    const scale = dpi / 72;

    for (
      let pageNumber = from;
      pageNumber <= to;
      pageNumber++
    ) {
      const page = await pdf.getPage(pageNumber);

      try {
        const viewport = page.getViewport({
          scale,
        });

        const width = Math.ceil(viewport.width);
        const height = Math.ceil(viewport.height);

        if (
          width <= 0 ||
          height <= 0 ||
          width * height > MAX_RENDER_PIXELS
        ) {
          throw new Error(
            `Page ${pageNumber} exceeds the rendering pixel limit.`
          );
        }

        const canvas = createCanvas(width, height);
        const context = canvas.getContext("2d");

        try {
          // JPEG does not support transparency.
          // Paint white before rendering to preserve the
          // previous white-background behavior.
          if (format === "jpg") {
            context.fillStyle = "#ffffff";
            context.fillRect(
              0,
              0,
              width,
              height
            );
          }

          await page.render({
            canvasContext: context as any,
            viewport,
          }).promise;

          let outputBuffer: Buffer;

          if (format === "jpg") {
            // Direct JPEG encoding avoids the previous
            // PNG -> Sharp -> JPEG intermediate conversion.
            outputBuffer = Buffer.from(
              await canvas.encode("jpeg", quality)
            );
          } else {
            // PNG remains lossless.
            outputBuffer = Buffer.from(
              await canvas.encode("png")
            );
          }

          const outputPath = path.join(
            outputDir,
            `${crypto.randomUUID()}-page-${pageNumber}.${format}`
          );

          await writeOutputAtomically(
            outputPath,
            outputBuffer
          );

          outputFiles.push(outputPath);
        } finally {
          // Release native canvas memory.
          canvas.width = 0;
          canvas.height = 0;
        }
      } finally {
        page.cleanup();
      }
    }

    return {
      outputFiles,
      outputFormat: format,
      pageCount: outputFiles.length,
    };
  } catch (error) {
    await Promise.all(
      outputFiles.map((file) =>
        fs.rm(file, {
          force: true,
        }).catch(() => undefined)
      )
    );

    throw error;
  } finally {
    await loadingTask.destroy();
  }
}

// ======================================================
// MAIN PROCESSOR
// ======================================================

export async function processJpgPdfConversion(
  input: JpgPdfProcessorInput
): Promise<JpgPdfProcessorResult> {
  const inputPath = path.resolve(input.inputPath);

  const outputDir = await ensureOutputDirectory(
    input.outputDir
  );

  const options = input.options ?? {};

  switch (input.conversionType) {
    // --------------------------------------------
    // JPG TO PDF
    // --------------------------------------------

    case "jpg-to-pdf": {
      const inputBuffer = await validateInputFile(
        inputPath,
        "jpeg"
      );

      return convertJpgToPdf(
        inputBuffer,
        outputDir
      );
    }

    // --------------------------------------------
    // PDF TO JPG
    // --------------------------------------------

    case "pdf-to-jpg": {
      const inputBuffer = await validateInputFile(
        inputPath,
        "pdf"
      );

      return convertPdfToImages(
        inputBuffer,
        outputDir,
        "jpg",
        options
      );
    }

    // --------------------------------------------
    // PDF TO PNG
    // --------------------------------------------

    case "pdf-to-png": {
      const inputBuffer = await validateInputFile(
        inputPath,
        "pdf"
      );

      return convertPdfToImages(
        inputBuffer,
        outputDir,
        "png",
        options
      );
    }

    default: {
      const unsupportedType: never =
        input.conversionType;

      throw new Error(
        `Unsupported conversion type: ${unsupportedType}`
      );
    }
  }
}
