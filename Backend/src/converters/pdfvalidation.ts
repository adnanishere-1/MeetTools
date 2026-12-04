
import path from "node:path";

// --------------------------------------------------
// Types
// --------------------------------------------------

export type SupportedConversionType =
  | "pdf-to-word"
  | "word-to-pdf";

export type SupportedWordExtension =
  | ".doc"
  | ".docx";

export interface PdfWordValidationOptions {
  maxFileSizeBytes?: number;

  allowedPdfExtensions?: string[];
  allowedWordExtensions?: string[];

  checkPdfSignature?: boolean;
  checkWordSignature?: boolean;
}

export interface FileValidationInput {
  buffer: Buffer;
  originalName: string;
  mimeType?: string;
}

export interface FileValidationResult {
  valid: true;

  originalName: string;
  extension: string;

  mimeType: string;

  sizeBytes: number;

  detectedFormat: "pdf" | "doc" | "docx";
}

export interface NormalizedValidationOptions {
  maxFileSizeBytes: number;

  allowedPdfExtensions: string[];
  allowedWordExtensions: string[];

  checkPdfSignature: boolean;
  checkWordSignature: boolean;
}

// --------------------------------------------------
// Defaults
// --------------------------------------------------

const DEFAULT_MAX_FILE_SIZE =
  100 * 1024 * 1024;

const DEFAULT_PDF_EXTENSIONS = [
  ".pdf",
];

const DEFAULT_WORD_EXTENSIONS = [
  ".doc",
  ".docx",
];

const PDF_MIME_TYPE =
  "application/pdf";

const DOCX_MIME_TYPE =
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

const DOC_MIME_TYPE =
  "application/msword";

// --------------------------------------------------
// Options
// --------------------------------------------------

function normalizeOptions(
  options: PdfWordValidationOptions = {}
): NormalizedValidationOptions {
  const normalized = {
    maxFileSizeBytes:
      options.maxFileSizeBytes ??
      DEFAULT_MAX_FILE_SIZE,

    allowedPdfExtensions:
      options.allowedPdfExtensions ??
      DEFAULT_PDF_EXTENSIONS,

    allowedWordExtensions:
      options.allowedWordExtensions ??
      DEFAULT_WORD_EXTENSIONS,

    checkPdfSignature:
      options.checkPdfSignature ?? true,

    checkWordSignature:
      options.checkWordSignature ?? true,
  };

  if (
    !Number.isSafeInteger(normalized.maxFileSizeBytes) ||
    normalized.maxFileSizeBytes <= 0
  ) {
    throw new Error(
      "Invalid maximum file size configuration."
    );
  }

  return {
    ...normalized,

    allowedPdfExtensions:
      normalized.allowedPdfExtensions.map(
        (extension) =>
          extension.toLowerCase().startsWith(".")
            ? extension.toLowerCase()
            : `.${extension.toLowerCase()}`
      ),

    allowedWordExtensions:
      normalized.allowedWordExtensions.map(
        (extension) =>
          extension.toLowerCase().startsWith(".")
            ? extension.toLowerCase()
            : `.${extension.toLowerCase()}`
      ),
  };
}

// --------------------------------------------------
// Filename validation
// --------------------------------------------------

function validateOriginalName(
  originalName: string
): string {
  if (
    typeof originalName !== "string" ||
    !originalName.trim()
  ) {
    throw new Error(
      "Original filename is required."
    );
  }

  if (originalName.length > 255) {
    throw new Error(
      "Filename is too long."
    );
  }

  // Only use the filename, never a supplied path.
  const safeName = path.basename(
    originalName.trim().replace(/\\/g, "/")
  );

  if (
    !safeName ||
    safeName === "." ||
    safeName === ".."
  ) {
    throw new Error(
      "Invalid filename."
    );
  }

  if (/[\u0000-\u001F\u007F]/.test(safeName)) {
    throw new Error(
      "Filename contains invalid control characters."
    );
  }

  return safeName;
}

// --------------------------------------------------
// Buffer validation
// --------------------------------------------------

function validateBuffer(
  buffer: Buffer,
  maxFileSizeBytes: number
): void {
  if (!Buffer.isBuffer(buffer)) {
    throw new Error(
      "Uploaded file must be a valid Buffer."
    );
  }

  if (buffer.length === 0) {
    throw new Error(
      "Uploaded file is empty."
    );
  }

  if (buffer.length > maxFileSizeBytes) {
    throw new Error(
      `File exceeds maximum allowed size of ${Math.round(
        maxFileSizeBytes / (1024 * 1024)
      )} MB.`
    );
  }
}

// --------------------------------------------------
// PDF signature validation
// --------------------------------------------------

function hasPdfSignature(
  buffer: Buffer
): boolean {
  if (buffer.length < 5) {
    return false;
  }

  return buffer
    .subarray(0, 5)
    .equals(Buffer.from("%PDF-"));
}

// --------------------------------------------------
// DOCX signature validation
// --------------------------------------------------

function hasZipSignature(
  buffer: Buffer
): boolean {
  if (buffer.length < 4) {
    return false;
  }

  return (
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    (
      buffer[2] === 0x03 ||
      buffer[2] === 0x05 ||
      buffer[2] === 0x07
    ) &&
    (
      buffer[3] === 0x04 ||
      buffer[3] === 0x06 ||
      buffer[3] === 0x08
    )
  );
}

// --------------------------------------------------
// Legacy DOC signature validation
// --------------------------------------------------

function hasLegacyDocSignature(
  buffer: Buffer
): boolean {
  if (buffer.length < 8) {
    return false;
  }

  const signature = Buffer.from([
    0xd0,
    0xcf,
    0x11,
    0xe0,
    0xa1,
    0xb1,
    0x1a,
    0xe1,
  ]);

  return buffer
    .subarray(0, 8)
    .equals(signature);
}

// --------------------------------------------------
// MIME helpers
// --------------------------------------------------

function getExpectedMimeType(
  extension: string
): string {
  switch (extension) {
    case ".pdf":
      return PDF_MIME_TYPE;

    case ".doc":
      return DOC_MIME_TYPE;

    case ".docx":
      return DOCX_MIME_TYPE;

    default:
      return "application/octet-stream";
  }
}

// --------------------------------------------------
// Format validation
// --------------------------------------------------

function validatePdfFormat(
  buffer: Buffer,
  options: NormalizedValidationOptions
): void {
  if (
    options.checkPdfSignature &&
    !hasPdfSignature(buffer)
  ) {
    throw new Error(
      "Invalid PDF file. PDF signature was not found."
    );
  }
}

function validateWordFormat(
  buffer: Buffer,
  extension: string,
  options: NormalizedValidationOptions
): void {
  if (!options.checkWordSignature) {
    return;
  }

  if (
    extension === ".docx" &&
    !hasZipSignature(buffer)
  ) {
    throw new Error(
      "Invalid DOCX file. ZIP container signature was not found."
    );
  }

  if (
    extension === ".doc" &&
    !hasLegacyDocSignature(buffer)
  ) {
    throw new Error(
      "Invalid DOC file. Legacy Office signature was not found."
    );
  }
}

// --------------------------------------------------
// Validate PDF input
// --------------------------------------------------

export function validatePdfInput(
  input: FileValidationInput,
  userOptions: PdfWordValidationOptions = {}
): FileValidationResult {
  const options = normalizeOptions(userOptions);

  const originalName = validateOriginalName(
    input.originalName
  );

  validateBuffer(
    input.buffer,
    options.maxFileSizeBytes
  );

  const extension = path.extname(
    originalName
  ).toLowerCase();

  if (
    !options.allowedPdfExtensions.includes(extension)
  ) {
    throw new Error(
      "Unsupported file type. Please upload a PDF file."
    );
  }

  validatePdfFormat(
    input.buffer,
    options
  );

  return {
    valid: true,

    originalName,
    extension,

    mimeType: PDF_MIME_TYPE,

    sizeBytes: input.buffer.length,

    detectedFormat: "pdf",
  };
}

// --------------------------------------------------
// Validate Word input
// --------------------------------------------------

export function validateWordInput(
  input: FileValidationInput,
  userOptions: PdfWordValidationOptions = {}
): FileValidationResult {
  const options = normalizeOptions(userOptions);

  const originalName = validateOriginalName(
    input.originalName
  );

  validateBuffer(
    input.buffer,
    options.maxFileSizeBytes
  );

  const extension = path.extname(
    originalName
  ).toLowerCase();

  if (
    !options.allowedWordExtensions.includes(extension)
  ) {
    throw new Error(
      "Unsupported file type. Please upload a DOC or DOCX file."
    );
  }

  validateWordFormat(
    input.buffer,
    extension,
    options
  );

  return {
    valid: true,

    originalName,
    extension,

    mimeType: getExpectedMimeType(extension),

    sizeBytes: input.buffer.length,

    detectedFormat:
      extension === ".doc"
        ? "doc"
        : "docx",
  };
}

// --------------------------------------------------
// Validate conversion input
// --------------------------------------------------

export function validateConversionInput(
  input: FileValidationInput,
  conversionType: SupportedConversionType,
  userOptions: PdfWordValidationOptions = {}
): FileValidationResult {
  switch (conversionType) {
    case "pdf-to-word":
      return validatePdfInput(
        input,
        userOptions
      );

    case "word-to-pdf":
      return validateWordInput(
        input,
        userOptions
      );

    default:
      throw new Error(
        "Unsupported conversion type."
      );
  }
}

// --------------------------------------------------
// Detect file format from extension and signature
// --------------------------------------------------

export function detectDocumentFormat(
  buffer: Buffer
): "pdf" | "doc" | "docx" | "unknown" {
  if (!Buffer.isBuffer(buffer) || buffer.length < 4) {
    return "unknown";
  }

  if (hasPdfSignature(buffer)) {
    return "pdf";
  }

  if (hasLegacyDocSignature(buffer)) {
    return "doc";
  }

  if (hasZipSignature(buffer)) {
    return "docx";
  }

  return "unknown";
}
