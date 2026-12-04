
import type {
  Request,
  Response,
  NextFunction,
} from "express";

import mongoose from "mongoose";
import { createHash } from "crypto";

import {
  submitPowerPointPdfConversion,
  getPowerPointPdfConversionStatus,
} from "../service/powerPointPdf.service.js";

import {
  deleteCacheByPattern,
} from "../service/cache.service.js";

import {
  hashCacheValue,
} from "../config/cacheKey.js";

import {
  uploadToImageKit,
  deleteFromImageKit,
} from "../config/imagekit.js";

interface AuthenticatedRequest extends Request {
  user?: {
    _id?: mongoose.Types.ObjectId | string;
    id?: string;
  };

  guestId?: string;
  file?: Express.Multer.File;
}

type ConversionType =
  | "powerpoint-to-pdf"
  | "pdf-to-powerpoint";

type ConversionMode = "editable" | "visual";

interface ConversionOwner {
  userId?: mongoose.Types.ObjectId;
  guestId?: string;
}

function getOwner(req: AuthenticatedRequest): ConversionOwner {
  const userId = req.user?._id || req.user?.id;
  const guestId = req.guestId;

  if (userId && guestId) {
    throw new Error("Invalid request owner.");
  }

  if (userId) {
    if (!mongoose.isValidObjectId(userId)) {
      throw new Error("Invalid user ID.");
    }

    return {
      userId: new mongoose.Types.ObjectId(userId),
    };
  }

  if (guestId) {
    return { guestId };
  }

  throw new Error(
    "Authentication or valid guest identity is required."
  );
}

async function invalidateOwnerHistoryCache(
  owner: ConversionOwner
): Promise<void> {
  try {
    const ownerId = owner.userId
      ? `user:${owner.userId.toString()}`
      : owner.guestId
        ? `guest:${owner.guestId}`
        : null;

    if (!ownerId) return;

    const ownerHash = hashCacheValue(ownerId);

    await deleteCacheByPattern(
      `meettools:v1:history:${ownerHash}:*`
    );
  } catch (error) {
    console.error(
      "[PowerPointPdfController] History cache invalidation failed:",
      error
    );
  }
}

function getConversionType(value: unknown): ConversionType {
  if (
    value !== "powerpoint-to-pdf" &&
    value !== "pdf-to-powerpoint"
  ) {
    throw new Error("Invalid conversion type.");
  }

  return value;
}

function getConversionMode(value: unknown): ConversionMode {
  if (value === undefined || value === "") {
    return "editable";
  }

  if (value !== "editable" && value !== "visual") {
    throw new Error("Invalid conversion mode.");
  }

  return value;
}

function getExtension(fileName: string): string {
  const dot = fileName.lastIndexOf(".");

  if (dot < 0) return "";

  return fileName.slice(dot).toLowerCase();
}

function getFileFormat(
  extension: string
): "pdf" | "pptx" | "ppt" {
  const format = extension.replace(".", "").toLowerCase();

  if (
    format !== "pdf" &&
    format !== "pptx" &&
    format !== "ppt"
  ) {
    throw new Error("Unsupported file format.");
  }

  return format;
}

function getFileChecksum(buffer: Buffer): string {
  return createHash("sha256")
    .update(buffer)
    .digest("hex");
}

function parseBoolean(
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

  throw new Error("Invalid preserveFormatting value.");
}

export const createPowerPointPdfConversion = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  let uploadedFileId: string | undefined;

  try {
    const owner = getOwner(req);

    if (!req.file) {
      res.status(400).json({
        success: false,
        message: "Please upload a PPT, PPTX or PDF file.",
      });
      return;
    }

    if (!req.file.buffer?.length) {
      res.status(400).json({
        success: false,
        message: "Uploaded file is empty or unavailable.",
      });
      return;
    }

    const conversionType = getConversionType(
      req.body.conversionType
    );

    const extension = getExtension(
      req.file.originalname
    );

    const allowedFormats: Record<ConversionType, string[]> = {
      "powerpoint-to-pdf": [".ppt", ".pptx"],
      "pdf-to-powerpoint": [".pdf"],
    };

    if (!allowedFormats[conversionType].includes(extension)) {
      res.status(400).json({
        success: false,
        message:
          "Uploaded file format does not match conversion type.",
      });
      return;
    }

    if (
      conversionType === "powerpoint-to-pdf" &&
      req.body.conversionMode !== undefined
    ) {
      res.status(400).json({
        success: false,
        message:
          "Conversion mode is only supported for PDF-to-PowerPoint.",
      });
      return;
    }

    const conversionMode =
      conversionType === "pdf-to-powerpoint"
        ? getConversionMode(req.body.conversionMode)
        : undefined;

    const preserveFormatting = parseBoolean(
      req.body.preserveFormatting,
      true
    );

    const imageKitResult = await uploadToImageKit(
      req.file.buffer,
      req.file.originalname,
      "/meettools/document-conversions/originals"
    );

    if (
      !imageKitResult.fileId ||
      !imageKitResult.filePath ||
      !imageKitResult.url
    ) {
      throw new Error(
        "ImageKit did not return a valid uploaded file."
      );
    }

    uploadedFileId = imageKitResult.fileId;

    const result = await submitPowerPointPdfConversion({
      ...owner,

      conversionType,

      options: {
        preserveFormatting,
        ...(conversionMode ? { conversionMode } : {}),
      },

      inputFile: {
        fileId: imageKitResult.fileId,
        fileName: req.file.originalname,
        fileSize: req.file.size,
        mimeType: req.file.mimetype,
        format: getFileFormat(extension),
        storageProvider: "imagekit",
        storageKey: imageKitResult.filePath,
        url: imageKitResult.url,
        checksum: getFileChecksum(req.file.buffer),
      },
    });

    await invalidateOwnerHistoryCache(owner);

    if (result.cached && uploadedFileId) {
      try {
        await deleteFromImageKit(uploadedFileId);
        uploadedFileId = undefined;
      } catch (cleanupError) {
        console.error(
          "[PowerPointPdfController] Cached upload cleanup failed:",
          cleanupError
        );
      }
    }

    res.status(result.cached ? 200 : 202).json({
      success: true,

      message: result.cached
        ? "Previously completed conversion returned successfully."
        : "Conversion submitted successfully.",

      data: {
        documentId: result.documentId,
        jobId: result.jobId,
        status: result.status,
        progress: result.progress,
        cached: result.cached,

        statusUrl:
          `/api/v1/documents/powerpoint-pdf/${result.documentId}/status`,
      },
    });
  } catch (error) {
    if (uploadedFileId) {
      try {
        await deleteFromImageKit(uploadedFileId);
      } catch (cleanupError) {
        console.error(
          "[PowerPointPdfController] ImageKit cleanup failed:",
          cleanupError
        );
      }
    }

    next(error);
  }
};

export const getPowerPointPdfConversionStatusController = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const owner = getOwner(req);

    const documentId = Array.isArray(req.params.documentId)
      ? req.params.documentId[0]
      : req.params.documentId;

    if (
      typeof documentId !== "string" ||
      !mongoose.isValidObjectId(documentId)
    ) {
      res.status(400).json({
        success: false,
        message: "Invalid document ID.",
      });
      return;
    }

    const result = await getPowerPointPdfConversionStatus(
      documentId,
      owner
    );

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
