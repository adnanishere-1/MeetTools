
/**
 * MeetTools Document Engine
 * Resource Limits & Security Configuration
 *
 * Centralized limits for:
 * - PDF parsing
 * - PDF object processing
 * - Stream decompression
 * - Page rendering
 * - Image processing
 * - Text extraction
 * - PPTX generation
 */

// ======================================================
// INPUT / OUTPUT LIMITS
// ======================================================

export const MAX_INPUT_SIZE = 100 * 1024 * 1024; // 100 MB

export const MAX_OUTPUT_SIZE = 300 * 1024 * 1024; // 300 MB

export const MAX_TEMP_DIRECTORY_SIZE = 500 * 1024 * 1024; // 500 MB

// ======================================================
// PDF DOCUMENT LIMITS
// ======================================================

export const MAX_PDF_PAGES = 200;

export const MIN_PDF_PAGES = 1;

export const MAX_PDF_OBJECTS = 500_000;

export const MAX_PDF_OBJECT_NUMBER = 10_000_000;

export const MAX_PDF_NESTING_DEPTH = 100;

export const MAX_PDF_VERSION_LENGTH = 16;

// ======================================================
// PDF PARSER LIMITS
// ======================================================

export const MAX_TOKEN_LENGTH = 10 * 1024 * 1024; // 10 MB

export const MAX_DICTIONARY_ENTRIES = 100_000;

export const MAX_ARRAY_LENGTH = 1_000_000;

export const MAX_LITERAL_STRING_LENGTH = 50 * 1024 * 1024; // 50 MB

export const MAX_HEX_STRING_LENGTH = 50 * 1024 * 1024; // 50 MB

export const MAX_CONTENT_STREAM_OPERATIONS = 5_000_000;

// ======================================================
// PDF STREAM / DECOMPRESSION LIMITS
// ======================================================

export const MAX_STREAM_SIZE = 100 * 1024 * 1024; // 100 MB

export const MAX_DECOMPRESSED_STREAM_SIZE = 200 * 1024 * 1024; // 200 MB

export const MAX_TOTAL_DECOMPRESSED_SIZE = 500 * 1024 * 1024; // 500 MB

export const MAX_DECOMPRESSION_RATIO = 100;

export const MAX_STREAM_FILTERS = 10;

// ======================================================
// PDF PAGE / GRAPHICS LIMITS
// ======================================================

export const MAX_PAGE_WIDTH = 20_000;

export const MAX_PAGE_HEIGHT = 20_000;

export const MAX_PAGE_AREA = 100_000_000;

export const MAX_GRAPHICS_STATE_DEPTH = 256;

export const MAX_PATH_OPERATIONS = 1_000_000;

export const MAX_GRAPHICS_OPERATIONS = 5_000_000;

// ======================================================
// FONT / TEXT LIMITS
// ======================================================

export const MAX_FONT_COUNT = 10_000;

export const MAX_FONT_FILE_SIZE = 50 * 1024 * 1024; // 50 MB

export const MAX_TEXT_LENGTH = 10_000_000;

export const MAX_GLYPH_COUNT = 10_000_000;

export const MAX_FONT_NAME_LENGTH = 512;

// ======================================================
// IMAGE LIMITS
// ======================================================

export const MAX_IMAGE_WIDTH = 20_000;

export const MAX_IMAGE_HEIGHT = 20_000;

export const MAX_IMAGE_PIXELS = 50_000_000;

export const MAX_IMAGE_COUNT = 10_000;

export const MAX_IMAGE_SIZE = 100 * 1024 * 1024; // 100 MB

export const MAX_IMAGE_DIMENSION = 20_000;

// ======================================================
// RENDERING LIMITS
// ======================================================

export const DEFAULT_RENDER_DPI = 144;

export const MIN_RENDER_DPI = 36;

export const MAX_RENDER_DPI = 300;

export const DEFAULT_RENDER_SCALE = 2;

export const MAX_RENDER_SCALE = 4;

export const MAX_RENDER_WIDTH = 10_000;

export const MAX_RENDER_HEIGHT = 10_000;

export const MAX_RENDER_PIXELS = 50_000_000;

// ======================================================
// POWERPOINT LIMITS
// ======================================================

export const MAX_PPTX_SLIDES = MAX_PDF_PAGES;

export const MAX_PPTX_ELEMENTS_PER_SLIDE = 100_000;

export const MAX_PPTX_TOTAL_ELEMENTS = 1_000_000;

export const MAX_PPTX_TEXT_LENGTH = MAX_TEXT_LENGTH;

export const MAX_PPTX_MEDIA_SIZE = 200 * 1024 * 1024; // 200 MB

export const MAX_PPTX_XML_SIZE = 50 * 1024 * 1024; // 50 MB

// PowerPoint uses English Metric Units (EMU).
export const PPTX_EMU_PER_INCH = 914_400;

export const PPTX_EMU_PER_POINT = 12_700;

export const DEFAULT_PPTX_WIDTH_INCHES = 13.333;

export const DEFAULT_PPTX_HEIGHT_INCHES = 7.5;

// ======================================================
// PROCESSING TIME LIMITS
// ======================================================

export const PROCESS_TIMEOUT = 120_000; // 2 minutes

export const PDF_PARSE_TIMEOUT = 30_000;

export const PDF_RENDER_TIMEOUT = 90_000;

export const PPTX_GENERATION_TIMEOUT = 60_000;

// ======================================================
// MEMORY / BUFFER LIMITS
// ======================================================

export const MAX_BUFFER_SIZE = 300 * 1024 * 1024; // 300 MB

export const MAX_CONCURRENT_PAGE_RENDERING = 2;

export const MAX_CONCURRENT_IMAGE_DECODING = 4;

// ======================================================
// VALIDATION HELPERS
// ======================================================

export function isValidInputSize(size: number): boolean {
  return (
    Number.isSafeInteger(size) &&
    size > 0 &&
    size <= MAX_INPUT_SIZE
  );
}

export function isValidPdfPageCount(count: number): boolean {
  return (
    Number.isSafeInteger(count) &&
    count >= MIN_PDF_PAGES &&
    count <= MAX_PDF_PAGES
  );
}

export function isValidImageDimensions(
  width: number,
  height: number,
): boolean {
  if (
    !Number.isSafeInteger(width) ||
    !Number.isSafeInteger(height) ||
    width <= 0 ||
    height <= 0
  ) {
    return false;
  }

  return (
    width <= MAX_IMAGE_WIDTH &&
    height <= MAX_IMAGE_HEIGHT &&
    width * height <= MAX_IMAGE_PIXELS
  );
}

export function isValidPageDimensions(
  width: number,
  height: number,
): boolean {
  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width <= 0 ||
    height <= 0
  ) {
    return false;
  }

  return (
    width <= MAX_PAGE_WIDTH &&
    height <= MAX_PAGE_HEIGHT &&
    width * height <= MAX_PAGE_AREA
  );
}

export function isValidRenderDpi(dpi: number): boolean {
  return (
    Number.isFinite(dpi) &&
    dpi >= MIN_RENDER_DPI &&
    dpi <= MAX_RENDER_DPI
  );
}

export function isValidRenderScale(scale: number): boolean {
  return (
    Number.isFinite(scale) &&
    scale > 0 &&
    scale <= MAX_RENDER_SCALE
  );
}

export function isValidDecompressionSize(
  compressedSize: number,
  decompressedSize: number,
): boolean {
  if (
    !Number.isSafeInteger(compressedSize) ||
    !Number.isSafeInteger(decompressedSize) ||
    compressedSize <= 0 ||
    decompressedSize < 0
  ) {
    return false;
  }

  if (decompressedSize > MAX_DECOMPRESSED_STREAM_SIZE) {
    return false;
  }

  return (
    decompressedSize / compressedSize <= MAX_DECOMPRESSION_RATIO
  );
}

export function isValidObjectCount(count: number): boolean {
  return (
    Number.isSafeInteger(count) &&
    count >= 0 &&
    count <= MAX_PDF_OBJECTS
  );
}
