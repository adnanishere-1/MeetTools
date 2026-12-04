
import type {
  Request,
  Response,
  NextFunction,
} from "express";

import mongoose from "mongoose";

import {
  submitPdfImageConversion,
  getPdfImageConversionStatus,
} from "../service/jpgPdf.service";

import {
  deleteCacheByPattern,
} from "../service/cache.service";

import {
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

  // Must be set by trusted guest middleware.
  guestId?: string;

  file?: Express.Multer.File;
}

type ConversionType =
  | "jpg-to-pdf"
  | "pdf-to-jpg"
  | "pdf-to-png";

type ImageFormat = "jpg" | "png";

// =====================================
// Helpers
// =====================================

function getOwner(req: AuthenticatedRequest) {
  const userId = req.user?._id || req.user?.id;
  const guestId = req.guestId;

  if (userId && guestId) {
    throw new Error("Request cannot have both user and guest identity.");
  }

  if (userId) {
    return {
      userId: new mongoose.Types.ObjectId(userId),
    };
  }

  if (guestId) {
    return { guestId };
  }

  throw new Error("Authentication or valid guest identity is required.");
}

async function invalidateOwnerHistoryCache(
  owner: {
    userId?: mongoose.Types.ObjectId;
    guestId?: string;
  }
): Promise<void> {
  try {
    const ownerCacheId = owner.userId
      ? `user:${owner.userId.toString()}`
      : owner.guestId
        ? `guest:${owner.guestId}`
        : null;

    if (!ownerCacheId) {
      return;
    }

    const ownerHash = hashCacheValue(ownerCacheId);

    await deleteCacheByPattern(
      `meettools:v1:history:${ownerHash}:*`
    );
  } catch (error) {
    console.error(
      "[JpgPdfController] History cache invalidation failed:",
      error
    );
  }
}

function getConversionType(value: unknown): ConversionType {
  const allowedTypes: ConversionType[] = [
    "jpg-to-pdf",
    "pdf-to-jpg",
    "pdf-to-png",
  ];

  if (
    typeof value !== "string" ||
    !allowedTypes.includes(value as ConversionType)
  ) {
    throw new Error(
      "Invalid conversion type. Use jpg-to-pdf, pdf-to-jpg or pdf-to-png."
    );
  }

  return value as ConversionType;
}

function getExtension(fileName: string): string {
  const lastDot = fileName.lastIndexOf(".");

  return lastDot >= 0
    ? fileName.slice(lastDot).toLowerCase()
    : "";
}

// =====================================
// POST: Submit Image / PDF Conversion
// =====================================

export const createJpgPdfConversion = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const owner = getOwner(req);

    if (!req.file) {
      res.status(400).json({
        success: false,
        message: "Please upload a JPG, PNG or PDF file.",
      });
      return;
    }

    const conversionType = getConversionType(
      req.body.conversionType
    );

    const extension = getExtension(req.file.originalname);

    const allowedExtensions: Record<ConversionType, string[]> = {
      "jpg-to-pdf": [".jpg", ".jpeg", ".png"],
      "pdf-to-jpg": [".pdf"],
      "pdf-to-png": [".pdf"],
    };

    if (!allowedExtensions[conversionType].includes(extension)) {
      res.status(400).json({
        success: false,
        message: `Invalid file format for ${conversionType}.`,
      });
      return;
    }

    const imageFormat: ImageFormat =
      conversionType === "pdf-to-png" ? "png" : "jpg";

    const conversionInput = {
      owner,
      conversionType,
      inputFile: req.file,
      options: {
        imageFormat,
        imageDpi: Number(req.body.imageDpi) || 150,
        quality: Number(req.body.quality) || 85,
      },
    };

    const result = await submitPdfImageConversion(conversionInput);

    // Invalidate only this user's or guest's history cache.
    await invalidateOwnerHistoryCache(owner);

    res.status(202).json({
      success: true,
      message: "Conversion job submitted successfully.",
      data: {
        documentId: result.documentId,
        status: result.status,
        statusUrl: `/api/documents/jpg-pdf/${result.documentId}/status`,
      },
    });
  } catch (error) {
    next(error);
  }
};

// =====================================
// GET: Check Conversion Status
// =====================================

export const getJpgPdfConversionStatusController = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const owner = getOwner(req);
    const documentIdParam = req.params.documentId;
    const documentId = Array.isArray(documentIdParam)
      ? documentIdParam[0]
      : documentIdParam;

    if (typeof documentId !== "string" || !mongoose.isValidObjectId(documentId)) {
      res.status(400).json({
        success: false,
        message: "Invalid document ID.",
      });
      return;
    }

    // MongoDB read only.
    // No Redis polling or BullMQ getJob().
    const result = await getPdfImageConversionStatus(documentId, owner);

    if (!result) {
      res.status(404).json({
        success: false,
        message: "Conversion record not found.",
      });
      return;
    }

    res.status(200).json({
      success: true,
      data: result,
    });
  } catch (error) {
    next(error);
  }
};
