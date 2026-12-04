
import mongoose from "mongoose";
import crypto from "crypto";

import {
  createDocument,
  updateDocumentStatus,
  getDocumentStatusById,
} from "./document.service.js";

import type { DocumentOwner } from "./document.service.js";

import type {
  DocumentConversionType,
  IDocumentFile,
  IDocumentConversionOptions,
} from "../models/Document.model.js";

import { documentQueue } from "../queues/documentQueue.js";

import {
  getConversionCache,
  type ConversionCacheInput,
} from "./conversionCache.service.js";

// =====================================
// Types
// =====================================

export interface HtmlPdfOptions extends IDocumentConversionOptions {
  pageSize?: "A4" | "A3" | "A5" | "Letter" | "Legal";
  orientation?: "portrait" | "landscape";
  printBackground?: boolean;
  margin?: "default" | "none" | "small" | "large";
}

interface SubmitHtmlPdfInput {
  owner: DocumentOwner;
  inputFile: IDocumentFile;
  options?: HtmlPdfOptions;
}

const HTML_PDF_JOB_NAME = "html-pdf-conversion" as const;

const HTML_PDF_CONVERSION_TYPE: DocumentConversionType =
  "html-to-pdf";

// =====================================
// Owner Validation
// =====================================

const validateOwner = (owner: DocumentOwner): void => {
  if (!owner) {
    throw new Error("Document owner is required.");
  }

  const hasUserId = Boolean(owner.userId);
  const hasGuestId = Boolean(owner.guestId);

  if (hasUserId === hasGuestId) {
    throw new Error(
      "Exactly one document owner (user or guest) is required."
    );
  }

  if (
    hasUserId &&
    !mongoose.isValidObjectId(owner.userId)
  ) {
    throw new Error("Invalid user ID.");
  }

  if (
    hasGuestId &&
    (
      typeof owner.guestId !== "string" ||
      owner.guestId.length < 20 ||
      owner.guestId.length > 200
    )
  ) {
    throw new Error("Invalid guest ID.");
  }
};

// =====================================
// Cache Owner
// =====================================

const getCacheOwnerId = (owner: DocumentOwner): string => {
  if (owner.userId) {
    return `user:${String(owner.userId)}`;
  }

  if (owner.guestId) {
    return `guest:${String(owner.guestId)}`;
  }

  throw new Error("Document owner is missing.");
};

// =====================================
// HTML File Validation
// =====================================

const validateHtmlFile = (file: IDocumentFile): void => {
  if (!file) {
    throw new Error("HTML file is required.");
  }

  if (
    typeof file.format !== "string" ||
    file.format.toLowerCase() !== "html"
  ) {
    throw new Error("Only HTML files are supported.");
  }

  if (
    !file.fileName?.trim() ||
    !/\.(html|htm)$/i.test(file.fileName.trim())
  ) {
    throw new Error("Invalid HTML file name.");
  }

  if (
    !Number.isSafeInteger(file.fileSize) ||
    file.fileSize <= 0
  ) {
    throw new Error("Invalid HTML file size.");
  }

  if (
    !file.storageKey ||
    typeof file.storageKey !== "string" ||
    !file.storageKey.trim()
  ) {
    throw new Error("HTML file storage key is missing.");
  }

  const allowedMimeTypes = [
    "text/html",
    "application/xhtml+xml",
  ];

  if (
    !file.mimeType ||
    !allowedMimeTypes.includes(file.mimeType.toLowerCase())
  ) {
    throw new Error("Invalid HTML file MIME type.");
  }

  if (
    file.storageProvider !== "imagekit" &&
    file.storageProvider !== "local"
  ) {
    throw new Error("Unsupported HTML file storage provider.");
  }
};

// =====================================
// Options Validation
// =====================================

const normalizeHtmlPdfOptions = (
  options: HtmlPdfOptions = {}
): HtmlPdfOptions => {
  const {
    pageSize = "A4",
    orientation = "portrait",
    printBackground = true,
    margin = "default",
    ...otherOptions
  } = options;

  const validPageSizes = [
    "A4",
    "A3",
    "A5",
    "Letter",
    "Legal",
  ] as const;

  const validOrientations = [
    "portrait",
    "landscape",
  ] as const;

  const validMargins = [
    "default",
    "none",
    "small",
    "large",
  ] as const;

  if (!validPageSizes.includes(pageSize)) {
    throw new Error("Invalid PDF page size.");
  }

  if (!validOrientations.includes(orientation)) {
    throw new Error("Invalid PDF orientation.");
  }

  if (!validMargins.includes(margin)) {
    throw new Error("Invalid PDF margin.");
  }

  if (typeof printBackground !== "boolean") {
    throw new Error("printBackground must be a boolean.");
  }

  return {
    ...otherOptions,
    pageSize,
    orientation,
    printBackground,
    margin,
  };
};

// =====================================
// Submit HTML to PDF Conversion
// =====================================

export const submitHtmlPdfConversion = async ({
  owner,
  inputFile,
  options = {},
}: SubmitHtmlPdfInput) => {
  validateOwner(owner);
  validateHtmlFile(inputFile);

  const normalizedOptions = normalizeHtmlPdfOptions(options);

  // =====================================
  // Check Conversion Cache
  // =====================================

  const fileHash = crypto
    .createHash("sha256")
    .update(inputFile.storageKey)
    .digest("hex");

  const cacheInput: ConversionCacheInput = {
    ownerId: getCacheOwnerId(owner),
    fileBuffer: Buffer.from(fileHash),
    conversionType: HTML_PDF_CONVERSION_TYPE,
    options: { ...normalizedOptions },
  };

  const cachedDocumentId = await getConversionCache(cacheInput);

  if (cachedDocumentId) {
    const cachedDocument = await getDocumentStatusById(
      cachedDocumentId,
      owner
    );

    if (
      cachedDocument &&
      cachedDocument.status === "completed"
    ) {
      return {
        documentId: cachedDocument._id.toString(),
        conversionType: HTML_PDF_CONVERSION_TYPE,
        status: "completed" as const,
        progress: cachedDocument.progress ?? 100,
        message: "Existing completed conversion returned from cache.",
        cached: true,
      };
    }
  }

  // =====================================
  // Create MongoDB Document
  // =====================================

  const document = await createDocument({
    owner,
    conversionType: HTML_PDF_CONVERSION_TYPE,
    inputFormat: "html",
    outputFormat: "pdf",
    inputFiles: [inputFile],
    options: { ...normalizedOptions },
  });

  const documentId = document._id.toString();

  // =====================================
  // Add Conversion Job to Queue
  // =====================================

  try {
    await documentQueue.add(
      HTML_PDF_JOB_NAME,
      {
        documentId,
        conversionType: HTML_PDF_CONVERSION_TYPE,
      },
      {
        jobId: documentId,
      }
    );

    return {
      documentId,
      conversionType: HTML_PDF_CONVERSION_TYPE,
      status: "pending" as const,
      progress: 0,
      message: "HTML to PDF conversion added to queue.",
      cached: false,
    };
  } catch (error) {
    await updateDocumentStatus(documentId, {
      status: "failed",
      error: {
        code: "QUEUE_SUBMISSION_FAILED",
        message:
          "Unable to add HTML conversion to processing queue.",
      },
    }).catch((updateError) => {
      console.error(
        "Failed to update document after queue submission failure:",
        updateError
      );
    });

    throw error;
  }
};

// =====================================
// Get HTML to PDF Conversion Status
// =====================================

export const getHtmlPdfConversionStatus = async (
  documentId: string,
  owner: DocumentOwner
) => {
  if (!mongoose.isValidObjectId(documentId)) {
    return null;
  }

  validateOwner(owner);

  const document = await getDocumentStatusById(
    documentId,
    owner
  );

  if (!document) {
    return null;
  }

  if (
    document.conversionType !== HTML_PDF_CONVERSION_TYPE
  ) {
    return null;
  }

  return {
    documentId: document._id.toString(),
    conversionType: document.conversionType,
    status: document.status,
    progress: document.progress ?? 0,
    error: document.error ?? null,
    outputFiles: document.outputFiles ?? [],
    createdAt: document.createdAt,
    updatedAt: document.updatedAt,
    completedAt: document.completedAt ?? null,
  };
};
