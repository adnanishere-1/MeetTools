
/**
 * MeetTools Document Engine
 * Shared Error Classes
 *
 * Centralized error handling for:
 * - PDF parsing
 * - PDF object resolution
 * - PDF stream decoding
 * - PDF rendering
 * - Font and image processing
 * - PowerPoint generation
 * - Document conversion
 */

// ======================================================
// ERROR CODES
// ======================================================

export const DocumentErrorCode = {
  INVALID_INPUT: "INVALID_INPUT",
  INPUT_NOT_FOUND: "INPUT_NOT_FOUND",
  INPUT_TOO_LARGE: "INPUT_TOO_LARGE",
  OUTPUT_DIRECTORY_ERROR: "OUTPUT_DIRECTORY_ERROR",

  INVALID_PDF: "INVALID_PDF",
  UNSUPPORTED_PDF_VERSION: "UNSUPPORTED_PDF_VERSION",
  ENCRYPTED_PDF: "ENCRYPTED_PDF",
  CORRUPTED_PDF: "CORRUPTED_PDF",

  PDF_XREF_ERROR: "PDF_XREF_ERROR",
  PDF_OBJECT_ERROR: "PDF_OBJECT_ERROR",
  PDF_STREAM_ERROR: "PDF_STREAM_ERROR",
  PDF_DECOMPRESSION_ERROR: "PDF_DECOMPRESSION_ERROR",

  PDF_PAGE_ERROR: "PDF_PAGE_ERROR",
  PDF_PAGE_LIMIT_EXCEEDED: "PDF_PAGE_LIMIT_EXCEEDED",

  PDF_FONT_ERROR: "PDF_FONT_ERROR",
  PDF_IMAGE_ERROR: "PDF_IMAGE_ERROR",
  PDF_CONTENT_ERROR: "PDF_CONTENT_ERROR",
  PDF_GRAPHICS_ERROR: "PDF_GRAPHICS_ERROR",

  UNSUPPORTED_PDF_FEATURE: "UNSUPPORTED_PDF_FEATURE",

  RENDER_ERROR: "RENDER_ERROR",
  IMAGE_LIMIT_EXCEEDED: "IMAGE_LIMIT_EXCEEDED",

  PPTX_GENERATION_ERROR: "PPTX_GENERATION_ERROR",
  PPTX_XML_ERROR: "PPTX_XML_ERROR",
  PPTX_RELATIONSHIP_ERROR: "PPTX_RELATIONSHIP_ERROR",
  PPTX_MEDIA_ERROR: "PPTX_MEDIA_ERROR",
  PPTX_ZIP_ERROR: "PPTX_ZIP_ERROR",

  CONVERSION_ERROR: "CONVERSION_ERROR",
  CONVERSION_TIMEOUT: "CONVERSION_TIMEOUT",

  RESOURCE_LIMIT_EXCEEDED: "RESOURCE_LIMIT_EXCEEDED",

  INTERNAL_ERROR: "INTERNAL_ERROR",
} as const;

export type DocumentErrorCode =
  (typeof DocumentErrorCode)[keyof typeof DocumentErrorCode];

// ======================================================
// BASE DOCUMENT ENGINE ERROR
// ======================================================

export class DocumentEngineError extends Error {
  public readonly code: DocumentErrorCode;

  public readonly statusCode: number;

  public readonly details?: unknown;

  public readonly originalError?: Error;

  constructor(
    message: string,
    code: DocumentErrorCode = DocumentErrorCode.INTERNAL_ERROR,
    options?: {
      statusCode?: number;
      details?: unknown;
      cause?: Error;
    },
  ) {
    super(message);

    this.name = "DocumentEngineError";
    this.code = code;
    this.statusCode = options?.statusCode ?? 500;
    this.details = options?.details;
    this.originalError = options?.cause;

    if (options?.cause) {
      this.cause = options.cause;
    }

    Object.setPrototypeOf(this, new.target.prototype);
  }
}

// ======================================================
// PDF PARSING ERROR
// ======================================================

export class PdfParseError extends DocumentEngineError {
  public readonly offset?: number;

  public readonly objectNumber?: number;

  constructor(
    message: string,
    options?: {
      code?: DocumentErrorCode;
      offset?: number;
      objectNumber?: number;
      details?: unknown;
      cause?: Error;
    },
  ) {
    super(
      message,
      options?.code ?? DocumentErrorCode.INVALID_PDF,
      {
        statusCode: 422,
        details: options?.details,
        cause: options?.cause,
      },
    );

    this.name = "PdfParseError";
    this.offset = options?.offset;
    this.objectNumber = options?.objectNumber;

    Object.setPrototypeOf(this, new.target.prototype);
  }
}

// ======================================================
// PDF STREAM ERROR
// ======================================================

export class PdfStreamError extends DocumentEngineError {
  public readonly objectNumber?: number;

  public readonly filter?: string;

  constructor(
    message: string,
    options?: {
      objectNumber?: number;
      filter?: string;
      details?: unknown;
      cause?: Error;
    },
  ) {
    super(
      message,
      DocumentErrorCode.PDF_STREAM_ERROR,
      {
        statusCode: 422,
        details: options?.details,
        cause: options?.cause,
      },
    );

    this.name = "PdfStreamError";
    this.objectNumber = options?.objectNumber;
    this.filter = options?.filter;

    Object.setPrototypeOf(this, new.target.prototype);
  }
}

// ======================================================
// UNSUPPORTED PDF FEATURE ERROR
// ======================================================

export class UnsupportedPdfFeatureError extends DocumentEngineError {
  public readonly feature: string;

  constructor(
    feature: string,
    message?: string,
  ) {
    super(
      message ?? `Unsupported PDF feature: ${feature}`,
      DocumentErrorCode.UNSUPPORTED_PDF_FEATURE,
      {
        statusCode: 422,
        details: { feature },
      },
    );

    this.name = "UnsupportedPdfFeatureError";
    this.feature = feature;

    Object.setPrototypeOf(this, new.target.prototype);
  }
}

// ======================================================
// PDF RENDERING ERROR
// ======================================================

export class PdfRenderError extends DocumentEngineError {
  public readonly pageNumber?: number;

  constructor(
    message: string,
    options?: {
      pageNumber?: number;
      details?: unknown;
      cause?: Error;
    },
  ) {
    super(
      message,
      DocumentErrorCode.RENDER_ERROR,
      {
        statusCode: 422,
        details: options?.details,
        cause: options?.cause,
      },
    );

    this.name = "PdfRenderError";
    this.pageNumber = options?.pageNumber;

    Object.setPrototypeOf(this, new.target.prototype);
  }
}

// ======================================================
// POWERPOINT GENERATION ERROR
// ======================================================

export class PptxGenerationError extends DocumentEngineError {
  public readonly slideNumber?: number;

  constructor(
    message: string,
    options?: {
      slideNumber?: number;
      code?: DocumentErrorCode;
      details?: unknown;
      cause?: Error;
    },
  ) {
    super(
      message,
      options?.code ?? DocumentErrorCode.PPTX_GENERATION_ERROR,
      {
        statusCode: 500,
        details: options?.details,
        cause: options?.cause,
      },
    );

    this.name = "PptxGenerationError";
    this.slideNumber = options?.slideNumber;

    Object.setPrototypeOf(this, new.target.prototype);
  }
}

// ======================================================
// RESOURCE LIMIT ERROR
// ======================================================

export class DocumentResourceLimitError extends DocumentEngineError {
  public readonly resource: string;

  public readonly limit: number;

  public readonly actual: number;

  constructor(
    resource: string,
    limit: number,
    actual: number,
  ) {
    super(
      `${resource} limit exceeded. Maximum: ${limit}, received: ${actual}.`,
      DocumentErrorCode.RESOURCE_LIMIT_EXCEEDED,
      {
        statusCode: 413,
        details: {
          resource,
          limit,
          actual,
        },
      },
    );

    this.name = "DocumentResourceLimitError";
    this.resource = resource;
    this.limit = limit;
    this.actual = actual;

    Object.setPrototypeOf(this, new.target.prototype);
  }
}

// ======================================================
// ERROR HELPERS
// ======================================================

export function isDocumentEngineError(
  error: unknown,
): error is DocumentEngineError {
  return error instanceof DocumentEngineError;
}

export function normalizeDocumentError(
  error: unknown,
): DocumentEngineError {
  if (error instanceof DocumentEngineError) {
    return error;
  }

  if (error instanceof Error) {
    return new DocumentEngineError(
      error.message,
      DocumentErrorCode.INTERNAL_ERROR,
      {
        cause: error,
      },
    );
  }

  return new DocumentEngineError(
    "An unknown document processing error occurred.",
    DocumentErrorCode.INTERNAL_ERROR,
    {
      details: error,
    },
  );
}
