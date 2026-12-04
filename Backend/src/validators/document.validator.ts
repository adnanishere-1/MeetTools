
import { z } from "zod";

// =====================================
// Constants
// =====================================

export const DOCUMENT_CONVERSION_TYPES = [
  "pdf-to-word",
  "word-to-pdf",
  "jpg-to-pdf",
  "pdf-to-jpg",
  "pdf-to-png",
  "powerpoint-to-pdf",
  "pdf-to-powerpoint",
  "excel-to-pdf",
  "pdf-to-excel",
  "html-to-pdf",
  "pdf-to-pdfa",
] as const;

export const DOCUMENT_STATUSES = [
  "pending",
  "processing",
  "completed",
  "failed",
  "expired",
] as const;

export const PDF_A_STANDARDS = [
  "PDF/A-1b",
  "PDF/A-2b",
  "PDF/A-3b",
] as const;

export const POWERPOINT_CONVERSION_MODES = [
  "editable",
  "visual",
] as const;

export const PDF_TO_WORD_MODES = [
  "editable",
  "visual",
] as const;

// =====================================
// Reusable Schemas
// =====================================

const booleanSchema = z.preprocess(
  (value) => {
    if (value === "true") return true;
    if (value === "false") return false;
    return value;
  },
  z.boolean()
);

const optionalBooleanSchema = booleanSchema.optional();

const positiveIntegerSchema = z.preprocess(
  (value) => {
    if (typeof value === "string" && value.trim() !== "") {
      return Number(value);
    }
    return value;
  },
  z.number().int().positive()
);

const optionalQualitySchema = z.preprocess(
  (value) => {
    if (typeof value === "string" && value.trim() !== "") {
      return Number(value);
    }
    return value;
  },
  z.number().int().min(1).max(100).optional()
);

// =====================================
// Excel PDF Option Schemas
// =====================================

const selectedSheetsSchema = z.preprocess(
  (value) => {
    if (typeof value !== "string") {
      return value;
    }

    const trimmed = value.trim();

    if (!trimmed) {
      return undefined;
    }

    // JSON array support: ["Sheet1", "Sheet2"]
    if (trimmed.startsWith("[")) {
      try {
        return JSON.parse(trimmed);
      } catch {
        return value;
      }
    }

    // Comma-separated support: Sheet1,Sheet2
    return trimmed
      .split(",")
      .map((sheet) => sheet.trim())
      .filter(Boolean);
  },
  z.array(
    z.string().trim().min(1).max(100)
  ).max(50).optional()
);

const pageSelectionSchema = z.preprocess(
  (value) => {
    if (typeof value !== "string") {
      return value;
    }

    return value.trim().toLowerCase();
  },
  z.string()
    .min(1)
    .max(200)
    .regex(
      /^(all|[1-9]\d*(?:-[1-9]\d*)?(?:\s*,\s*[1-9]\d*(?:-[1-9]\d*)?)*)$/,
      "Invalid page selection. Use all, 1,3,5 or 2-5."
    )
    .optional()
).superRefine((value, ctx) => {
  if (!value || value === "all") {
    return;
  }

  const parts = value.split(",");

  for (const part of parts) {
    const range = part.trim().split("-");

    if (range.length === 2) {
      const start = Number(range[0]);
      const end = Number(range[1]);

      if (end < start) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: `Invalid page range: ${part}. End page must be greater than or equal to start page.`,
        });
      }
    }
  }
});

// =====================================
// Conversion Request Schema
// =====================================

export const documentConversionSchema = z.object({
  body: z.object({
    conversionType: z.enum(DOCUMENT_CONVERSION_TYPES),

    // PDF to Word only
    pdfToWordMode: z
      .enum(PDF_TO_WORD_MODES)
      .optional(),

    preserveFormatting: optionalBooleanSchema,

    ocrEnabled: optionalBooleanSchema,

    imageFormat: z
      .enum(["jpg", "jpeg", "png"])
      .optional(),

    imageDpi: z.preprocess(
      (value) => {
        if (typeof value === "string" && value.trim() !== "") {
          return Number(value);
        }
        return value;
      },
      z.number().int().min(72).max(600).optional()
    ),

    quality: optionalQualitySchema,

    pageSize: z
      .enum(["A4", "A3", "A5", "Letter", "Legal"])
      .optional(),

    orientation: z
      .enum(["portrait", "landscape"])
      .optional(),

    printBackground: optionalBooleanSchema,

    margin: z
      .enum(["default", "none", "small", "large"])
      .optional(),

    standard: z.enum(PDF_A_STANDARDS).optional(),
  }).strict(),
});

// =====================================
// Individual Conversion Schemas
// =====================================

export const pdfWordConversionSchema = z.object({
  body: z.object({
    conversionType: z.enum([
      "pdf-to-word",
      "word-to-pdf",
    ]),

    // PDF to Word only
    pdfToWordMode: z
      .enum(PDF_TO_WORD_MODES)
      .optional(),

    conversionMode: z.enum([
      "exact",
      "ocr",
    ]).optional(),

    preserveFormatting: optionalBooleanSchema,
    ocrEnabled: optionalBooleanSchema,
  }).strict().superRefine((body, ctx) => {
    if (
      body.conversionType === "word-to-pdf" &&
      body.pdfToWordMode !== undefined
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["pdfToWordMode"],
        message:
          "PDF to Word mode is only supported for PDF-to-Word.",
      });
    }
  }),
});

export const pdfImageConversionSchema = z.object({
  body: z.object({
    conversionType: z.enum([
      "jpg-to-pdf",
      "pdf-to-jpg",
      "pdf-to-png",
    ]),

    imageFormat: z.enum(["jpg", "jpeg", "png"]).optional(),

    imageDpi: z.preprocess(
      (value) => {
        if (typeof value === "string" && value.trim() !== "") {
          return Number(value);
        }
        return value;
      },
      z.number().int().min(72).max(600).optional()
    ),

    quality: optionalQualitySchema,
  }).strict(),
});

// =====================================
// PowerPoint / PDF Conversion Schema
// =====================================

export const powerPointPdfConversionSchema = z.object({
  body: z.object({
    conversionType: z.enum([
      "powerpoint-to-pdf",
      "pdf-to-powerpoint",
    ]),

    // PDF to PowerPoint only
    conversionMode: z
      .enum(POWERPOINT_CONVERSION_MODES)
      .optional(),

    preserveFormatting: optionalBooleanSchema,
  }).strict().superRefine((body, ctx) => {
    if (
      body.conversionType === "powerpoint-to-pdf" &&
      body.conversionMode !== undefined
    ) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["conversionMode"],
        message:
          "Conversion mode is only supported for PDF-to-PowerPoint.",
      });
    }
  }),
});

// =====================================
// Excel / PDF Conversion Schema
// =====================================

export const excelPdfConversionSchema = z.object({
  body: z.object({
    conversionType: z.enum([
      "excel-to-pdf",
      "pdf-to-excel",
    ]),

    preserveFormatting: optionalBooleanSchema,
    ocrEnabled: optionalBooleanSchema,

    // Excel-to-PDF only
    orientation: z
      .enum(["auto", "portrait", "landscape"])
      .optional(),

    fitMode: z
      .enum([
        "normal",
        "fit-width",
        "fit-one-page",
      ])
      .optional(),

    selectedSheets: selectedSheetsSchema,

    pageSelection: pageSelectionSchema,
  }).strict().superRefine((body, ctx) => {
    if (body.conversionType === "pdf-to-excel") {
      if (body.orientation !== undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["orientation"],
          message: "Orientation is only supported for Excel-to-PDF.",
        });
      }

      if (body.fitMode !== undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["fitMode"],
          message: "Page fitting is only supported for Excel-to-PDF.",
        });
      }

      if (body.selectedSheets !== undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["selectedSheets"],
          message: "Sheet selection is only supported for Excel-to-PDF.",
        });
      }

      if (body.pageSelection !== undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["pageSelection"],
          message: "Page selection is only supported for Excel-to-PDF.",
        });
      }
    }
  }),
});

// =====================================
// HTML / PDF Conversion Schema
// =====================================

export const htmlPdfConversionSchema = z.object({
  body: z.object({
    pageSize: z
      .enum(["A4", "A3", "A5", "Letter", "Legal"])
      .optional(),

    orientation: z
      .enum(["portrait", "landscape"])
      .optional(),

    printBackground: optionalBooleanSchema,

    margin: z
      .enum(["default", "none", "small", "large"])
      .optional(),
  }).strict(),
});

// =====================================
// PDF/A Conversion Schema
// =====================================

export const pdfAConversionSchema = z.object({
  body: z.object({
    standard: z.enum(PDF_A_STANDARDS).optional(),
  }).strict(),
});

// =====================================
// Document ID Schema
// =====================================

export const documentIdSchema = z.object({
  params: z.object({
    documentId: z.string().regex(
      /^[0-9a-fA-F]{24}$/,
      "Invalid document ID."
    ),
  }),
});

// =====================================
// Document History Schema
// =====================================

export const documentHistorySchema = z.object({
  query: z.object({
    page: positiveIntegerSchema.optional(),

    limit: z.preprocess(
      (value) => {
        if (typeof value === "string" && value.trim() !== "") {
          return Number(value);
        }
        return value;
      },
      z.number().int().min(1).max(50).optional()
    ),

    status: z.enum(DOCUMENT_STATUSES).optional(),

    conversionType: z
      .enum(DOCUMENT_CONVERSION_TYPES)
      .optional(),
  }).strict(),
});

// =====================================
// Export Types
// =====================================

export type DocumentConversionInput = z.infer<
  typeof documentConversionSchema
>["body"];

export type DocumentIdInput = z.infer<
  typeof documentIdSchema
>["params"];

export type DocumentHistoryInput = z.infer<
  typeof documentHistorySchema
>["query"];
