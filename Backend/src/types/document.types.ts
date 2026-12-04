
import type { Types } from "mongoose";

// =====================================
// Supported Document Formats
// =====================================

export const DOCUMENT_FORMATS = [
  "pdf",
  "doc",
  "docx",
  "jpg",
  "jpeg",
  "png",
  "ppt",
  "pptx",
  "xls",
  "xlsx",
  "html",
] as const;

export type DocumentFormat =
  (typeof DOCUMENT_FORMATS)[number];

// =====================================
// Supported Conversion Types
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
] as const;

export type DocumentConversionType =
  (typeof DOCUMENT_CONVERSION_TYPES)[number];

// =====================================
// Document Status
// =====================================

export const DOCUMENT_STATUSES = [
  "pending",
  "processing",
  "completed",
  "failed",
  "expired",
] as const;

export type DocumentStatus =
  (typeof DOCUMENT_STATUSES)[number];

// =====================================
// Storage Provider
// =====================================

export type DocumentStorageProvider = "imagekit";

// =====================================
// Document Owner
// =====================================

export interface DocumentOwner {
  userId?: string | Types.ObjectId;
  guestId?: string;
}

// =====================================
// Document File
// =====================================

export interface IDocumentFile {
  fileId?: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  format: DocumentFormat;
  storageProvider: DocumentStorageProvider;
  storageKey: string;
  url?: string;
  checksum?: string;
  pageCount?: number;
  width?: number;
  height?: number;
}

// =====================================
// Conversion Options
// =====================================

export interface IDocumentConversionOptions {
  // PDF page range (existing option)
  pageRange?: {
    from: number;
    to: number;
  };

  // Custom page selection:
  // "all", "1", "1,35", "1-5,10", "1-3,10,35-40"
  pageSelection?: string;

  // Excel sheet selection
  selectedSheets?: string[];

  // Excel PDF page fitting
  fitMode?: "normal" | "fit-width" | "fit-one-page";

  // PDF orientation
  orientation?: "auto" | "portrait" | "landscape";

  imageFormat?: "jpg" | "png";

  imageDpi?: number;

  quality?: number;

  includeImages?: boolean;

  preserveFormatting?: boolean;

  ocrEnabled?: boolean;

  pageSize?: "A4" | "Letter" | "Legal";

  printBackground?: boolean;

  margin?: {
    top?: string;
    right?: string;
    bottom?: string;
    left?: string;
  };
}

// =====================================
// Document Record
// =====================================

export interface IDocumentRecord {
  _id?: Types.ObjectId;

  userId?: Types.ObjectId;
  guestId?: string;

  jobId?: string;

  conversionType: DocumentConversionType;

  inputFormat: DocumentFormat;
  outputFormat: DocumentFormat;

  status: DocumentStatus;

  progress: number;

  inputFiles: IDocumentFile[];
  outputFiles: IDocumentFile[];

  options?: IDocumentConversionOptions;

  error?: string;

  completedAt?: Date;
  expiresAt?: Date;

  createdAt?: Date;
  updatedAt?: Date;
}

// =====================================
// Document Queue Data
// =====================================

export interface IDocumentQueueData {
  documentId: string;
  conversionType: DocumentConversionType;
}

// =====================================
// Processor Input
// =====================================

export interface IDocumentProcessorInput {
  inputPath: string;
  outputDir: string;
  conversionType: DocumentConversionType;
  options?: IDocumentConversionOptions;
}

// =====================================
// Processor Result
// =====================================

export interface IDocumentProcessorResult {
  outputFiles: IDocumentFile[];
  outputFormat: DocumentFormat;
  pageCount?: number;
}

// =====================================
// Document Status Response
// =====================================

export interface IDocumentStatusResponse {
  documentId: string;
  status: DocumentStatus;
  progress: number;
  error?: string;
  outputFiles?: IDocumentFile[];
  completedAt?: Date;
}
