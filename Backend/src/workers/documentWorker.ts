
import {
  Worker,
  type Job,
  type WorkerOptions,
} from "bullmq";

import mongoose from "mongoose";
import path from "node:path";
import fs from "node:fs/promises";
import os from "node:os";
import crypto from "node:crypto";

import { redisConnectionOptions } from "../config/redis.js";
import { hashCacheValue } from "../config/cacheKey.js";
import { deleteCacheByPattern } from "../service/cache.service.js";

import {
  DOCUMENT_QUEUE_NAME,
  DOCUMENT_QUEUE_PREFIX,
  DOCUMENT_JOB_NAMES,
  type DocumentQueueJobData,
} from "../queues/documentQueue.js";

import { DocumentModel } from "../models/Document.model.js";
import { updateDocumentStatus } from "../service/document.service.js";

import {
  uploadToImageKit,
  deleteFromImageKit,
} from "../config/imagekit.js";

import {
  setConversionCache,
  type ConversionCacheInput,
} from "../service/conversionCache.service.js";

import {
  getExcelPdfBuffer,
  deleteExcelPdfBuffer,
} from "../service/excelPdf.service.js";

import { processPdfWord } from "../processors/documents/pdfWord.processor.js";
import { processJpgPdfConversion } from "../processors/documents/jpgPdf.processor.js";
import { processPowerPointPdfConversion } from "../processors/documents/powerpointPdf.processor.js";
import { processExcelPdfConversion } from "../processors/documents/excelPdf.processor.js";

import {
  createHtmlPdfConversion as processHtmlPdfConversion,
} from "../processors/documents/htmlPdf.processor.js";

import type {
  HtmlPdfOptions,
} from "../service/htmlPdf.service.js";

import { logger } from "../utils/logger.js";

// ======================================================
// CONFIGURATION
// ======================================================

const CONCURRENCY = 2;
const LOCK_DURATION = 10 * 60 * 1000;
const MAX_INPUT_SIZE = 100 * 1024 * 1024;
const HISTORY_CACHE_PREFIX = "meetools:v1:history:";

type ConversionMode = "visual" | "editable";

type PowerPointConversionType =
  | "powerpoint-to-pdf"
  | "pdf-to-powerpoint";

// ======================================================
// ERROR HELPERS
// ======================================================

function getErrorMessage(error: unknown): string {
  return error instanceof Error
    ? error.message
    : "Document conversion failed.";
}

// ======================================================
// DOCUMENT HELPERS
// ======================================================

async function getDocument(documentId: string) {
  if (!mongoose.Types.ObjectId.isValid(documentId)) {
    throw new Error("Invalid document ID.");
  }

  const document = await DocumentModel.findById(documentId);

  if (!document) {
    throw new Error("Document record not found.");
  }

  return document;
}

function getDocumentOwnerCacheId(document: {
  userId?: mongoose.Types.ObjectId | string | null;
  guestId?: string | null;
}): string | null {
  if (document.userId) {
    return `user:${document.userId.toString()}`;
  }

  if (document.guestId) {
    return `guest:${document.guestId}`;
  }

  return null;
}

// ======================================================
// HISTORY CACHE
// ======================================================

async function invalidateDocumentHistory(
  documentId: string
): Promise<void> {
  try {
    const document = await DocumentModel.findById(documentId)
      .select("userId guestId")
      .lean();

    if (!document) return;

    const ownerId = getDocumentOwnerCacheId(document);

    if (!ownerId) {
      logger.warn(
        { documentId },
        "Cannot invalidate history cache: owner missing"
      );
      return;
    }

    const ownerHash = hashCacheValue(ownerId);

    await deleteCacheByPattern(
      `${HISTORY_CACHE_PREFIX}${ownerHash}:*`
    );
  } catch (error) {
    logger.warn(
      { error, documentId },
      "Failed to invalidate history cache"
    );
  }
}

// ======================================================
// QUEUE VALIDATION
// ======================================================

function validateJobName(
  jobName: string,
  conversionType: DocumentQueueJobData["conversionType"]
): void {
  const expected: Record<
    DocumentQueueJobData["conversionType"],
    string
  > = {
    "pdf-to-word": DOCUMENT_JOB_NAMES.PDF_WORD,
    "word-to-pdf": DOCUMENT_JOB_NAMES.PDF_WORD,

    "jpg-to-pdf": DOCUMENT_JOB_NAMES.PDF_IMAGE,
    "pdf-to-jpg": DOCUMENT_JOB_NAMES.PDF_IMAGE,
    "pdf-to-png": DOCUMENT_JOB_NAMES.PDF_IMAGE,

    "powerpoint-to-pdf": DOCUMENT_JOB_NAMES.POWERPOINT_PDF,
    "pdf-to-powerpoint": DOCUMENT_JOB_NAMES.POWERPOINT_PDF,

    "excel-to-pdf": DOCUMENT_JOB_NAMES.EXCEL_PDF,
    "pdf-to-excel": DOCUMENT_JOB_NAMES.EXCEL_PDF,

    "html-to-pdf": DOCUMENT_JOB_NAMES.HTML_PDF,
  };

  if (expected[conversionType] !== jobName) {
    throw new Error(
      `Invalid queue job "${jobName}" for conversion "${conversionType}".`
    );
  }
}

// ======================================================
// MIME TYPES
// ======================================================

function getMimeType(format: string): string {
  const mimeTypes: Record<string, string> = {
    pdf: "application/pdf",
    doc: "application/msword",

    docx:
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document",

    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    png: "image/png",

    ppt: "application/vnd.ms-powerpoint",

    pptx:
      "application/vnd.openxmlformats-officedocument.presentationml.presentation",

    xlsx:
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  };

  return (
    mimeTypes[format.toLowerCase()] ??
    "application/octet-stream"
  );
}

// ======================================================
// DOWNLOAD INPUT FROM IMAGEKIT
// ======================================================

async function downloadImageKitFile(
  url: string,
  destination: string
): Promise<void> {
  let parsedUrl: URL;

  try {
    parsedUrl = new URL(url);
  } catch {
    throw new Error("Invalid ImageKit input URL.");
  }

  if (
    parsedUrl.protocol !== "https:" &&
    parsedUrl.protocol !== "http:"
  ) {
    throw new Error("Input URL must use HTTP or HTTPS.");
  }

  const response = await fetch(parsedUrl);

  if (!response.ok) {
    throw new Error(
      `Unable to download input from ImageKit. HTTP ${response.status}`
    );
  }

  const contentLength = Number(
    response.headers.get("content-length") || 0
  );

  if (
    Number.isFinite(contentLength) &&
    contentLength > MAX_INPUT_SIZE
  ) {
    throw new Error("Input file exceeds the 100 MB limit.");
  }

  const buffer = Buffer.from(await response.arrayBuffer());

  if (!buffer.length) {
    throw new Error("Downloaded input file is empty.");
  }

  if (buffer.length > MAX_INPUT_SIZE) {
    throw new Error("Input file exceeds the 100 MB limit.");
  }

  await fs.writeFile(destination, buffer, {
    mode: 0o600,
  });
}

// ======================================================
// WRITE IN-MEMORY EXCEL INPUT
// ======================================================

async function writeExcelBufferToTempFile(
  documentId: string,
  destination: string
): Promise<void> {
  // Service getter returns the complete stored object.
  const storedInput = getExcelPdfBuffer(documentId);

  if (!storedInput) {
    throw new Error(
      "Excel input buffer is not available in memory. Please upload the Excel file again."
    );
  }

  // Extract the actual Buffer from the stored object.
  const buffer = storedInput.buffer;

  if (!Buffer.isBuffer(buffer)) {
    throw new Error(
      "Stored Excel input is invalid. Please upload the Excel file again."
    );
  }

  if (!buffer.length) {
    throw new Error("Excel input buffer is empty.");
  }

  if (buffer.length > MAX_INPUT_SIZE) {
    throw new Error("Excel input exceeds the 100 MB limit.");
  }

  await fs.writeFile(destination, buffer, {
    mode: 0o600,
  });
}

// ======================================================
// UPLOAD CONVERSION OUTPUT
// ======================================================

async function uploadOutputFile(
  outputPath: string,
  outputFormat: string
) {
  const buffer = await fs.readFile(outputPath);

  if (!buffer.length) {
    throw new Error("Conversion produced an empty output file.");
  }

  const fileName = path.basename(outputPath);

  const uploaded = await uploadToImageKit(
    buffer,
    fileName,
    "/meetools/documents/converted"
  );

  if (
    !uploaded.fileId ||
    !uploaded.filePath ||
    !uploaded.url
  ) {
    throw new Error("ImageKit output upload was incomplete.");
  }

  return {
    fileId: uploaded.fileId,
    fileName,
    fileSize: buffer.length,
    mimeType: getMimeType(outputFormat),
    format: outputFormat,
    storageProvider: "imagekit" as const,
    storageKey: uploaded.filePath,
    url: uploaded.url,
  };
}

// ======================================================
// CONVERSION CACHE
// ======================================================

async function cacheCompletedConversion(
  document: {
    userId?: mongoose.Types.ObjectId | string | null;
    guestId?: string | null;
    conversionType: string;
    options?: Record<string, unknown> | null;
    inputFiles?: Array<{
      checksum?: string;
      storageKey?: string;
    }>;
  },
  documentId: string
): Promise<void> {
  try {
    const ownerId = getDocumentOwnerCacheId(document);
    const inputFile = document.inputFiles?.[0];

    if (!ownerId || !inputFile) return;

    const identity =
      inputFile.checksum?.trim() ||
      inputFile.storageKey;

    if (!identity) return;

    const fileHash = crypto
      .createHash("sha256")
      .update(identity)
      .digest("hex");

    const cacheInput: ConversionCacheInput = {
      ownerId,
      fileBuffer: Buffer.from(fileHash),
      conversionType: document.conversionType,
      options: document.options
        ? { ...document.options }
        : {},
    };

    await setConversionCache(cacheInput, documentId);

    logger.info(
      { documentId },
      "Completed document conversion cache updated"
    );
  } catch (error) {
    logger.warn(
      { error, documentId },
      "Unable to cache completed document conversion"
    );
  }
}

// ======================================================
// POWERPOINT CONVERSION
// ======================================================

async function processPowerPointConversion(
  inputPath: string,
  outputDir: string,
  conversionType: PowerPointConversionType,
  options?: {
    conversionMode?: ConversionMode;
  }
): Promise<string[]> {
  if (conversionType === "powerpoint-to-pdf") {
    const result = await processPowerPointPdfConversion({
      inputPath,
      outputDir,
      conversionType,
    });

    if (!result.outputFiles?.length) {
      throw new Error(
        "PowerPoint-to-PDF conversion produced no output."
      );
    }

    return result.outputFiles;
  }

  const conversionMode =
    options?.conversionMode ?? "editable";

  logger.info(
    { conversionType, conversionMode },
    "Starting PDF-to-PowerPoint conversion"
  );

  if (conversionMode === "editable") {
    throw new Error(
      "PDF-to-PowerPoint editable mode is not integrated yet. EditablePdfParser is missing."
    );
  }

  if (conversionMode === "visual") {
    throw new Error(
      "PDF-to-PowerPoint visual mode is not integrated yet. Visual parser and renderer adapters are missing."
    );
  }

  throw new Error(
    `Unsupported PDF-to-PowerPoint mode: ${conversionMode}`
  );
}

// ======================================================
// HTML PDF OPTIONS
// ======================================================

function getHtmlPdfOptions(
  options: unknown
): HtmlPdfOptions {
  const safeOptions =
    options !== null && typeof options === "object"
      ? options as Record<string, unknown>
      : {};

  const pageSize: HtmlPdfOptions["pageSize"] =
    safeOptions.pageSize === "A3" ||
    safeOptions.pageSize === "A5" ||
    safeOptions.pageSize === "Letter" ||
    safeOptions.pageSize === "Legal"
      ? safeOptions.pageSize
      : "A4";

  const orientation: HtmlPdfOptions["orientation"] =
    safeOptions.orientation === "landscape"
      ? "landscape"
      : "portrait";

  const printBackground =
    safeOptions.printBackground !== false &&
    safeOptions.printBackground !== "false";

  const margin: HtmlPdfOptions["margin"] =
    safeOptions.margin === "none" ||
    safeOptions.margin === "small" ||
    safeOptions.margin === "large"
      ? safeOptions.margin
      : "default";

  return {
    pageSize,
    orientation,
    printBackground,
    margin,
  };
}

// ======================================================
// PROCESS CONVERSION JOB
// ======================================================

async function processJob(
  job: Job<DocumentQueueJobData>
) {
  const { documentId, conversionType } = job.data;

  validateJobName(job.name, conversionType);

  const document = await getDocument(documentId);

  if (document.status === "completed") {
    if (conversionType === "excel-to-pdf") {
      deleteExcelPdfBuffer(documentId);
    }

    logger.info(
      { documentId, jobId: job.id },
      "Skipping already completed document"
    );

    return {
      documentId,
      skipped: true,
    };
  }

  if (document.status === "failed") {
    logger.warn(
      { documentId, jobId: job.id },
      "Retrying previously failed document"
    );
  }

  if (!document.inputFiles?.length) {
    throw new Error("Input file not found in document record.");
  }

  const inputFile = document.inputFiles[0];

  const isExcelToPdf = conversionType === "excel-to-pdf";

  // Excel-to-PDF uses the original in-memory Buffer.
  // All other conversions continue using ImageKit.
  if (!isExcelToPdf) {
    if (inputFile.storageProvider !== "imagekit") {
      throw new Error("Input file must be stored on ImageKit.");
    }

    if (!inputFile.url) {
      throw new Error("ImageKit input URL is missing.");
    }
  }

  const extension = path
    .extname(inputFile.fileName)
    .toLowerCase();

  if (!extension) {
    throw new Error("Input file extension is missing.");
  }

  const tempDirectory = await fs.mkdtemp(
    path.join(os.tmpdir(), "meetools-document-")
  );

  const uploadedOutputIds: string[] = [];

  try {
    logger.info(
      {
        documentId,
        jobId: job.id,
        conversionType,
        fileName: inputFile.fileName,
        inputSource: isExcelToPdf
          ? "memory-buffer"
          : "imagekit",
      },
      "Starting document conversion"
    );

    await updateDocumentStatus(documentId, {
      status: "processing",
      progress: 5,
    });

    await invalidateDocumentHistory(documentId);
    await job.updateProgress(5);

    const inputPath = path.join(
      tempDirectory,
      `input${extension}`
    );

    // ================================================
    // INPUT HANDLING
    // ================================================

    if (isExcelToPdf) {
      // Write the in-memory Excel Buffer to a temporary
      // working file because LibreOffice requires a path.
      await writeExcelBufferToTempFile(
        documentId,
        inputPath
      );
    } else {
      // Existing ImageKit download flow remains unchanged.
      await downloadImageKitFile(
        inputFile.url!,
        inputPath
      );
    }

    let outputPaths: string[] = [];

    switch (conversionType) {
      // ================================================
      // PDF / WORD
      // ================================================

      case "pdf-to-word":
      case "word-to-pdf": {
        const outputFormat =
          conversionType === "pdf-to-word" ? "docx" : "pdf";

        const outputPath = path.join(
          tempDirectory,
          `converted-${crypto.randomUUID()}.${outputFormat}`
        );

        const result = await processPdfWord({
          inputPath,
          outputPath,
          conversionType,
          preserveFormatting:
            document.options?.preserveFormatting !== false,
        });

        outputPaths = [result.outputPath];
        break;
      }

      // ================================================
      // IMAGE / PDF
      // ================================================

      case "jpg-to-pdf":
      case "pdf-to-jpg":
      case "pdf-to-png": {
        const result = await processJpgPdfConversion({
          inputPath,
          outputDir: tempDirectory,
          conversionType,
        });

        outputPaths = result.outputFiles;
        break;
      }

      // ================================================
      // POWERPOINT / PDF
      // ================================================

      case "powerpoint-to-pdf":
      case "pdf-to-powerpoint": {
        const conversionMode: ConversionMode =
          document.options?.conversionMode === "visual"
            ? "visual"
            : "editable";

        outputPaths = await processPowerPointConversion(
          inputPath,
          tempDirectory,
          conversionType,
          { conversionMode }
        );

        break;
      }

      // ================================================
      // EXCEL / PDF
      // ================================================

      case "excel-to-pdf":
      case "pdf-to-excel": {
        const result = await processExcelPdfConversion({
          inputPath,
          outputDir: tempDirectory,
          conversionType,
          options: document.options
            ? {
                pageSelection: document.options.pageSelection,
                orientation: document.options.orientation,
                fitMode: document.options.fitMode,
                selectedSheets: document.options.selectedSheets,
                preserveFormatting:
                  document.options.preserveFormatting,
              }
            : undefined,
        });

        outputPaths = result.outputFiles;
        break;
      }

      // ================================================
      // HTML / PDF
      // ================================================

      case "html-to-pdf": {
        const result = await processHtmlPdfConversion({
          inputPath,
          outputDir: tempDirectory,
          options: getHtmlPdfOptions(document.options),
        });

        outputPaths = result.outputFiles;
        break;
      }

      default:
        throw new Error(
          `Unsupported conversion type: ${conversionType}`
        );
    }

    if (!outputPaths.length) {
      throw new Error("Conversion did not produce output files.");
    }

    // ================================================
    // UPLOAD OUTPUTS
    // ================================================

    await job.updateProgress(75);

    const outputFiles = [];

    for (const outputPath of outputPaths) {
      const outputFormat = path
        .extname(outputPath)
        .slice(1)
        .toLowerCase();

      if (!outputFormat) {
        throw new Error("Unable to determine output format.");
      }

      const uploaded = await uploadOutputFile(
        outputPath,
        outputFormat
      );

      uploadedOutputIds.push(uploaded.fileId);
      outputFiles.push(uploaded);
    }

    // ================================================
    // COMPLETE JOB
    // ================================================

    await job.updateProgress(90);

    await updateDocumentStatus(documentId, {
      status: "completed",
      progress: 100,
      outputFiles,
    });

    await cacheCompletedConversion(document, documentId);
    await invalidateDocumentHistory(documentId);
    await job.updateProgress(100);

    // Delete original Excel Buffer only after successful
    // conversion and output upload.
    if (isExcelToPdf) {
      deleteExcelPdfBuffer(documentId);
    }

    logger.info(
      {
        documentId,
        jobId: job.id,
        conversionType,
        outputCount: outputFiles.length,
      },
      "Document conversion successfully completed"
    );

    return {
      documentId,
      conversionType,
      outputFiles,
    };
  } catch (error) {
    await Promise.all(
      uploadedOutputIds.map((fileId) =>
        deleteFromImageKit(fileId).catch((deleteError) => {
          logger.warn(
            { fileId, error: deleteError },
            "Failed to clean up uploaded output"
          );
        })
      )
    );

    throw error;
  } finally {
    await fs.rm(tempDirectory, {
      recursive: true,
      force: true,
    });
  }
}

// ======================================================
// DOCUMENT WORKER
// ======================================================

export const documentWorker =
  new Worker<DocumentQueueJobData>(
    DOCUMENT_QUEUE_NAME,

    async (job) => {
      try {
        return await processJob(job);
      } catch (error) {
        const message = getErrorMessage(error);
        const attemptsMade = job.attemptsMade + 1;
        const maxAttempts = job.opts.attempts ?? 1;

        logger.error(
          {
            error,
            documentId: job.data.documentId,
            jobId: job.id,
            conversionType: job.data.conversionType,
            attemptsMade,
            maxAttempts,
          },
          "Document conversion attempt failed"
        );

        if (attemptsMade >= maxAttempts) {
          try {
            await updateDocumentStatus(job.data.documentId, {
              status: "failed",
              error: {
                message,
              },
            });

            await invalidateDocumentHistory(
              job.data.documentId
            );
          } catch (updateError) {
            logger.error(
              {
                error: updateError,
                documentId: job.data.documentId,
              },
              "Failed to update final document failure status"
            );
          } finally {
            // Release Excel Buffer after all attempts are exhausted.
            if (
              job.data.conversionType === "excel-to-pdf"
            ) {
              deleteExcelPdfBuffer(job.data.documentId);
            }
          }
        }

        throw error;
      }
    },

    {
      connection:
        redisConnectionOptions as WorkerOptions["connection"],
      prefix: DOCUMENT_QUEUE_PREFIX,
      concurrency: CONCURRENCY,
      lockDuration: LOCK_DURATION,
    }
  );

// ======================================================
// WORKER EVENTS
// ======================================================

documentWorker.on("ready", () => {
  logger.info("MeetTools Document Worker connected and ready.");
});

documentWorker.on("active", (job) => {
  logger.info(
    {
      jobId: job.id,
      documentId: job.data.documentId,
      conversionType: job.data.conversionType,
    },
    "Document job picked up by worker"
  );
});

documentWorker.on("completed", (job) => {
  logger.info(
    {
      jobId: job.id,
      documentId: job.data.documentId,
    },
    "Document conversion completed"
  );
});

documentWorker.on("failed", (job, error) => {
  logger.error(
    {
      jobId: job?.id,
      documentId: job?.data.documentId,
      error: error.message,
    },
    "Document conversion failed"
  );
});

documentWorker.on("error", (error) => {
  logger.error(
    { error },
    "Document worker error"
  );
});

// ======================================================
// GRACEFUL SHUTDOWN
// ======================================================

export async function closeDocumentWorker(): Promise<void> {
  logger.info("Closing MeetTools Document Worker...");

  await documentWorker.close();

  logger.info("MeetTools Document Worker closed.");
}