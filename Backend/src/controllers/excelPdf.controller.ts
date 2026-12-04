
import type {
  Request,
  Response,
  NextFunction,
} from "express";

import mongoose from "mongoose";

import {
  submitExcelPdfConversion,
  getExcelPdfConversionStatus,
} from "../service/excelPdf.service.js";

import {
  deleteCacheByPattern,
} from "../service/cache.service.js";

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

  guestId?: string;

  file?: Express.Multer.File;
}

type ConversionType =
  | "excel-to-pdf"
  | "pdf-to-excel";

type ExcelOrientation =
  | "auto"
  | "portrait"
  | "landscape";

type ExcelFitMode =
  | "normal"
  | "fit-width"
  | "fit-one-page";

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
      `meettools:v1:history:${ownerHash}:*`
    );
  } catch (error) {
    console.error(
      "[ExcelPdf] History cache invalidation failed:",
      error
    );
  }
}

// =====================================
// Helpers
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
    return { guestId };
  }

  throw new Error(
    "Authentication or valid guest identity is required."
  );
}

function getConversionType(value: unknown): ConversionType {
  if (
    value !== "excel-to-pdf" &&
    value !== "pdf-to-excel"
  ) {
    throw new Error(
      "Invalid conversion type. Use excel-to-pdf or pdf-to-excel."
    );
  }

  return value;
}

function getExtension(fileName: string): string {
  const lastDot = fileName.lastIndexOf(".");

  return lastDot >= 0
    ? fileName.slice(lastDot).toLowerCase()
    : "";
}

// Supports JSON array and comma-separated sheet names.
function getSelectedSheets(
  value: unknown
): string[] | undefined {
  if (Array.isArray(value)) {
    const sheets = value
      .filter(
        (item): item is string =>
          typeof item === "string"
      )
      .map((item) => item.trim())
      .filter(Boolean);

    return sheets.length ? sheets : undefined;
  }

  if (typeof value !== "string" || !value.trim()) {
    return undefined;
  }

  const trimmed = value.trim();

  try {
    const parsed: unknown = JSON.parse(trimmed);

    if (Array.isArray(parsed)) {
      const sheets = parsed
        .filter(
          (item): item is string =>
            typeof item === "string"
        )
        .map((item) => item.trim())
        .filter(Boolean);

      return sheets.length ? sheets : undefined;
    }
  } catch {
    // Continue with comma-separated format.
  }

  const sheets = trimmed
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);

  return sheets.length ? sheets : undefined;
}

// Supports: all, 1,35, 1-5, 1-3,10,35-40
function getPageSelection(value: unknown): string {
  if (typeof value !== "string" || !value.trim()) {
    return "all";
  }

  const selection = value.trim().toLowerCase();

  if (selection === "all") {
    return "all";
  }

  const parts = selection
    .split(",")
    .map((part) => part.trim());

  if (!parts.length || parts.some((part) => !part)) {
    throw new Error(
      "Invalid page selection. Example: 1,35 or 1-5,10."
    );
  }

  for (const part of parts) {
    // Individual page number: 1 or 35
    if (/^\d+$/.test(part)) {
      const page = Number(part);

      if (!Number.isSafeInteger(page) || page < 1) {
        throw new Error(
          "Page numbers must be positive integers."
        );
      }

      continue;
    }

    // Page range: 1-5 or 35-40
    const rangeMatch = part.match(/^(\d+)-(\d+)$/);

    if (!rangeMatch) {
      throw new Error(
        "Invalid page selection. Use formats like 1,35 or 1-5,10."
      );
    }

    const start = Number(rangeMatch[1]);
    const end = Number(rangeMatch[2]);

    if (
      !Number.isSafeInteger(start) ||
      !Number.isSafeInteger(end) ||
      start < 1 ||
      end < 1 ||
      start > end
    ) {
      throw new Error("Invalid page range.");
    }
  }

  return selection;
}

// =====================================
// POST: Create Excel / PDF Conversion
// =====================================

export const createExcelPdfConversion = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const owner = getOwner(req);

    if (!req.file) {
      res.status(400).json({
        success: false,
        message:
          "Please upload an Excel, CSV or PDF file.",
      });
      return;
    }

    const conversionType = getConversionType(
      req.body.conversionType
    );

    const extension = getExtension(
      req.file.originalname
    );

    const allowedExtensions: Record<
      ConversionType,
      string[]
    > = {
      "excel-to-pdf": [".xls", ".xlsx", ".csv"],
      "pdf-to-excel": [".pdf"],
    };

    if (
      !allowedExtensions[conversionType].includes(extension)
    ) {
      res.status(400).json({
        success: false,
        message:
          conversionType === "excel-to-pdf"
            ? "Only XLS, XLSX or CSV files are accepted."
            : "Only PDF files are accepted.",
      });
      return;
    }

    // Common options
    const options: Record<string, unknown> = {
      preserveFormatting:
        req.body.preserveFormatting !== "false" &&
        req.body.preserveFormatting !== false,
    };

    // Excel-to-PDF options
    if (conversionType === "excel-to-pdf") {
      const orientation = req.body.orientation;
      const fitMode = req.body.fitMode;

      if (
        orientation !== undefined &&
        !["auto", "portrait", "landscape"].includes(
          orientation
        )
      ) {
        res.status(400).json({
          success: false,
          message: "Invalid Excel PDF orientation.",
        });
        return;
      }

      if (
        fitMode !== undefined &&
        !["normal", "fit-width", "fit-one-page"].includes(
          fitMode
        )
      ) {
        res.status(400).json({
          success: false,
          message:
            "Invalid Excel PDF page fitting option.",
        });
        return;
      }

      let pageSelection: string;

      try {
        pageSelection = getPageSelection(
          req.body.pageSelection
        );
      } catch (error) {
        res.status(400).json({
          success: false,
          message:
            error instanceof Error
              ? error.message
              : "Invalid page selection.",
        });
        return;
      }

      options.orientation =
        (orientation as ExcelOrientation | undefined) ??
        "auto";

      options.fitMode =
        (fitMode as ExcelFitMode | undefined) ??
        "normal";

      options.selectedSheets = getSelectedSheets(
        req.body.selectedSheets
      );

      options.pageSelection = pageSelection;
    }

    const conversionInput = {
      owner,
      conversionType,
      inputFile: req.file,
      options,
    };

    const result = await submitExcelPdfConversion(
      conversionInput
    );

    await invalidateOwnerHistoryCache(owner);

    res.status(202).json({
      success: true,
      message:
        "Excel conversion job submitted successfully.",
      data: {
        documentId: result.documentId,
        ...("jobId" in result
          ? { jobId: result.jobId }
          : {}),
        status: result.status,
        statusUrl:
          `/api/documents/excel-pdf/${result.documentId}/status`,
      },
    });
  } catch (error) {
    next(error);
  }
};

// =====================================
// GET: Check Conversion Status
// =====================================

export const getExcelPdfConversionStatusController = async (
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

    const result = await getExcelPdfConversionStatus(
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
