
import { Types } from "mongoose";
import crypto from "crypto";

import { DocumentModel } from "../models/Document.model.js";

import {
  addDocumentJob,
  DOCUMENT_JOB_NAMES,
} from "../queues/documentQueue.js";

import type {
  DocumentQueueJobData,
} from "../queues/documentQueue.js";

import type {
  DocumentConversionType,
} from "../types/document.types.js";

import {
  getConversionCache,
  type ConversionCacheInput,
} from "./conversionCache.service.js";

type PowerPointConversionType =
  | "powerpoint-to-pdf"
  | "pdf-to-powerpoint";

type PowerPointConversionMode =
  | "editable"
  | "visual";

interface SubmitPowerPointPdfInput {
  userId?: string | Types.ObjectId;
  guestId?: string;

  conversionType: PowerPointConversionType;

  inputFile: {
    fileId?: string;
    fileName: string;
    fileSize: number;
    mimeType: string;
    format: "pdf" | "ppt" | "pptx";
    storageProvider: "imagekit";
    storageKey: string;
    url?: string;
    checksum?: string;
  };

  options?: Record<string, unknown>;
}

interface ConversionOwner {
  userId?: string | Types.ObjectId;
  guestId?: string;
}

function validateOwner(
  input: SubmitPowerPointPdfInput
): void {
  const hasUser = Boolean(input.userId);
  const hasGuest = Boolean(input.guestId?.trim());

  if (hasUser === hasGuest) {
    throw new Error(
      "Exactly one owner (userId or guestId) is required."
    );
  }

  if (
    input.userId &&
    !Types.ObjectId.isValid(input.userId)
  ) {
    throw new Error("Invalid user ID.");
  }

  if (
    input.guestId &&
    (
      input.guestId.length < 20 ||
      input.guestId.length > 200
    )
  ) {
    throw new Error("Invalid guest ID.");
  }
}

function normalizeBooleanOption(
  value: unknown,
  defaultValue: boolean
): boolean {
  if (value === undefined || value === "") {
    return defaultValue;
  }

  if (value === true || value === "true") {
    return true;
  }

  if (value === false || value === "false") {
    return false;
  }

  throw new Error("Invalid preserveFormatting option.");
}

function normalizeOptions(
  input: SubmitPowerPointPdfInput
): Record<string, unknown> {
  const options = {
    ...(input.options ?? {}),
  };

  options.preserveFormatting = normalizeBooleanOption(
    options.preserveFormatting,
    true
  );

  const mode = options.conversionMode;

  if (input.conversionType === "pdf-to-powerpoint") {
    if (
      mode !== undefined &&
      mode !== "editable" &&
      mode !== "visual"
    ) {
      throw new Error(
        "Invalid PDF-to-PowerPoint conversion mode."
      );
    }

    options.conversionMode =
      (mode as PowerPointConversionMode | undefined) ??
      "editable";
  } else if (mode !== undefined) {
    throw new Error(
      "Conversion mode is only supported for PDF-to-PowerPoint."
    );
  }

  return options;
}

function getOwnerId(
  input: SubmitPowerPointPdfInput
): string {
  if (input.userId) {
    return `user:${String(input.userId)}`;
  }

  if (input.guestId) {
    return `guest:${input.guestId}`;
  }

  throw new Error("Document owner is missing.");
}

function createCacheInput(
  input: SubmitPowerPointPdfInput,
  options: Record<string, unknown>
): ConversionCacheInput {
  const identity =
    input.inputFile.checksum?.trim() ||
    input.inputFile.storageKey;

  const fileHash = crypto
    .createHash("sha256")
    .update(identity)
    .digest("hex");

  return {
    ownerId: getOwnerId(input),
    fileBuffer: Buffer.from(fileHash),
    conversionType: input.conversionType,
    options,
  };
}

function validateInputFile(
  input: SubmitPowerPointPdfInput
): void {
  const file = input.inputFile;

  if (!file.fileName?.trim()) {
    throw new Error("Input file name is required.");
  }

  if (!file.storageKey?.trim()) {
    throw new Error("Input file storage key is required.");
  }

  if (!file.url?.trim()) {
    throw new Error("Input file URL is required.");
  }

  if (
    !Number.isFinite(file.fileSize) ||
    file.fileSize <= 0
  ) {
    throw new Error("Invalid input file size.");
  }

  if (!file.mimeType?.trim()) {
    throw new Error("Input file MIME type is required.");
  }

  if (file.storageProvider !== "imagekit") {
    throw new Error("Unsupported input storage provider.");
  }

  if (
    input.conversionType === "powerpoint-to-pdf" &&
    !["ppt", "pptx"].includes(file.format)
  ) {
    throw new Error("Input must be PPT or PPTX.");
  }

  if (
    input.conversionType === "pdf-to-powerpoint" &&
    file.format !== "pdf"
  ) {
    throw new Error("Input must be PDF.");
  }
}

function getOutputFormat(
  type: PowerPointConversionType
): "pdf" | "pptx" {
  return type === "powerpoint-to-pdf"
    ? "pdf"
    : "pptx";
}

export async function submitPowerPointPdfConversion(
  input: SubmitPowerPointPdfInput
) {
  validateOwner(input);
  validateInputFile(input);

  const options = normalizeOptions(input);

  const cacheInput = createCacheInput(
    input,
    options
  );

  // Check completed conversion cache.
  const cachedDocumentId =
    await getConversionCache(cacheInput);

  if (cachedDocumentId) {
    const ownerFilter = input.userId
      ? { userId: input.userId }
      : { guestId: input.guestId };

    const cachedDocument = await DocumentModel.findOne({
      _id: cachedDocumentId,
      ...ownerFilter,
      conversionType: input.conversionType,
      status: "completed",
    }).lean();

    if (
      cachedDocument &&
      (
        !cachedDocument.expiresAt ||
        new Date(cachedDocument.expiresAt).getTime() >
          Date.now()
      )
    ) {
      return {
        documentId: cachedDocument._id.toString(),
        jobId: null,
        conversionType: input.conversionType,
        status: cachedDocument.status,
        progress: cachedDocument.progress ?? 100,
        cached: true,
      };
    }
  }

  // Create MongoDB document record.
  const document = await DocumentModel.create({
    ...(input.userId
      ? { userId: input.userId }
      : { guestId: input.guestId }),

    conversionType: input.conversionType,

    inputFormat: input.inputFile.format,

    outputFormat: getOutputFormat(
      input.conversionType
    ),

    status: "pending",
    progress: 0,

    inputFiles: [input.inputFile],
    outputFiles: [],

    options,
  });

  // Submit conversion job to BullMQ.
  try {
    const jobData: DocumentQueueJobData = {
      documentId: document._id.toString(),
      conversionType: input.conversionType,
    };

    const job = await addDocumentJob(
      DOCUMENT_JOB_NAMES.POWERPOINT_PDF,
      jobData
    );

    if (!job.id) {
      throw new Error(
        "BullMQ did not return a job ID."
      );
    }

    return {
      documentId: document._id.toString(),
      jobId: String(job.id),
      conversionType: input.conversionType,
      status: document.status,
      progress: 0,
      cached: false,
    };
  } catch (error) {
    await DocumentModel.findByIdAndDelete(
      document._id
    );

    throw error;
  }
}

export async function getPowerPointPdfConversionStatus(
  documentId: string,
  owner: ConversionOwner
) {
  if (!Types.ObjectId.isValid(documentId)) {
    throw new Error("Invalid document ID.");
  }

  const hasUser = Boolean(owner.userId);
  const hasGuest = Boolean(owner.guestId?.trim());

  if (hasUser === hasGuest) {
    throw new Error(
      "Exactly one owner (userId or guestId) is required."
    );
  }

  if (
    owner.userId &&
    !Types.ObjectId.isValid(owner.userId)
  ) {
    throw new Error("Invalid user ID.");
  }

  if (
    owner.guestId &&
    (
      owner.guestId.length < 20 ||
      owner.guestId.length > 200
    )
  ) {
    throw new Error("Invalid guest ID.");
  }

  const ownerFilter = owner.userId
    ? { userId: owner.userId }
    : { guestId: owner.guestId };

  const document = await DocumentModel.findOne({
    _id: documentId,

    ...ownerFilter,

    conversionType: {
      $in: [
        "powerpoint-to-pdf",
        "pdf-to-powerpoint",
      ] satisfies DocumentConversionType[],
    },
  }).lean();

  if (!document) {
    return null;
  }

  return {
    documentId: document._id.toString(),
    conversionType: document.conversionType,
    status: document.status,
    progress: document.progress ?? 0,
    error: document.error,
    outputFiles: document.outputFiles,
    completedAt: document.completedAt,
  };
}
