
import type {
  Request,
  Response,
  NextFunction,
} from "express";

import mongoose from "mongoose";

import { DocumentModel } from "../models/Document.model.js";
import {
  getCache,
  setCache,
  deleteCacheByPattern,
} from "../service/cache.service.js";
import {
  createHistoryCacheKey,
  hashCacheValue,
} from "../config/cacheKey.js";

// =====================================
// Types
// =====================================

interface AuthenticatedRequest extends Request {
  user?: {
    _id?: mongoose.Types.ObjectId | string;
    id?: string;
  };

  guestId?: string;
}

interface HistoryResponse {
  success: true;
  data: {
    documents: unknown[];
    pagination: {
      page: number;
      limit: number;
      total: number;
      totalPages: number;
      hasNextPage: boolean;
    };
  };
}

// =====================================
// Helpers
// =====================================

function getOwner(req: AuthenticatedRequest) {
  const rawUserId = req.user?._id ?? req.user?.id;

  // Logged-in user ko guest identity par priority dein.
  if (rawUserId !== undefined && rawUserId !== null) {
    const userId = rawUserId.toString();

    if (!mongoose.isValidObjectId(userId)) {
      throw new Error("Invalid user ID.");
    }

    return {
      userId: new mongoose.Types.ObjectId(userId),
    };
  }

  // Guest owner tab use hoga jab logged-in user nahi hai.
  if (req.guestId) {
    return {
      guestId: req.guestId,
    };
  }

  throw new Error(
    "Authentication or valid guest identity is required."
  );
}

function getOwnerQuery(
  owner: ReturnType<typeof getOwner>
) {
  if ("userId" in owner) {
    return { userId: owner.userId };
  }

  return { guestId: owner.guestId };
}

function getOwnerCacheId(
  owner: ReturnType<typeof getOwner>
): string {
  if (owner.userId !== undefined) {
    return `user:${owner.userId.toString()}`;
  }

  return `guest:${owner.guestId}`;
}

function getHistoryInvalidationPattern(
  ownerCacheId: string
): string {
  const ownerHash = hashCacheValue(ownerCacheId);

  return `meettools:v1:history:${ownerHash}:*`;
}

async function invalidateOwnerHistory(
  ownerCacheId: string
): Promise<void> {
  await deleteCacheByPattern(
    getHistoryInvalidationPattern(ownerCacheId)
  );
}

// =====================================
// GET: Document History
// =====================================

export const getDocuments = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const owner = getOwner(req);
    const ownerQuery = getOwnerQuery(owner);
    const ownerCacheId = getOwnerCacheId(owner);

    const page = Math.max(
      1,
      Number.parseInt(req.query.page as string, 10) || 1
    );

    const limit = Math.min(
      50,
      Math.max(
        1,
        Number.parseInt(req.query.limit as string, 10) || 10
      )
    );

    const skip = (page - 1) * limit;

    const filter: Record<string, unknown> = {
      ...ownerQuery,
    };

    const status = req.query.status;
    const conversionType = req.query.conversionType;

    if (
      typeof status === "string" &&
      [
        "pending",
        "processing",
        "completed",
        "failed",
        "expired",
      ].includes(status)
    ) {
      filter.status = status;
    }

    if (typeof conversionType === "string") {
      filter.conversionType = conversionType;
    }

    const cacheFilters = {
      status:
        typeof filter.status === "string"
          ? filter.status
          : null,
      conversionType:
        typeof filter.conversionType === "string"
          ? filter.conversionType
          : null,
    };

    const cacheKey = createHistoryCacheKey(
      ownerCacheId,
      page,
      limit,
      cacheFilters
    );

    const cached = await getCache<HistoryResponse>(
      cacheKey
    );

    if (cached) {
      res.status(200).json(cached);
      return;
    }

    const [documents, total] = await Promise.all([
      DocumentModel.find(filter)
        .select(
          "conversionType inputFormat outputFormat status inputFiles outputFiles error createdAt completedAt expiresAt"
        )
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),

      DocumentModel.countDocuments(filter),
    ]);

    const response: HistoryResponse = {
      success: true,
      data: {
        documents,
        pagination: {
          page,
          limit,
          total,
          totalPages: Math.ceil(total / limit),
          hasNextPage: skip + documents.length < total,
        },
      },
    };

    // History cache TTL: 120 seconds.
    await setCache(cacheKey, response, 120);

    res.status(200).json(response);
  } catch (error) {
    next(error);
  }
};

// =====================================
// GET: Single Document Details
// =====================================

export const getDocumentById = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const owner = getOwner(req);
    const { documentId } = req.params;

    if (!mongoose.isValidObjectId(documentId)) {
      res.status(400).json({
        success: false,
        message: "Invalid document ID.",
      });
      return;
    }

    const document = await DocumentModel.findOne({
      _id: documentId,
      ...getOwnerQuery(owner),
    })
      .select("-__v")
      .lean();

    if (!document) {
      res.status(404).json({
        success: false,
        message: "Document not found.",
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: document,
    });
  } catch (error) {
    next(error);
  }
};

// =====================================
// GET: Document Status
// =====================================

export const getDocumentStatus = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const owner = getOwner(req);
    const { documentId } = req.params;

    if (!mongoose.isValidObjectId(documentId)) {
      res.status(400).json({
        success: false,
        message: "Invalid document ID.",
      });
      return;
    }

    const document = await DocumentModel.findOne({
      _id: documentId,
      ...getOwnerQuery(owner),
    })
      .select(
        "status conversionType error completedAt outputFiles createdAt"
      )
      .lean();

    if (!document) {
      res.status(404).json({
        success: false,
        message: "Document not found.",
      });
      return;
    }

    // Status MongoDB se fresh read hota hai.
    // Is endpoint par Redis cache use nahi hoti.

    res.status(200).json({
      success: true,
      data: {
        documentId,
        status: document.status,
        conversionType: document.conversionType,
        progress:
          document.status === "completed"
            ? 100
            : document.status === "failed"
              ? 0
              : undefined,
        error: document.error,
        completedAt: document.completedAt,
        outputFiles:
          document.status === "completed"
            ? document.outputFiles
            : [],
      },
    });
  } catch (error) {
    next(error);
  }
};

// =====================================
// DELETE: Document
// =====================================

export const deleteDocument = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const owner = getOwner(req);
    const ownerCacheId = getOwnerCacheId(owner);
    const { documentId } = req.params;

    if (!mongoose.isValidObjectId(documentId)) {
      res.status(400).json({
        success: false,
        message: "Invalid document ID.",
      });
      return;
    }

    const document = await DocumentModel.findOne({
      _id: documentId,
      ...getOwnerQuery(owner),
    });

    if (!document) {
      res.status(404).json({
        success: false,
        message: "Document not found.",
      });
      return;
    }

    // Storage files dedicated cleanup service/worker handle karega.
    await document.deleteOne();

    // Delete ke baad owner ki history cache invalidate karein.
    await invalidateOwnerHistory(ownerCacheId);

    res.status(200).json({
      success: true,
      message: "Document record deleted successfully.",
    });
  } catch (error) {
    next(error);
  }
};
