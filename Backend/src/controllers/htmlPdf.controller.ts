
import type {
  Request,
  Response,
  NextFunction,
} from "express";

import mongoose from "mongoose";

import {
  submitHtmlPdfConversion,
  getHtmlPdfConversionStatus,
} from "../service/htmlPdf.service.js";

import type {
  HtmlPdfOptions,
} from "../service/htmlPdf.service.js";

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

import type {
  IDocumentFile,
} from "../models/Document.model.js";

// =====================================
// Constants
// =====================================

const MAX_HTML_FILE_SIZE = 10 * 1024 * 1024;

const ALLOWED_HTML_EXTENSIONS = [
  ".html",
  ".htm",
];

const ALLOWED_HTML_MIME_TYPES = [
  "text/html",
  "application/xhtml+xml",
];

// =====================================
// Types
// =====================================

interface AuthenticatedRequest extends Request {
  user?: {
    _id?: mongoose.Types.ObjectId | string;
    id?: string;
  };

  guestId?: string;

  file?: Express.Multer.File;
}

// =====================================
// History Cache Invalidation
// =====================================

async function invalidateOwnerHistoryCache(
  owner: {
    userId?: mongoose.Types.ObjectId;
    guestId?: string;
  }
): Promise<void> {
  try {
    const ownerCacheId = owner.userId
      ? `user:${String(owner.userId)}`
      : owner.guestId
        ? `guest:${owner.guestId}`
        : null;

    if (!ownerCacheId) return;

    const ownerHash = hashCacheValue(ownerCacheId);

    await deleteCacheByPattern(
      `meetools:v1:history:${ownerHash}:*`
    );
  } catch (error) {
    console.error(
      "[HtmlPdf] History cache invalidation failed:",
      error
    );
  }
}

// =====================================
// Owner Helper
// =====================================

function getOwner(req: AuthenticatedRequest) {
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
    if (
      typeof guestId !== "string" ||
      guestId.length < 20 ||
      guestId.length > 200
    ) {
      throw new Error("Invalid guest ID.");
    }

    return { guestId };
  }

  throw new Error(
    "Authentication or valid guest identity is required."
  );
}

// =====================================
// HTML PDF Options
// =====================================

function getHtmlPdfOptions(
  body: Request["body"]
): HtmlPdfOptions {
  const pageSize: HtmlPdfOptions["pageSize"] =
    body?.pageSize === "A3" ||
    body?.pageSize === "A5" ||
    body?.pageSize === "Letter" ||
    body?.pageSize === "Legal"
      ? body.pageSize
      : "A4";

  const orientation: HtmlPdfOptions["orientation"] =
    body?.orientation === "landscape"
      ? "landscape"
      : "portrait";

  const printBackground =
    body?.printBackground !== "false" &&
    body?.printBackground !== false;

  const margin: HtmlPdfOptions["margin"] =
    body?.margin === "none" ||
    body?.margin === "small" ||
    body?.margin === "large"
      ? body.margin
      : "default";

  return {
    pageSize,
    orientation,
    printBackground,
    margin,
  };
}

// =====================================
// POST: Create HTML to PDF Conversion
// =====================================

export const createHtmlPdfConversion = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  let uploadedFileId: string | undefined;

  try {
    const owner = getOwner(req);

    // ---------------------------------
    // Validate uploaded file
    // ---------------------------------

    if (!req.file) {
      res.status(400).json({
        success: false,
        message: "Please upload an HTML file.",
      });
      return;
    }

    if (
      !Buffer.isBuffer(req.file.buffer) ||
      req.file.buffer.length === 0
    ) {
      res.status(400).json({
        success: false,
        message: "Uploaded HTML file is empty or invalid.",
      });
      return;
    }

    if (req.file.buffer.length > MAX_HTML_FILE_SIZE) {
      res.status(413).json({
        success: false,
        message: "HTML file must not exceed 10 MB.",
      });
      return;
    }

    const fileName = req.file.originalname.trim();

    const extension = fileName
      .slice(fileName.lastIndexOf("."))
      .toLowerCase();

    if (
      !fileName ||
      !ALLOWED_HTML_EXTENSIONS.includes(extension)
    ) {
      res.status(400).json({
        success: false,
        message: "Only HTML or HTM files are accepted.",
      });
      return;
    }

    const mimeType = req.file.mimetype
      ?.split(";")[0]
      ?.trim()
      .toLowerCase();

    if (
      !mimeType ||
      !ALLOWED_HTML_MIME_TYPES.includes(mimeType)
    ) {
      res.status(400).json({
        success: false,
        message: "Invalid HTML file MIME type.",
      });
      return;
    }

    // ---------------------------------
    // Upload HTML to ImageKit
    // ---------------------------------

    const uploaded = await uploadToImageKit(
      req.file.buffer,
      fileName,
      "/meettools/html-pdf/originals"
    );

    uploadedFileId = uploaded.fileId;

    if (
      !uploaded.filePath ||
      !uploaded.fileId ||
      !uploaded.url
    ) {
      throw new Error(
        "ImageKit did not return the required file information."
      );
    }

    // ---------------------------------
    // Build Document File Metadata
    // ---------------------------------

    const inputFile: IDocumentFile = {
      fileId: uploaded.fileId,
      fileName,
      fileSize: req.file.buffer.length,
      mimeType,
      format: "html",
      storageProvider: "imagekit",
      storageKey: uploaded.filePath,
      url: uploaded.url,
    };

    // ---------------------------------
    // Conversion Options
    // ---------------------------------

    const options: HtmlPdfOptions =
      getHtmlPdfOptions(req.body);

    // ---------------------------------
    // Submit Conversion
    // ---------------------------------

    const result = await submitHtmlPdfConversion({
      owner,
      inputFile,
      options,
    });

    // ---------------------------------
    // Invalidate Owner History Cache
    // ---------------------------------

    await invalidateOwnerHistoryCache(owner);

    // ---------------------------------
    // Response
    // ---------------------------------

    res.status(202).json({
      success: true,
      message: "HTML to PDF conversion submitted successfully.",
      data: {
        documentId: result.documentId,
        status: result.status,
        statusUrl:
          `/api/documents/html-pdf/${result.documentId}/status`,
      },
    });
  } catch (error) {
    // ---------------------------------
    // Cleanup uploaded file on failure
    // ---------------------------------

    if (uploadedFileId) {
      await deleteFromImageKit(uploadedFileId).catch(
        (cleanupError) => {
          console.error(
            "[HtmlPdf] ImageKit cleanup failed:",
            cleanupError
          );
        }
      );
    }

    next(error);
  }
};

// =====================================
// GET: Check Conversion Status
// =====================================

export const getHtmlPdfConversionStatusController = async (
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

    // MongoDB read only.
    // No Redis polling or BullMQ getJob().

    const result = await getHtmlPdfConversionStatus(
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
