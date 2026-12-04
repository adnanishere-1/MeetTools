
import type {
  Request,
  Response,
  NextFunction,
} from "express";

import mongoose from "mongoose";
import path from "node:path";

import {
  submitPdfWordConversion,
  getPdfWordConversionStatus,
} from "../service/pdfWord.service.js";

import {
  uploadToImageKit,
  deleteFromImageKit,
} from "../config/imagekit.js";

import {
  deleteCacheByPattern,
} from "../service/cache.service.js";

import {
  hashCacheValue,
} from "../config/cacheKey.js";

import {
  PDF_TO_WORD_MODES,
  type PdfToWordMode,
} from "../models/Document.model.js";

// ------------------------------------------------------------
// Request types
// ------------------------------------------------------------

interface AuthenticatedRequest extends Request {
  user?: {
    _id?: mongoose.Types.ObjectId | string;
    id?: string;
  };

  guestId?: string;
  file?: Express.Multer.File;
}

type ConversionType = "pdf-to-word" | "word-to-pdf";

// ------------------------------------------------------------
// Owner
// ------------------------------------------------------------

function getOwner(req: AuthenticatedRequest) {
  const userId = req.user?._id || req.user?.id;
  const guestId = req.guestId;

  if (userId && guestId) {
    throw new Error(
      "Request cannot have both user and guest identity."
    );
  }

  if (userId) {
    return {
      userId: new mongoose.Types.ObjectId(userId).toString(),
    };
  }

  if (guestId) {
    return { guestId };
  }

  throw new Error(
    "Authentication or valid guest identity is required."
  );
}

// ------------------------------------------------------------
// History Cache Invalidation
// ------------------------------------------------------------

async function invalidateOwnerHistoryCache(
  owner: {
    userId?: string;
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
      "[PdfWordController] History cache invalidation failed:",
      error
    );
  }
}

// ------------------------------------------------------------
// Conversion Type
// ------------------------------------------------------------

function getConversionType(
  value: unknown
): ConversionType {
  if (
    value !== "pdf-to-word" &&
    value !== "word-to-pdf"
  ) {
    throw new Error("Invalid conversion type.");
  }

  return value;
}

// ------------------------------------------------------------
// Boolean Body Parser
// ------------------------------------------------------------

function parseBoolean(
  value: unknown,
  defaultValue: boolean
): boolean {
  if (typeof value === "boolean") {
    return value;
  }

  if (typeof value === "string") {
    const normalized = value.trim().toLowerCase();

    if (normalized === "true") {
      return true;
    }

    if (normalized === "false") {
      return false;
    }
  }

  return defaultValue;
}

// ------------------------------------------------------------
// PDF to Word Mode Parser
// ------------------------------------------------------------

function parsePdfToWordMode(
  value: unknown
): PdfToWordMode {
  // Visual mode is the default because it preserves
  // the original PDF page appearance.
  if (value === undefined || value === null || value === "") {
    return "visual";
  }

  if (
    typeof value !== "string" ||
    !PDF_TO_WORD_MODES.includes(value as PdfToWordMode)
  ) {
    throw new Error(
      "Invalid PDF-to-Word mode. Use visual or editable."
    );
  }

  return value as PdfToWordMode;
}

// ------------------------------------------------------------
// Create PDF / Word Conversion
// ------------------------------------------------------------

export const createPdfWordConversion = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  let uploadedFileId: string | undefined;

  try {
    const owner = getOwner(req);

    if (!req.file?.buffer || req.file.size <= 0) {
      res.status(400).json({
        success: false,
        message: "Please upload a valid PDF or Word file.",
      });
      return;
    }

    const conversionType = getConversionType(
      req.body.conversionType
    );

    const extension = path
      .extname(req.file.originalname)
      .toLowerCase();

    const allowedExtensions =
      conversionType === "pdf-to-word"
        ? [".pdf"]
        : [".doc", ".docx"];

    if (!allowedExtensions.includes(extension)) {
      res.status(400).json({
        success: false,
        message:
          conversionType === "pdf-to-word"
            ? "Only PDF files are accepted."
            : "Only DOC or DOCX files are accepted.",
      });
      return;
    }

    // --------------------------------------------------------
    // Parse conversion options
    // --------------------------------------------------------

    const preserveFormatting = parseBoolean(
      req.body.preserveFormatting,
      true
    );

    const pdfToWordMode =
      conversionType === "pdf-to-word"
        ? parsePdfToWordMode(req.body.pdfToWordMode)
        : undefined;

    // --------------------------------------------------------
    // Prepare input file metadata
    // --------------------------------------------------------
    // Word → PDF:
    // Keep the original file in the request buffer.
    // No original-file ImageKit upload is required.
    //
    // PDF → Word:
    // Original PDF is uploaded to ImageKit as before.

    let inputFile: {
      fileId?: string;
      fileName: string;
      fileSize: number;
      mimeType: string;
      format: "pdf" | "doc" | "docx";
      storageProvider: "local" | "imagekit";
      storageKey: string;
      url?: string;
    } = {
      fileName: req.file.originalname,
      fileSize: req.file.size,
      mimeType: req.file.mimetype,
      format: extension.slice(1) as "pdf" | "doc" | "docx",
      storageProvider: "local",
      storageKey: "memory",
    };

    // --------------------------------------------------------
    // Upload original file only for PDF → Word
    // --------------------------------------------------------

    if (conversionType === "pdf-to-word") {
      const uploaded = await uploadToImageKit(
        req.file.buffer,
        req.file.originalname,
        "/meetools/documents"
      );

      uploadedFileId = uploaded.fileId;

      inputFile = {
        ...inputFile,
        fileId: uploaded.fileId,
        storageProvider: "imagekit",
        storageKey: uploaded.filePath,
        url: uploaded.url,
      };
    }

    // --------------------------------------------------------
    // Submit conversion
    // --------------------------------------------------------

    const result = await submitPdfWordConversion({
      owner,
      conversionType,
      inputFile,

      // Use original uploaded bytes directly.
      inputBuffer: req.file.buffer,

      options: {
        preserveFormatting,
        ...(pdfToWordMode
          ? { pdfToWordMode }
          : {}),
      },
    });

    // --------------------------------------------------------
    // Clear owner history cache
    // --------------------------------------------------------

    await invalidateOwnerHistoryCache(owner);

    res.status(202).json({
      success: true,
      message: "Conversion job submitted successfully.",
      data: {
        documentId: result.documentId,
        status: result.status,
        ...(pdfToWordMode
          ? { pdfToWordMode }
          : {}),
        statusUrl:
          `/api/v1/documents/pdf-word/${result.documentId}/status`,
      },
    });
  } catch (error) {
    // Remove uploaded source file if submission fails.
    // This applies to PDF → Word only.
    if (uploadedFileId) {
      await deleteFromImageKit(uploadedFileId).catch(
        () => undefined
      );
    }

    next(error);
  }
};

// ------------------------------------------------------------
// Get Conversion Status
// ------------------------------------------------------------

export const getPdfWordConversionStatusController = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const owner = getOwner(req);
    const documentId = req.params.documentId;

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

    const result = await getPdfWordConversionStatus(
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

    const conversionResult = result as typeof result & {
      outputFiles?: Array<{
        fileName?: string;
        url?: string;
        format?: string;
      }>;
    };

    const outputFiles =
      conversionResult.outputFiles ?? [];

    res.status(200).json({
      success: true,
      data: {
        ...result,
        outputFiles,
        downloadUrl: outputFiles[0]?.url ?? null,
      },
    });
  } catch (error) {
    next(error);
  }
};
