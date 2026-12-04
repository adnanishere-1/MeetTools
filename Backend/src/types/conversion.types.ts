
import type {
  DocumentConversionType,
  DocumentFormat,
  IDocumentConversionOptions,
  IDocumentFile,
} from "./document.types.js";

// =====================================
// Conversion Categories
// =====================================

export type ConversionCategory =
  | "pdf-word"
  | "pdf-image"
  | "powerpoint-pdf"
  | "excel-pdf"
  | "html-pdf";

// =====================================
// Conversion Engine
// =====================================

export type ConversionEngine =
  | "libreoffice"
  | "pdf-lib"
  | "pdfjs"
  | "sharp"
  | "puppeteer";

// =====================================
// Conversion Definition
// =====================================

export interface IConversionDefinition {
  type: DocumentConversionType;
  category: ConversionCategory;
  inputFormat: DocumentFormat;
  outputFormat: DocumentFormat;
  engine: ConversionEngine[];
  enabled: boolean;
}

// =====================================
// Conversion Request
// =====================================

export interface IConversionRequest {
  documentId: string;
  conversionType: DocumentConversionType;
  inputFormat: DocumentFormat;
  outputFormat: DocumentFormat;
  options?: IDocumentConversionOptions;
}

// =====================================
// Processor Input
// =====================================

export interface IConversionProcessorInput {
  documentId: string;
  inputPath: string;
  outputDir: string;
  conversionType: DocumentConversionType;
  options?: IDocumentConversionOptions;
}

// =====================================
// Processor Output
// =====================================

export interface IConversionProcessorOutput {
  outputFiles: IDocumentFile[];
  outputFormat: DocumentFormat;
  pageCount?: number;
}

// =====================================
// Conversion Progress
// =====================================

export interface IConversionProgress {
  documentId: string;
  progress: number;
  status: "pending" | "processing" | "completed" | "failed";
  message?: string;
}

// =====================================
// Conversion Error
// =====================================

export interface IConversionError {
  code: string;
  message: string;
  retryable: boolean;
}

// =====================================
// Conversion Result
// =====================================

export interface IConversionResult {
  success: boolean;
  documentId: string;
  conversionType: DocumentConversionType;
  outputFiles?: IDocumentFile[];
  error?: IConversionError;
  completedAt?: Date;
}

// =====================================
// Conversion Limits
// =====================================

export interface IConversionLimits {
  maxFileSize: number;
  maxFiles: number;
  maxPages: number;
  timeoutMs: number;
}

// =====================================
// Supported Conversion Categories
// =====================================

export const CONVERSION_CATEGORIES: Record<
  DocumentConversionType,
  ConversionCategory
> = {
  "pdf-to-word": "pdf-word",
  "word-to-pdf": "pdf-word",

  "jpg-to-pdf": "pdf-image",
  "pdf-to-jpg": "pdf-image",
  "pdf-to-png": "pdf-image",

  "powerpoint-to-pdf": "powerpoint-pdf",
  "pdf-to-powerpoint": "powerpoint-pdf",

  "excel-to-pdf": "excel-pdf",
  "pdf-to-excel": "excel-pdf",

  "html-to-pdf": "html-pdf",
};

// =====================================
// Default Conversion Limits
// =====================================

export const DEFAULT_CONVERSION_LIMITS: Readonly<
  IConversionLimits
> = {
  maxFileSize: 100 * 1024 * 1024,
  maxFiles: 1,
  maxPages: 100,
  timeoutMs: 5 * 60 * 1000,
};
