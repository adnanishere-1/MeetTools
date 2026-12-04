
import mongoose, { Types } from "mongoose";

import { DocumentModel } from "../models/Document.model.js";

import {
  getCache,
  setCache,
  deleteCacheByPattern,
} from "./cache.service.js";

import {
  createHistoryCacheKey,
  hashCacheValue,
} from "../config/cacheKey.js";

// =====================================
// Types
// =====================================

export type DocumentOwner = {
  userId?: string | Types.ObjectId;
  guestId?: string;
};

export type DocumentStatus =
  | "pending"
  | "processing"
  | "completed"
  | "failed"
  | "expired";

export type DocumentFile = {
  fileId?: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  format: string;
  storageProvider: "local" | "imagekit";
  storageKey: string;
  url?: string;
  checksum?: string;
  pageCount?: number;
  width?: number;
  height?: number;
};

export type CreateDocumentInput = {
  owner: DocumentOwner;
  conversionType: string;
  inputFormat: string;
  outputFormat: string;
  inputFiles: DocumentFile[];
  options?: Record<string, unknown>;
};

export type UpdateDocumentInput = {
  status: DocumentStatus;
  progress?: number;
  outputFiles?: DocumentFile[];
  error?: {
    message: string;
    code?: string;
  };
};

export type DocumentHistoryOptions = {
  page?: number;
  limit?: number;
  status?: DocumentStatus;
  conversionType?: string;
};

// =====================================
// Cache Configuration
// =====================================

const HISTORY_CACHE_TTL_SECONDS = 120;
const HISTORY_CACHE_PREFIX = "meettools:v1:history:";

// =====================================
// Owner Helpers
// =====================================

const getOwnerCacheId = (owner: DocumentOwner): string => {
  if (owner.userId) {
    return `user:${String(owner.userId)}`;
  }

  if (owner.guestId) {
    return `guest:${owner.guestId}`;
  }

  throw new Error("Valid document owner is required");
};

const getOwnerFilter = (owner: DocumentOwner) => {
  if (owner.userId) {
    if (!mongoose.isValidObjectId(owner.userId)) {
      throw new Error("Invalid user ID");
    }

    return {
      userId: new Types.ObjectId(owner.userId),
    };
  }

  if (
    typeof owner.guestId === "string" &&
    owner.guestId.length >= 20 &&
    owner.guestId.length <= 200
  ) {
    return {
      guestId: owner.guestId,
    };
  }

  throw new Error("Valid document owner is required");
};

// =====================================
// Cache Invalidation
// =====================================

const invalidateOwnerHistoryCache = async (
  owner: DocumentOwner
): Promise<void> => {
  try {
    const ownerCacheId = getOwnerCacheId(owner);
    const ownerHash = hashCacheValue(ownerCacheId);

    await deleteCacheByPattern(
      `${HISTORY_CACHE_PREFIX}${ownerHash}:*`
    );
  } catch {
    // Cache invalidation must never break document operations.
  }
};

// =====================================
// 1. Create Document
// =====================================

export const createDocument = async (
  input: CreateDocumentInput
) => {
  const ownerFilter = getOwnerFilter(input.owner);

  if (!input.inputFiles || input.inputFiles.length === 0) {
    throw new Error("At least one input file is required");
  }

  const document = await DocumentModel.create({
    ...ownerFilter,
    conversionType: input.conversionType,
    inputFormat: input.inputFormat,
    outputFormat: input.outputFormat,
    inputFiles: input.inputFiles,
    options: input.options ?? {},
    status: "pending",
    progress: 0,
  });

  await invalidateOwnerHistoryCache(input.owner);

  return document;
};

// =====================================
// 2. Get Owned Document
// =====================================

export const getOwnedDocument = async (
  documentId: string,
  owner: DocumentOwner
) => {
  if (!mongoose.isValidObjectId(documentId)) {
    return null;
  }

  const ownerFilter = getOwnerFilter(owner);

  return DocumentModel.findOne({
    _id: documentId,
    ...ownerFilter,
  }).lean();
};

// =====================================
// 3. Update Document Status
// =====================================

export const updateDocumentStatus = async (
  documentId: string,
  update: UpdateDocumentInput
) => {
  if (!mongoose.isValidObjectId(documentId)) {
    throw new Error("Invalid document ID");
  }

  if (
    update.progress !== undefined &&
    (!Number.isFinite(update.progress) ||
      update.progress < 0 ||
      update.progress > 100)
  ) {
    throw new Error("Progress must be between 0 and 100");
  }

  const updateData: Record<string, unknown> = {
    status: update.status,
  };

  if (update.progress !== undefined) {
    updateData.progress = update.progress;
  }

  if (update.outputFiles !== undefined) {
    updateData.outputFiles = update.outputFiles;
  }

  if (update.error !== undefined) {
    updateData.error = update.error;
  }

  if (update.status === "completed") {
    updateData.progress = 100;
    updateData.completedAt = new Date();
    updateData.error = undefined;
  }

  if (update.status === "failed") {
    updateData.error = update.error ?? {
      message: "Document conversion failed",
    };
  }

  // Read owner before updating.
  const existingDocument = await DocumentModel.findById(
    documentId
  )
    .select("userId guestId")
    .lean();

  const updatedDocument =
    await DocumentModel.findByIdAndUpdate(
      documentId,
      { $set: updateData },
      {
        returnDocument: "after",
        runValidators: true,
      }
    );

  if (!updatedDocument) {
    return null;
  }

  if (existingDocument) {
    const owner: DocumentOwner | null =
      existingDocument.userId
        ? { userId: existingDocument.userId }
        : existingDocument.guestId
          ? { guestId: existingDocument.guestId }
          : null;

    if (owner) {
      await invalidateOwnerHistoryCache(owner);
    }
  }

  return updatedDocument;
};

// =====================================
// 4. Get Document History
// =====================================

export const getDocumentHistory = async (
  owner: DocumentOwner,
  options: DocumentHistoryOptions = {}
) => {
  const ownerFilter = getOwnerFilter(owner);

  const page = Math.max(
    1,
    Math.floor(options.page ?? 1)
  );

  const limit = Math.min(
    50,
    Math.max(1, Math.floor(options.limit ?? 10))
  );

  const filter: Record<string, unknown> = {
    ...ownerFilter,
  };

  if (options.status) {
    filter.status = options.status;
  }

  if (options.conversionType) {
    filter.conversionType = options.conversionType;
  }

  const cacheOwnerId = getOwnerCacheId(owner);

  const cacheKey = createHistoryCacheKey(
    cacheOwnerId,
    page,
    limit,
    {
      status: options.status,
      conversionType: options.conversionType,
    }
  );

  try {
    const cachedHistory = await getCache<{
      documents: unknown[];
      pagination: {
        page: number;
        limit: number;
        total: number;
        totalPages: number;
        hasNextPage: boolean;
        hasPreviousPage: boolean;
      };
    }>(cacheKey);

    if (cachedHistory) {
      return cachedHistory;
    }
  } catch {
    // Continue with MongoDB when cache is unavailable.
  }

  const skip = (page - 1) * limit;

  const [documents, total] = await Promise.all([
    DocumentModel.find(filter)
      .select("-inputFiles.storageKey -outputFiles.storageKey")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),

    DocumentModel.countDocuments(filter),
  ]);

  const result = {
    documents,
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
      hasNextPage: page * limit < total,
      hasPreviousPage: page > 1,
    },
  };

  try {
    await setCache(
      cacheKey,
      result,
      HISTORY_CACHE_TTL_SECONDS
    );
  } catch {
    // Cache write failure must not break history retrieval.
  }

  return result;
};

// =====================================
// 5. Get Document Status
// =====================================

export const getDocumentStatusById = async (
  documentId: string,
  owner: DocumentOwner
) => {
  if (!mongoose.isValidObjectId(documentId)) {
    return null;
  }

  const ownerFilter = getOwnerFilter(owner);

  return DocumentModel.findOne({
    _id: documentId,
    ...ownerFilter,
  })
    .select(
      "conversionType status progress error outputFiles createdAt updatedAt completedAt"
    )
    .lean();
};

// =====================================
// 6. Delete Document Record
// =====================================

export const deleteDocumentRecord = async (
  documentId: string,
  owner: DocumentOwner
) => {
  if (!mongoose.isValidObjectId(documentId)) {
    return null;
  }

  const ownerFilter = getOwnerFilter(owner);

  const deletedDocument =
    await DocumentModel.findOneAndDelete({
      _id: documentId,
      ...ownerFilter,
    });

  if (deletedDocument) {
    await invalidateOwnerHistoryCache(owner);
  }

  return deletedDocument;
};
