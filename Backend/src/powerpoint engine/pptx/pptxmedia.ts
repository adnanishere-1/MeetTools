
/**
 * MeetTools PowerPoint Engine
 * PPTX Media Manager
 *
 * Responsibilities:
 * - Manage embedded image assets
 * - Detect supported image formats
 * - Validate image signatures
 * - Generate unique media filenames
 * - Deduplicate identical image data
 * - Prepare media files for PPTX ZIP packaging
 * - Generate relationship targets
 *
 * Supported formats:
 * - PNG
 * - JPEG
 * - GIF
 *
 * No external image or ZIP library required.
 */

import { createHash } from "node:crypto";

// ======================================================
// TYPES
// ======================================================

export type PptxMediaFormat =
  | "png"
  | "jpg"
  | "gif";

export type PptxMediaInputFormat =
  | PptxMediaFormat
  | "jpeg";

export interface PptxMediaAsset {
  id: string;
  filename: string;
  path: string;
  format: PptxMediaFormat;
  mimeType: string;
  data: Uint8Array;
  size: number;
  hash: string;
  width?: number;
  height?: number;
}

export interface PptxMediaInput {
  data: Uint8Array;
  format?: PptxMediaInputFormat;
  filename?: string;
  width?: number;
  height?: number;
  deduplicate?: boolean;
}

export interface PptxMediaManagerOptions {
  folder?: string;
  filenamePrefix?: string;
  deduplicate?: boolean;
  maxAssetSize?: number;
  maxTotalSize?: number;
  maxAssets?: number;
}

export interface PptxMediaResult {
  asset: PptxMediaAsset;
  added: boolean;
}

export interface PptxMediaSummary {
  assetCount: number;
  totalSize: number;
  formats: Record<PptxMediaFormat, number>;
}

// ======================================================
// CONSTANTS
// ======================================================

export const PPTX_MEDIA_FOLDER = "ppt/media";

export const PPTX_MEDIA_MIME_TYPES: Record<
  PptxMediaFormat,
  string
> = {
  png: "image/png",
  jpg: "image/jpeg",
  gif: "image/gif",
};

export const PPTX_MEDIA_DEFAULT_MAX_ASSET_SIZE =
  100 * 1024 * 1024;

export const PPTX_MEDIA_DEFAULT_MAX_TOTAL_SIZE =
  500 * 1024 * 1024;

export const PPTX_MEDIA_DEFAULT_MAX_ASSETS = 2000;

// ======================================================
// ERRORS
// ======================================================

export class PptxMediaError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PptxMediaError";
  }
}

export class UnsupportedPptxMediaError extends PptxMediaError {
  constructor(format: string) {
    super(`Unsupported PowerPoint media format: ${format}`);
    this.name = "UnsupportedPptxMediaError";
  }
}

export class InvalidPptxMediaError extends PptxMediaError {
  constructor(message: string) {
    super(message);
    this.name = "InvalidPptxMediaError";
  }
}

export class PptxMediaLimitError extends PptxMediaError {
  constructor(message: string) {
    super(message);
    this.name = "PptxMediaLimitError";
  }
}

// ======================================================
// BYTE HELPERS
// ======================================================

function asBytes(data: Uint8Array): Uint8Array {
  if (!(data instanceof Uint8Array)) {
    throw new InvalidPptxMediaError(
      "Media data must be a Uint8Array."
    );
  }

  return Uint8Array.from(data);
}

function readAscii(
  data: Uint8Array,
  offset: number,
  length: number
): string {
  let result = "";

  for (
    let index = offset;
    index < offset + length;
    index++
  ) {
    result += String.fromCharCode(data[index] ?? 0);
  }

  return result;
}

function readUint32BE(
  data: Uint8Array,
  offset: number
): number {
  return (
    ((data[offset] ?? 0) << 24) |
    ((data[offset + 1] ?? 0) << 16) |
    ((data[offset + 2] ?? 0) << 8) |
    (data[offset + 3] ?? 0)
  ) >>> 0;
}

function readUint16LE(
  data: Uint8Array,
  offset: number
): number {
  return (
    (data[offset] ?? 0) |
    ((data[offset + 1] ?? 0) << 8)
  );
}

// ======================================================
// FORMAT NORMALIZATION
// ======================================================

export function normalizePptxMediaFormat(
  format: string
): PptxMediaFormat {
  const normalized = format
    .trim()
    .toLowerCase()
    .replace(/^\./, "");

  if (normalized === "jpeg") {
    return "jpg";
  }

  if (
    normalized === "png" ||
    normalized === "jpg" ||
    normalized === "gif"
  ) {
    return normalized;
  }

  throw new UnsupportedPptxMediaError(format);
}

// ======================================================
// IMAGE SIGNATURE DETECTION
// ======================================================

export function detectPptxMediaFormat(
  data: Uint8Array
): PptxMediaFormat {
  if (data.length < 3) {
    throw new InvalidPptxMediaError(
      "Image data is too small."
    );
  }

  // PNG signature:
  // 89 50 4E 47 0D 0A 1A 0A

  if (
    data.length >= 8 &&
    data[0] === 0x89 &&
    data[1] === 0x50 &&
    data[2] === 0x4e &&
    data[3] === 0x47 &&
    data[4] === 0x0d &&
    data[5] === 0x0a &&
    data[6] === 0x1a &&
    data[7] === 0x0a
  ) {
    return "png";
  }

  // JPEG signature:
  // FF D8 FF

  if (
    data[0] === 0xff &&
    data[1] === 0xd8 &&
    data[2] === 0xff
  ) {
    return "jpg";
  }

  // GIF signature:
  // GIF87a / GIF89a

  if (data.length >= 6) {
    const signature = readAscii(data, 0, 6);

    if (
      signature === "GIF87a" ||
      signature === "GIF89a"
    ) {
      return "gif";
    }
  }

  throw new UnsupportedPptxMediaError(
    "Unknown image signature. Supported formats: PNG, JPEG and GIF."
  );
}

// ======================================================
// IMAGE DIMENSIONS
// ======================================================

export interface PptxMediaDimensions {
  width: number;
  height: number;
}

export function readPngDimensions(
  data: Uint8Array
): PptxMediaDimensions {
  if (
    data.length < 24 ||
    readAscii(data, 12, 4) !== "IHDR"
  ) {
    throw new InvalidPptxMediaError(
      "Invalid PNG image header."
    );
  }

  const width = readUint32BE(data, 16);
  const height = readUint32BE(data, 20);

  validateDimensions(width, height);

  return { width, height };
}

export function readGifDimensions(
  data: Uint8Array
): PptxMediaDimensions {
  if (data.length < 10) {
    throw new InvalidPptxMediaError(
      "Invalid GIF image header."
    );
  }

  const width = readUint16LE(data, 6);
  const height = readUint16LE(data, 8);

  validateDimensions(width, height);

  return { width, height };
}

export function readJpegDimensions(
  data: Uint8Array
): PptxMediaDimensions {
  if (
    data.length < 4 ||
    data[0] !== 0xff ||
    data[1] !== 0xd8
  ) {
    throw new InvalidPptxMediaError(
      "Invalid JPEG image header."
    );
  }

  let offset = 2;

  const sofMarkers = new Set([
    0xc0, 0xc1, 0xc2, 0xc3,
    0xc5, 0xc6, 0xc7,
    0xc9, 0xca, 0xcb,
    0xcd, 0xce, 0xcf,
  ]);

  while (offset + 3 < data.length) {
    if (data[offset] !== 0xff) {
      offset++;
      continue;
    }

    while (
      offset < data.length &&
      data[offset] === 0xff
    ) {
      offset++;
    }

    if (offset >= data.length) {
      break;
    }

    const marker = data[offset++];

    // Standalone markers have no length field.
    if (
      marker === 0x01 ||
      (marker >= 0xd0 && marker <= 0xd7) ||
      marker === 0xd8 ||
      marker === 0xd9
    ) {
      continue;
    }

    if (offset + 2 > data.length) {
      break;
    }

    const segmentLength =
      (data[offset] << 8) |
      data[offset + 1];

    if (
      segmentLength < 2 ||
      offset + segmentLength > data.length
    ) {
      throw new InvalidPptxMediaError(
        "Invalid JPEG segment length."
      );
    }

    if (sofMarkers.has(marker)) {
      if (segmentLength < 7) {
        throw new InvalidPptxMediaError(
          "Invalid JPEG frame header."
        );
      }

      const height =
        (data[offset + 3] << 8) |
        data[offset + 4];

      const width =
        (data[offset + 5] << 8) |
        data[offset + 6];

      validateDimensions(width, height);

      return { width, height };
    }

    offset += segmentLength;
  }

  throw new InvalidPptxMediaError(
    "JPEG dimensions could not be determined."
  );
}

export function readPptxMediaDimensions(
  data: Uint8Array,
  format: PptxMediaFormat
): PptxMediaDimensions {
  switch (format) {
    case "png":
      return readPngDimensions(data);

    case "jpg":
      return readJpegDimensions(data);

    case "gif":
      return readGifDimensions(data);

    default:
      throw new UnsupportedPptxMediaError(format);
  }
}

function validateDimensions(
  width: number,
  height: number
): void {
  if (
    !Number.isSafeInteger(width) ||
    !Number.isSafeInteger(height) ||
    width <= 0 ||
    height <= 0 ||
    width > 100000 ||
    height > 100000
  ) {
    throw new InvalidPptxMediaError(
      `Invalid image dimensions: ${width}x${height}`
    );
  }
}

// ======================================================
// IMAGE VALIDATION
// ======================================================

export function validatePptxMedia(
  data: Uint8Array,
  expectedFormat?: PptxMediaInputFormat
): PptxMediaFormat {
  if (data.length === 0) {
    throw new InvalidPptxMediaError(
      "Image data cannot be empty."
    );
  }

  const detected = detectPptxMediaFormat(data);

  if (expectedFormat) {
    const expected =
      normalizePptxMediaFormat(expectedFormat);

    if (detected !== expected) {
      throw new InvalidPptxMediaError(
        `Image format mismatch. Expected ${expected}, detected ${detected}.`
      );
    }
  }

  readPptxMediaDimensions(data, detected);

  return detected;
}

// ======================================================
// HASHING
// ======================================================

export function createPptxMediaHash(
  data: Uint8Array
): string {
  return createHash("sha256")
    .update(data)
    .digest("hex");
}

// ======================================================
// FILENAME HELPERS
// ======================================================

function sanitizeFilename(value: string): string {
  const sanitized = value
    .replace(/\\/g, "/")
    .split("/")
    .pop()
    ?.replace(/[^a-zA-Z0-9_-]/g, "_")
    .replace(/^_+|_+$/g, "");

  return sanitized || "image";
}

export function createPptxMediaFilename(
  index: number,
  format: PptxMediaFormat,
  prefix = "image"
): string {
  if (!Number.isInteger(index) || index < 1) {
    throw new InvalidPptxMediaError(
      "Media index must be a positive integer."
    );
  }

  const safePrefix = sanitizeFilename(prefix);

  return `${safePrefix}${index}.${format}`;
}

// ======================================================
// PATH HELPERS
// ======================================================

function normalizeMediaFolder(folder: string): string {
  const normalized = folder
    .replace(/\\/g, "/")
    .replace(/^\/+|\/+$/g, "");

  if (
    !normalized ||
    normalized.split("/").some(
      (part) => part === "." || part === ".."
    )
  ) {
    throw new InvalidPptxMediaError(
      `Invalid media folder: ${folder}`
    );
  }

  return normalized;
}

export function createPptxMediaPath(
  filename: string,
  folder = PPTX_MEDIA_FOLDER
): string {
  const safeFilename = sanitizeFilename(
    filename.replace(/\.[^.]+$/, "")
  );

  const extension = filename
    .split(".")
    .pop()
    ?.toLowerCase();

  if (
    extension !== "png" &&
    extension !== "jpg" &&
    extension !== "gif"
  ) {
    throw new UnsupportedPptxMediaError(
      extension ?? "unknown"
    );
  }

  return `${normalizeMediaFolder(folder)}/${safeFilename}.${extension}`;
}

export function createPptxMediaRelationshipTarget(
  filename: string
): string {
  const safeFilename = sanitizeFilename(
    filename.replace(/\.[^.]+$/, "")
  );

  const extension = filename
    .split(".")
    .pop()
    ?.toLowerCase();

  if (
    extension !== "png" &&
    extension !== "jpg" &&
    extension !== "gif"
  ) {
    throw new UnsupportedPptxMediaError(
      extension ?? "unknown"
    );
  }

  return `../media/${safeFilename}.${extension}`;
}

// ======================================================
// MEDIA MANAGER
// ======================================================

export class PptxMediaManager {
  private readonly assets = new Map<
    string,
    PptxMediaAsset
  >();

  private readonly hashIndex = new Map<
    string,
    string
  >();

  private readonly options: Required<
    PptxMediaManagerOptions
  >;

  private totalSize = 0;

  constructor(
    options: PptxMediaManagerOptions = {}
  ) {
    this.options = {
      folder: normalizeMediaFolder(
        options.folder ?? PPTX_MEDIA_FOLDER
      ),
      filenamePrefix:
        options.filenamePrefix ?? "image",
      deduplicate:
        options.deduplicate ?? true,
      maxAssetSize:
        options.maxAssetSize ??
        PPTX_MEDIA_DEFAULT_MAX_ASSET_SIZE,
      maxTotalSize:
        options.maxTotalSize ??
        PPTX_MEDIA_DEFAULT_MAX_TOTAL_SIZE,
      maxAssets:
        options.maxAssets ??
        PPTX_MEDIA_DEFAULT_MAX_ASSETS,
    };

    this.validateOptions();
  }

  private validateOptions(): void {
    if (
      !Number.isSafeInteger(this.options.maxAssetSize) ||
      this.options.maxAssetSize <= 0
    ) {
      throw new InvalidPptxMediaError(
        "maxAssetSize must be a positive safe integer."
      );
    }

    if (
      !Number.isSafeInteger(this.options.maxTotalSize) ||
      this.options.maxTotalSize <= 0
    ) {
      throw new InvalidPptxMediaError(
        "maxTotalSize must be a positive safe integer."
      );
    }

    if (
      !Number.isSafeInteger(this.options.maxAssets) ||
      this.options.maxAssets <= 0
    ) {
      throw new InvalidPptxMediaError(
        "maxAssets must be a positive safe integer."
      );
    }
  }

  // ----------------------------------------------------
  // ADD MEDIA
  // ----------------------------------------------------

  add(input: PptxMediaInput): PptxMediaResult {
    const data = asBytes(input.data);

    if (data.length > this.options.maxAssetSize) {
      throw new PptxMediaLimitError(
        `Image exceeds maximum asset size of ${this.options.maxAssetSize} bytes.`
      );
    }

    const format = validatePptxMedia(
      data,
      input.format
    );

    const dimensions = readPptxMediaDimensions(
      data,
      format
    );

    if (
      input.width !== undefined &&
      input.width !== dimensions.width
    ) {
      throw new InvalidPptxMediaError(
        "Provided image width does not match image data."
      );
    }

    if (
      input.height !== undefined &&
      input.height !== dimensions.height
    ) {
      throw new InvalidPptxMediaError(
        "Provided image height does not match image data."
      );
    }

    const hash = createPptxMediaHash(data);

    const shouldDeduplicate =
      input.deduplicate ??
      this.options.deduplicate;

    if (shouldDeduplicate) {
      const existingId = this.hashIndex.get(hash);

      if (existingId) {
        const existing = this.assets.get(existingId);

        if (existing) {
          return {
            asset: existing,
            added: false,
          };
        }
      }
    }

    if (this.assets.size >= this.options.maxAssets) {
      throw new PptxMediaLimitError(
        `Maximum media asset count reached: ${this.options.maxAssets}.`
      );
    }

    if (
      this.totalSize + data.length >
      this.options.maxTotalSize
    ) {
      throw new PptxMediaLimitError(
        "Total embedded media size limit exceeded."
      );
    }

    const id = `media${this.assets.size + 1}`;

    const filename = createPptxMediaFilename(
      this.assets.size + 1,
      format,
      input.filename
        ? sanitizeFilename(input.filename)
        : this.options.filenamePrefix
    );

    const path = createPptxMediaPath(
      filename,
      this.options.folder
    );

    const asset: PptxMediaAsset = {
      id,
      filename,
      path,
      format,
      mimeType: PPTX_MEDIA_MIME_TYPES[format],
      data,
      size: data.length,
      hash,
      width: dimensions.width,
      height: dimensions.height,
    };

    this.assets.set(id, asset);
    this.hashIndex.set(hash, id);
    this.totalSize += data.length;

    return {
      asset,
      added: true,
    };
  }

  // ----------------------------------------------------
  // GET MEDIA
  // ----------------------------------------------------

  get(id: string): PptxMediaAsset | undefined {
    const asset = this.assets.get(id);

    return asset
      ? {
          ...asset,
          data: Uint8Array.from(asset.data),
        }
      : undefined;
  }

  getByHash(hash: string): PptxMediaAsset | undefined {
    const id = this.hashIndex.get(hash);

    return id ? this.get(id) : undefined;
  }

  has(id: string): boolean {
    return this.assets.has(id);
  }

  // ----------------------------------------------------
  // REMOVE MEDIA
  // ----------------------------------------------------

  remove(id: string): boolean {
    const asset = this.assets.get(id);

    if (!asset) {
      return false;
    }

    this.assets.delete(id);
    this.hashIndex.delete(asset.hash);
    this.totalSize -= asset.size;

    return true;
  }

  // ----------------------------------------------------
  // COLLECTION
  // ----------------------------------------------------

  getAll(): PptxMediaAsset[] {
    return Array.from(this.assets.values()).map(
      (asset) => ({
        ...asset,
        data: Uint8Array.from(asset.data),
      })
    );
  }

  get count(): number {
    return this.assets.size;
  }

  get size(): number {
    return this.totalSize;
  }

  // ----------------------------------------------------
  // SUMMARY
  // ----------------------------------------------------

  getSummary(): PptxMediaSummary {
    const formats: Record<
      PptxMediaFormat,
      number
    > = {
      png: 0,
      jpg: 0,
      gif: 0,
    };

    for (const asset of this.assets.values()) {
      formats[asset.format]++;
    }

    return {
      assetCount: this.assets.size,
      totalSize: this.totalSize,
      formats,
    };
  }

  // ----------------------------------------------------
  // ZIP FILES
  // ----------------------------------------------------

  toZipEntries(): Array<{
    path: string;
    data: Uint8Array;
  }> {
    return this.getAll().map((asset) => ({
      path: asset.path,
      data: asset.data,
    }));
  }

  // ----------------------------------------------------
  // RESET
  // ----------------------------------------------------

  clear(): void {
    this.assets.clear();
    this.hashIndex.clear();
    this.totalSize = 0;
  }
}

// ======================================================
// FACTORY
// ======================================================

export function createPptxMediaManager(
  options: PptxMediaManagerOptions = {}
): PptxMediaManager {
  return new PptxMediaManager(options);
}

// ======================================================
// CONVENIENCE HELPERS
// ======================================================

export function createPptxMediaAsset(
  data: Uint8Array,
  options: {
    filename?: string;
    format?: PptxMediaInputFormat;
    width?: number;
    height?: number;
  } = {}
): PptxMediaAsset {
  const manager = createPptxMediaManager({
    deduplicate: false,
    maxAssets: 1,
  });

  const result = manager.add({
    data,
    filename: options.filename,
    format: options.format,
    width: options.width,
    height: options.height,
  });

  return result.asset;
}

export function getPptxMediaExtension(
  format: PptxMediaFormat
): string {
  return `.${format}`;
}

export function getPptxMediaMimeType(
  format: PptxMediaFormat
): string {
  return PPTX_MEDIA_MIME_TYPES[format];
}
