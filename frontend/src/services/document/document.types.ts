
 // =====================================
 // DOCUMENT CONVERSION TYPES
 // =====================================

export type DocumentConversionType =
  | "pdf-to-word"
  | "word-to-pdf"
  | "jpg-to-pdf"
  | "pdf-to-jpg"
  | "pdf-to-png"
  | "powerpoint-to-pdf"
  | "pdf-to-powerpoint"
  | "excel-to-pdf"
  | "pdf-to-excel"
  | "html-to-pdf"
  | "pdf-to-pdfa";

export type DocumentStatus =
  | "pending"
  | "processing"
  | "completed"
  | "failed"
  | "expired";

export type DocumentFormat =
  | "pdf"
  | "doc"
  | "docx"
  | "jpg"
  | "jpeg"
  | "png"
  | "ppt"
  | "pptx"
  | "xls"
  | "xlsx"
  | "csv"
  | "html"
  | "pdfa";

export type DocumentStorageProvider =
  | "local"
  | "imagekit";

// =====================================
// CONVERSION MODES
// =====================================

export type PdfWordConversionMode =
  | "exact"
  | "flow"
  | "ocr";

export type PowerPointConversionMode =
  | "editable"
  | "visual";

// =====================================
// CONVERSION OPTIONS
// =====================================

export type DocumentImageFormat =
  | "jpg"
  | "jpeg"
  | "png";

export type DocumentPageSize =
  | "A4"
  | "A3"
  | "A5"
  | "Letter"
  | "Legal";

export type DocumentOrientation =
  | "portrait"
  | "landscape";

export type ExcelPdfOrientation =
  | "auto"
  | "portrait"
  | "landscape";

export type ExcelPdfFitMode =
  | "normal"
  | "fit-width"
  | "fit-one-page";

export type DocumentMargin =
  | "default"
  | "none"
  | "small"
  | "large";

// =====================================
// GENERAL DOCUMENT OPTIONS
// =====================================

export interface DocumentConversionOptions {
  pageRange?: {
    from: number;
    to: number;
  };

  imageFormat?: DocumentImageFormat;
  imageDpi?: number;
  quality?: number;

  includeImages?: boolean;
  preserveFormatting?: boolean;
  ocrEnabled?: boolean;

  // PDF <-> Word
  conversionMode?: PdfWordConversionMode;

  // HTML -> PDF
  pageSize?: DocumentPageSize;
  orientation?: DocumentOrientation;
  printBackground?: boolean;
  margin?: DocumentMargin;

  // Excel / CSV -> PDF
  fitMode?: ExcelPdfFitMode;
  selectedSheets?: string[];
  pageSelection?: string;
}

// =====================================
// DOCUMENT UPLOAD INPUT
// =====================================

export interface DocumentUploadInput {
  file: File;
}

// =====================================
// PDF <-> WORD INPUT
// =====================================

export interface PdfWordConversionOptions {
  mode?: PdfWordConversionMode;
  conversionMode?: PdfWordConversionMode;
  preserveFormatting?: boolean;
  ocrEnabled?: boolean;
}

export interface PdfWordConversionInput
  extends DocumentUploadInput {
  conversionType:
    | "pdf-to-word"
    | "word-to-pdf";

  options?: PdfWordConversionOptions;
}

// =====================================
// IMAGE <-> PDF INPUT
// =====================================

export interface PdfImageConversionInput
  extends DocumentUploadInput {
  conversionType:
    | "jpg-to-pdf"
    | "pdf-to-jpg"
    | "pdf-to-png";

  options?: Pick<
    DocumentConversionOptions,
    "imageFormat" | "imageDpi" | "quality"
  >;
}

// =====================================
// POWERPOINT <-> PDF INPUT
// =====================================

export interface PowerPointPdfConversionOptions {
  preserveFormatting?: boolean;

  conversionMode?: PowerPointConversionMode;
}

export interface PowerPointPdfConversionInput
  extends DocumentUploadInput {
  conversionType:
    | "powerpoint-to-pdf"
    | "pdf-to-powerpoint";

  options?: PowerPointPdfConversionOptions;
}

// =====================================
// EXCEL <-> PDF OPTIONS
// =====================================

export interface ExcelToPdfOptions {
  preserveFormatting?: boolean;
  orientation?: ExcelPdfOrientation;
  fitMode?: ExcelPdfFitMode;
  selectedSheets?: string[];
  pageSelection?: string;
}

export interface PdfToExcelOptions {
  preserveFormatting?: boolean;
  ocrEnabled?: boolean;
}

export interface ExcelPdfConversionInput
  extends DocumentUploadInput {
  conversionType:
    | "excel-to-pdf"
    | "pdf-to-excel";

  options?:
    | ExcelToPdfOptions
    | PdfToExcelOptions;
}

// =====================================
// HTML -> PDF INPUT
// =====================================

export interface HtmlPdfConversionInput
  extends DocumentUploadInput {
  options?: Pick<
    DocumentConversionOptions,
    | "pageSize"
    | "orientation"
    | "printBackground"
    | "margin"
  >;
}

// =====================================
// PDF -> WORD CLIENT RESULT
// =====================================

export interface PdfWordClientResult {
  blob: Blob;
  fileName: string;
  pageCount: number;
}

// =====================================
// DOCUMENT FILE
// =====================================

export interface DocumentFile {
  fileId?: string;

  fileName: string;
  fileSize: number;
  mimeType: string;
  format: DocumentFormat;

  storageProvider?: DocumentStorageProvider;
  storageKey?: string;

  url?: string;
  downloadUrl?: string;

  checksum?: string;

  pageCount?: number;
  width?: number;
  height?: number;
}

// =====================================
// DOCUMENT ERROR
// =====================================

export interface DocumentError {
  code?: string;
  message: string;
}

// =====================================
// CONVERSION RESPONSE
// =====================================

export interface DocumentConversionResponse {
  success?: boolean;
  message?: string;

  documentId: string;
  conversionType: DocumentConversionType;
  status: DocumentStatus;

  progress?: number;

  outputFiles?: DocumentFile[];

  downloadUrl?: string | null;
}

// =====================================
// DOCUMENT STATUS RESPONSE
// =====================================

export interface DocumentStatusResponse {
  success?: boolean;
  message?: string;

  documentId: string;
  conversionType?: DocumentConversionType;

  status: DocumentStatus;
  progress?: number;

  error?: DocumentError;

  outputFiles?: DocumentFile[];

  downloadUrl?: string | null;

  createdAt?: string;
  updatedAt?: string;
  completedAt?: string;
}

// =====================================
// DOCUMENT RECORD
// =====================================

export interface DocumentDetails {
  _id: string;

  userId?: string;
  guestId?: string;
  jobId?: string;

  conversionType: DocumentConversionType;

  inputFormat: DocumentFormat;
  outputFormat: DocumentFormat;

  status: DocumentStatus;
  progress?: number;

  inputFiles: DocumentFile[];
  outputFiles: DocumentFile[];

  options?: DocumentConversionOptions &
    PowerPointPdfConversionOptions;

  error?: DocumentError;

  completedAt?: string;
  expiresAt?: string;

  createdAt: string;
  updatedAt: string;
}

// =====================================
// DOCUMENT HISTORY
// =====================================

export interface DocumentHistoryParams {
  page?: number;
  limit?: number;
  status?: DocumentStatus;
  conversionType?: DocumentConversionType;
}

export interface DocumentHistoryResponse {
  success?: boolean;
  message?: string;

  documents: DocumentDetails[];

  total?: number;
  page?: number;
  limit?: number;
  totalPages?: number;
}

// =====================================
// DELETE RESPONSE
// =====================================

export interface DeleteDocumentResponse {
  success?: boolean;
  message?: string;
}

// =====================================
// COMMON API RESPONSE
// =====================================

export interface DocumentApiResponse<T> {
  success?: boolean;
  message?: string;
  data?: T;
}
