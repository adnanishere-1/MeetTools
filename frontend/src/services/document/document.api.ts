
import axios, {
  type AxiosError,
  type AxiosInstance,
  type AxiosRequestConfig,
} from "axios";

// =====================================
// API CONFIGURATION
// =====================================

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ||
  "http://localhost:5000/api/v1";

const documentClient: AxiosInstance = axios.create({
  baseURL: `${API_BASE_URL}/documents`,
  withCredentials: true,
  timeout: 60_000,
  headers: {
    Accept: "application/json",
  },
});

// =====================================
// TYPES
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

export type PdfWordConversionMode =
  | "exact"
  | "flow"
  | "ocr";

export type PowerPointConversionMode =
  | "editable"
  | "visual";

export type ExcelPdfOrientation =
  | "auto"
  | "portrait"
  | "landscape";

export type ExcelPdfFitMode =
  | "normal"
  | "fit-width"
  | "fit-one-page";

// =====================================
// DOCUMENT OPTIONS
// =====================================

export interface DocumentConversionOptions {
  preserveFormatting?: boolean;
  ocrEnabled?: boolean;

  imageFormat?: "jpg" | "jpeg" | "png";
  imageDpi?: number;
  quality?: number;

  pageRange?: {
    from: number;
    to: number;
  };

  pageSize?: "A4" | "A3" | "A5" | "Letter" | "Legal";

  orientation?: ExcelPdfOrientation | "portrait" | "landscape";

  printBackground?: boolean;

  margin?: "default" | "none" | "small" | "large";

  fitMode?: ExcelPdfFitMode;
  selectedSheets?: string[];
  pageSelection?: string;
}

export interface PdfWordConversionOptions {
  preserveFormatting?: boolean;
  ocrEnabled?: boolean;
  conversionMode?: PdfWordConversionMode;
}

export interface PowerPointPdfConversionOptions {
  preserveFormatting?: boolean;
  conversionMode?: PowerPointConversionMode;
}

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
// STATUS RESPONSE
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
// DOCUMENT DETAILS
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
  progress: number;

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
// API ERROR
// =====================================

export class DocumentApiError extends Error {
  statusCode?: number;
  code?: string;
  details?: unknown;

  constructor(
    message: string,
    statusCode?: number,
    code?: string,
    details?: unknown
  ) {
    super(message);

    this.name = "DocumentApiError";
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;

    Object.setPrototypeOf(
      this,
      DocumentApiError.prototype
    );
  }
}

// =====================================
// ERROR HANDLING
// =====================================

const handleDocumentError = (error: unknown): never => {
  if (axios.isAxiosError(error)) {
    const axiosError =
      error as AxiosError<{
        message?: string;
        error?: {
          message?: string;
          code?: string;
        };
        code?: string;
      }>;

    const responseData = axiosError.response?.data;

    const message =
      responseData?.message ||
      responseData?.error?.message ||
      axiosError.message ||
      "Document request failed.";

    throw new DocumentApiError(
      message,
      axiosError.response?.status,
      responseData?.error?.code ||
        responseData?.code,
      responseData
    );
  }

  throw new DocumentApiError(
    error instanceof Error
      ? error.message
      : "Something went wrong."
  );
};

// =====================================
// REQUEST HELPER
// =====================================

const request = async <T>(
  config: AxiosRequestConfig
): Promise<T> => {
  try {
    const response =
      await documentClient.request<T>(config);

    return response.data;
  } catch (error) {
    return handleDocumentError(error);
  }
};

// =====================================
// RESPONSE NORMALIZATION
// =====================================

type ApiEnvelope<T> = {
  success?: boolean;
  message?: string;
  data?: T;
} & Partial<T>;

const unwrapResponse = <T>(
  response: ApiEnvelope<T>
): T => {
  if (
    response.data &&
    typeof response.data === "object"
  ) {
    return {
      ...response,
      ...response.data,
    } as T;
  }

  return response as T;
};

const normalizeDocumentFile = (
  file: DocumentFile,
  fallbackUrl?: string | null
): DocumentFile => {
  const url =
    file.url ||
    file.downloadUrl ||
    fallbackUrl ||
    undefined;

  return {
    ...file,
    url,
    downloadUrl: file.downloadUrl || url,
  };
};

const normalizeOutputFiles = (
  files?: DocumentFile[] | null,
  fallbackUrl?: string | null
): DocumentFile[] => {
  if (!Array.isArray(files)) return [];

  return files.map((file) =>
    normalizeDocumentFile(file, fallbackUrl)
  );
};

const normalizeConversionResponse = (
  rawResponse: ApiEnvelope<DocumentConversionResponse>
): DocumentConversionResponse => {
  const response = unwrapResponse(rawResponse);

  return {
    ...response,
    outputFiles: normalizeOutputFiles(
      response.outputFiles,
      response.downloadUrl
    ),
  };
};

const normalizeStatusResponse = (
  rawResponse: ApiEnvelope<DocumentStatusResponse>,
  documentId: string
): DocumentStatusResponse => {
  const response = unwrapResponse(rawResponse);

  const outputFiles = normalizeOutputFiles(
    response.outputFiles,
    response.downloadUrl
  );

  const downloadUrl =
    response.downloadUrl ||
    outputFiles.find((file) => file.url)?.url ||
    null;

  return {
    ...response,
    documentId: response.documentId || documentId,
    outputFiles: normalizeOutputFiles(
      outputFiles,
      downloadUrl
    ),
    downloadUrl,
  };
};

// =====================================
// FORM DATA BUILDER
// =====================================

const buildConversionFormData = <
  TOptions extends object
>(
  file: File,
  conversionType: DocumentConversionType,
  options: TOptions = {} as TOptions,
  includeConversionType = true
): FormData => {
  if (
    typeof File === "undefined" ||
    !(file instanceof File)
  ) {
    throw new DocumentApiError(
      "Please select a valid file."
    );
  }

  if (file.size <= 0) {
    throw new DocumentApiError(
      "Empty files are not allowed."
    );
  }

  const formData = new FormData();

  formData.append("file", file);

  if (includeConversionType) {
    formData.append("conversionType", conversionType);
  }

  Object.entries(options).forEach(([key, value]) => {
    if (value === undefined || value === null) return;

    const serializedValue =
      Array.isArray(value) || typeof value === "object"
        ? JSON.stringify(value)
        : String(value);

    formData.append(key, serializedValue);
  });

  return formData;
};

// =====================================
// COMMON CONVERSION
// =====================================

const submitConversion = async <
  TOptions extends object
>(
  endpoint: string,
  file: File,
  conversionType: DocumentConversionType,
  options: TOptions = {} as TOptions,
  includeConversionType = true
): Promise<DocumentConversionResponse> => {
  const formData = buildConversionFormData(
    file,
    conversionType,
    options,
    includeConversionType
  );

  const response =
    await request<ApiEnvelope<DocumentConversionResponse>>({
      method: "POST",
      url: endpoint,
      data: formData,
      headers: {
        Accept: "application/json",
      },
    });

  return normalizeConversionResponse(response);
};

// =====================================
// COMMON STATUS
// =====================================

const getConversionStatus = async (
  endpoint: string,
  documentId: string
): Promise<DocumentStatusResponse> => {
  if (!documentId?.trim()) {
    throw new DocumentApiError(
      "Document ID is required."
    );
  }

  const response =
    await request<ApiEnvelope<DocumentStatusResponse>>({
      method: "GET",
      url: `${endpoint}/${encodeURIComponent(documentId)}/status`,
    });

  return normalizeStatusResponse(response, documentId);
};

// =====================================
// PDF <-> WORD
// =====================================

export const submitPdfWordConversion = (
  file: File,
  conversionType: "pdf-to-word" | "word-to-pdf",
  options: PdfWordConversionOptions = {}
) =>
  submitConversion(
    "/pdf-word/convert",
    file,
    conversionType,
    options
  );

// =====================================
// PDF / WORD STATUS
// =====================================

export const getPdfWordConversionStatus = (
  documentId: string
) =>
  getConversionStatus("/pdf-word", documentId);

// =====================================
// JPG / PNG <-> PDF
// =====================================

export const submitPdfImageConversion = (
  file: File,
  conversionType: "jpg-to-pdf" | "pdf-to-jpg" | "pdf-to-png",
  options: Pick<
    DocumentConversionOptions,
    "imageFormat" | "imageDpi" | "quality"
  > = {}
) =>
  submitConversion(
    "/jpg-pdf/convert",
    file,
    conversionType,
    options
  );

// =====================================
// JPG / PNG STATUS
// =====================================

export const getPdfImageConversionStatus = async (
  documentId: string
): Promise<DocumentStatusResponse> => {
  return getConversionStatus("/jpg-pdf", documentId);
};

// =====================================
// POWERPOINT <-> PDF
// =====================================

export const submitPowerPointPdfConversion = (
  file: File,
  conversionType:
    | "powerpoint-to-pdf"
    | "pdf-to-powerpoint",
  options: PowerPointPdfConversionOptions = {}
): Promise<DocumentConversionResponse> => {
  const normalizedOptions: PowerPointPdfConversionOptions =
    conversionType === "pdf-to-powerpoint"
      ? {
          preserveFormatting: true,
          conversionMode: "editable",
          ...options,
        }
      : { ...options };

  return submitConversion(
    "/powerpoint-pdf/convert",
    file,
    conversionType,
    normalizedOptions
  );
};

export const getPowerPointPdfConversionStatus = (
  documentId: string
): Promise<DocumentStatusResponse> =>
  getConversionStatus("/powerpoint-pdf", documentId);

// =====================================
// EXCEL <-> PDF
// =====================================

export const submitExcelPdfConversion = (
  file: File,
  conversionType: "excel-to-pdf" | "pdf-to-excel",
  options: ExcelToPdfOptions | PdfToExcelOptions = {}
): Promise<DocumentConversionResponse> =>
  submitConversion(
    "/excel-pdf/convert",
    file,
    conversionType,
    options
  );

export const getExcelPdfConversionStatus = (
  documentId: string
) =>
  getConversionStatus("/excel-pdf", documentId);

// =====================================
// HTML -> PDF
// =====================================

export const submitHtmlPdfConversion = (
  file: File,
  options: Pick<
    DocumentConversionOptions,
    "pageSize" | "orientation" | "printBackground" | "margin"
  > = {}
) =>
  submitConversion(
    "/html-pdf/convert",
    file,
    "html-to-pdf",
    options,
    false
  );

export const getHtmlPdfConversionStatus = (
  documentId: string
) =>
  getConversionStatus("/html-pdf", documentId);

// =====================================
// DOCUMENT HISTORY
// =====================================

export const getDocuments = (
  params: DocumentHistoryParams = {}
) =>
  request<DocumentHistoryResponse>({
    method: "GET",
    url: "/",
    params,
  });

// =====================================
// DOCUMENT DETAILS
// =====================================

export const getDocumentById = (
  documentId: string
) => {
  if (!documentId?.trim()) {
    throw new DocumentApiError("Document ID is required.");
  }

  return request<DocumentDetails>({
    method: "GET",
    url: `/${encodeURIComponent(documentId)}`,
  });
};

// =====================================
// DOCUMENT STATUS
// =====================================

export const getDocumentStatus = (
  documentId: string
) => {
  if (!documentId?.trim()) {
    throw new DocumentApiError("Document ID is required.");
  }

  return request<DocumentStatusResponse>({
    method: "GET",
    url: `/${encodeURIComponent(documentId)}/status`,
  });
};

// =====================================
// DELETE DOCUMENT
// =====================================

export const deleteDocument = (
  documentId: string
) => {
  if (!documentId?.trim()) {
    throw new DocumentApiError("Document ID is required.");
  }

  return request<{
    success?: boolean;
    message?: string;
  }>({
    method: "DELETE",
    url: `/${encodeURIComponent(documentId)}`,
  });
};

// =====================================
// DEFAULT EXPORT
// =====================================

const documentApi = {
  submitPdfWordConversion,
  getPdfWordConversionStatus,

  submitPdfImageConversion,
  getPdfImageConversionStatus,

  submitPowerPointPdfConversion,
  getPowerPointPdfConversionStatus,

  submitExcelPdfConversion,
  getExcelPdfConversionStatus,

  submitHtmlPdfConversion,
  getHtmlPdfConversionStatus,

  getDocuments,
  getDocumentById,
  getDocumentStatus,
  deleteDocument,
};

export default documentApi;
