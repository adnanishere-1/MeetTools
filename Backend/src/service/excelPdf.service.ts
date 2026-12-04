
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

import type {
  DocumentQueueJobData,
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

type ExcelConversionType =
  | "excel-to-pdf"
  | "pdf-to-excel";

interface SubmitExcelPdfInput {
  owner: DocumentOwner;
  conversionType: ExcelConversionType;
  inputFile: Express.Multer.File;
  options?: IDocumentConversionOptions;
}

interface ExcelPdfStoredBuffer {
  buffer: Buffer;
  originalName: string;
  mimeType: string;
  size: number;
}

// =====================================
// In-memory Excel Buffer Store
// =====================================

const excelPdfBufferStore = new Map<
  string,
  ExcelPdfStoredBuffer
>();

export const getExcelPdfBuffer = (
  documentId: string
): ExcelPdfStoredBuffer | null => {
  return excelPdfBufferStore.get(documentId) ?? null;
};

export const deleteExcelPdfBuffer = (
  documentId: string
): void => {
  excelPdfBufferStore.delete(documentId);
};

// =====================================
// Conversion Configuration
// =====================================

const CONVERSION_CONFIG: Record<
  ExcelConversionType,
  {
    inputFormats: DocumentFormat[];
    outputFormat: DocumentFormat;
  }
> = {
  "excel-to-pdf": {
    inputFormats: ["xls", "xlsx", "csv"],
    outputFormat: "pdf",
  },
  "pdf-to-excel": {
    inputFormats: ["pdf"],
    outputFormat: "xlsx",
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
// Submit Excel / PDF Conversion
// =====================================

export const submitExcelPdfConversion = async (
  input: SubmitExcelPdfInput
) => {
  const {
    owner,
    conversionType,
    inputFile,
    options = {},
  } = input;

  const config = CONVERSION_CONFIG[conversionType];

  if (!config) {
    throw new Error("Unsupported Excel/PDF conversion type.");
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
    options: { ...options },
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
  // Store Input File
  // =====================================

  let uploadedFile: Awaited<
    ReturnType<typeof uploadToImageKit>
  > | null = null;

  let storedInputFile: IDocumentFile;

  if (conversionType === "excel-to-pdf") {
    // Original Excel stays in process memory.
    // It is NOT uploaded to ImageKit.
    storedInputFile = {
      fileId: `memory-${fileHash}`,
      fileName: inputFile.originalname,
      fileSize: inputFile.size,
      mimeType: inputFile.mimetype,
      format: extension as DocumentFormat,
      storageProvider: "local",
      storageKey: `memory:${fileHash}`,
    };
  } else {
    // Existing PDF-to-Excel input upload flow.
    uploadedFile = await uploadToImageKit(
      inputFile.buffer,
      inputFile.originalname,
      "/meetools/excel-pdf"
    );

    storedInputFile = {
      fileId: uploadedFile.fileId,
      fileName: inputFile.originalname,
      fileSize: inputFile.size,
      mimeType: inputFile.mimetype,
      format: extension as DocumentFormat,
      storageProvider: "imagekit",
      storageKey: uploadedFile.fileId,
      url: uploadedFile.url,
    };
  }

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
      options: { ...options },
    });
  } catch (error) {
    if (uploadedFile) {
      await deleteFromImageKit(uploadedFile.fileId).catch(
        () => undefined
      );
    }

    throw error;
  }

  const documentId = document._id.toString();

  try {
    // Save original Excel Buffer before queueing the job.
    if (conversionType === "excel-to-pdf") {
      excelPdfBufferStore.set(documentId, {
        buffer: inputFile.buffer,
        originalName: inputFile.originalname,
        mimeType: inputFile.mimetype,
        size: inputFile.size,
      });
    }

    const jobData: DocumentQueueJobData = {
      documentId,
      conversionType,
    };

    const job = await addDocumentJob(
      DOCUMENT_JOB_NAMES.EXCEL_PDF,
      jobData
    );

    return {
      documentId,
      jobId: job.id,
      conversionType,
      status: "pending" as const,
      progress: 0,
      message: "Excel/PDF conversion added to queue.",
      cached: false,
    };
  } catch (error) {
    // Remove Buffer if queue submission fails.
    if (conversionType === "excel-to-pdf") {
      deleteExcelPdfBuffer(documentId);
    }

    await updateDocumentStatus(documentId, {
      status: "failed",
      error: {
        code: "QUEUE_SUBMISSION_FAILED",
        message: "Unable to add conversion to processing queue.",
      },
    }).catch(() => undefined);

    if (uploadedFile) {
      await deleteFromImageKit(uploadedFile.fileId).catch(
        () => undefined
      );
    }

    throw error;
  }
};

// =====================================
// Get Excel / PDF Conversion Status
// =====================================

export const getExcelPdfConversionStatus = async (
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

  const supportedTypes: ExcelConversionType[] = [
    "excel-to-pdf",
    "pdf-to-excel",
  ];

  if (
    !supportedTypes.includes(
      document.conversionType as ExcelConversionType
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
