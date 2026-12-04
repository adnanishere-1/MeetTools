
import mongoose from "mongoose";
import crypto from "crypto";

import {
  createDocument,
  updateDocumentStatus,
  getDocumentStatusById,
} from "../service/document.service.js";

import type { DocumentOwner } from "../service/document.service.js";

import type {
  DocumentConversionType,
  DocumentFormat,
  IDocumentFile,
  IDocumentConversionOptions,
} from "../models/Document.model.js";

import {
  addDocumentJob,
  DOCUMENT_JOB_NAMES,
} from "../queues/documentQueue.js";

import {
  uploadToImageKit,
  deleteFromImageKit,
} from "../config/imagekit.js";

import {
  getConversionCache,
  type ConversionCacheInput,
} from "../service/conversionCache.service.js";

// =====================================
// Types
// =====================================

type PdfImageConversionType =
  | "jpg-to-pdf"
  | "pdf-to-jpg"
  | "pdf-to-png";

interface SubmitPdfImageInput {
  owner: DocumentOwner;
  conversionType: PdfImageConversionType;
  inputFile: Express.Multer.File;
  options?: IDocumentConversionOptions;
}

// =====================================
// Conversion Configuration
// =====================================

const CONVERSION_CONFIG: Record<
  PdfImageConversionType,
  {
    inputFormats: DocumentFormat[];
    outputFormat: DocumentFormat;
  }
> = {
  "jpg-to-pdf": {
    inputFormats: ["jpg", "jpeg", "png"],
    outputFormat: "pdf",
  },
  "pdf-to-jpg": {
    inputFormats: ["pdf"],
    outputFormat: "jpg",
  },
  "pdf-to-png": {
    inputFormats: ["pdf"],
    outputFormat: "png",
  },
};

// =====================================
// Cache Owner
// =====================================

const getCacheOwnerId = (owner: DocumentOwner): string => {
  if ("userId" in owner && owner.userId) {
    return `user:${String(owner.userId)}`;
  }

  if ("guestId" in owner && owner.guestId) {
    return `guest:${String(owner.guestId)}`;
  }

  throw new Error("Document owner is missing.");
};

// =====================================
// Filter PDF / Image Conversion Options
// =====================================

const getPdfImageOptions = (
  options: IDocumentConversionOptions = {}
): IDocumentConversionOptions => {
  return {
    pageRange: options.pageRange,
    pageSelection: options.pageSelection,
    selectedSheets: options.selectedSheets,
    fitMode: options.fitMode,
    orientation: options.orientation,
    imageFormat: options.imageFormat,
    imageDpi: options.imageDpi,
    quality: options.quality,
    includeImages: options.includeImages,
    preserveFormatting: options.preserveFormatting,
    ocrEnabled: options.ocrEnabled,
  };
};

// =====================================
// Submit PDF / Image Conversion
// =====================================

export const submitPdfImageConversion = async (
  input: SubmitPdfImageInput
) => {
  const {
    owner,
    conversionType,
    inputFile,
    options = {},
  } = input;

  const config = CONVERSION_CONFIG[conversionType];

  if (!config) {
    throw new Error("Unsupported PDF/Image conversion type.");
  }

  if (!inputFile?.buffer || inputFile.buffer.length === 0) {
    throw new Error("Input file buffer is missing.");
  }

  const extension = inputFile.originalname
    .split(".")
    .pop()
    ?.toLowerCase();

  if (
    !extension ||
    !config.inputFormats.includes(extension as DocumentFormat)
  ) {
    throw new Error("Invalid input file format.");
  }

  // =====================================
  // Prepare Conversion Options
  // =====================================

  // PDF-to-Word and PowerPoint-specific options
  // must not be passed to PDF/Image conversions.
  const conversionOptions = getPdfImageOptions(options);

  // =====================================
  // Check Conversion Cache
  // =====================================

  const fileHash = crypto
    .createHash("sha256")
    .update(inputFile.buffer)
    .digest("hex");

  const cacheInput: ConversionCacheInput = {
    ownerId: getCacheOwnerId(owner),
    fileBuffer: inputFile.buffer,
    conversionType,
    options: { ...conversionOptions },
  };

  const cachedDocumentId = await getConversionCache(cacheInput);

  if (cachedDocumentId) {
    const cachedDocument = await getDocumentStatusById(
      cachedDocumentId,
      owner
    );

    if (cachedDocument && cachedDocument.status === "completed") {
      return {
        documentId: cachedDocument._id.toString(),
        jobId: null,
        conversionType,
        status: "completed" as const,
        progress: cachedDocument.progress ?? 100,
        message: "Existing completed conversion returned from cache.",
        cached: true,
      };
    }
  }

  // =====================================
  // Upload Input File to ImageKit
  // =====================================

  const uploadedFile = await uploadToImageKit(
    inputFile.buffer,
    inputFile.originalname,
    "/meettools/pdf-image"
  );

  const storedInputFile: IDocumentFile = {
    fileId: uploadedFile.fileId,
    fileName: inputFile.originalname,
    fileSize: inputFile.size,
    mimeType: inputFile.mimetype,
    format: extension as DocumentFormat,
    storageProvider: "imagekit",
    storageKey: uploadedFile.fileId,
    url: uploadedFile.url,
  };

  // =====================================
  // Create MongoDB Document
  // =====================================

  let document;

  try {
    document = await createDocument({
      owner,
      conversionType: conversionType as DocumentConversionType,
      inputFormat: storedInputFile.format,
      outputFormat: config.outputFormat,
      inputFiles: [storedInputFile],
      options: { ...conversionOptions },
    });
  } catch (error) {
    await deleteFromImageKit(uploadedFile.fileId).catch(
      () => undefined
    );
    throw error;
  }

  const documentId = document._id.toString();

  try {
    const job = await addDocumentJob(
      DOCUMENT_JOB_NAMES.PDF_IMAGE,
      {
        documentId,
        conversionType,
      }
    );

    return {
      documentId,
      jobId: job.id,
      conversionType,
      status: "pending" as const,
      progress: 0,
      message: "PDF/Image conversion added to queue.",
      cached: false,
    };
  } catch (error) {
    await updateDocumentStatus(documentId, {
      status: "failed",
      error: {
        code: "QUEUE_SUBMISSION_FAILED",
        message: "Unable to add conversion to processing queue.",
      },
    }).catch(() => undefined);

    await deleteFromImageKit(uploadedFile.fileId).catch(
      () => undefined
    );

    throw error;
  }
};

// =====================================
// Get PDF / Image Conversion Status
// =====================================

export const getPdfImageConversionStatus = async (
  documentId: string,
  owner: DocumentOwner
) => {
  if (!mongoose.isValidObjectId(documentId)) {
    return null;
  }

  const document = await getDocumentStatusById(
    documentId,
    owner
  );

  if (!document) {
    return null;
  }

  const supportedTypes: PdfImageConversionType[] = [
    "jpg-to-pdf",
    "pdf-to-jpg",
    "pdf-to-png",
  ];

  if (
    !supportedTypes.includes(
      document.conversionType as PdfImageConversionType
    )
  ) {
    return null;
  }

  return {
    documentId: document._id.toString(),
    conversionType: document.conversionType,
    status: document.status,
    progress: document.progress ?? 0,
    error: document.error,
    outputFiles: document.outputFiles ?? [],
    createdAt: document.createdAt,
    updatedAt: document.updatedAt,
    completedAt: document.completedAt,
  };
};
