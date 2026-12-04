
import { deflateRawSync } from "node:zlib";

// ======================================================
// TYPES
// ======================================================

export type PptxZipCompression = "store" | "deflate";

export interface PptxZipEntry {
  path: string;
  data: Uint8Array | string;
  compression?: PptxZipCompression;
  compressionLevel?: number;
  date?: Date;
}

export interface PptxZipOptions {
  compression?: PptxZipCompression;
  compressionLevel?: number;
  defaultDate?: Date;
  maxEntries?: number;
  maxEntrySize?: number;
  maxTotalSize?: number;
}

export interface PptxZipEntryResult {
  path: string;
  crc32: number;
  compressedSize: number;
  uncompressedSize: number;
  compressionMethod: number;
  localHeaderOffset: number;
}

export interface PptxZipResult {
  data: Uint8Array;
  entries: PptxZipEntryResult[];
  totalSize: number;
  compressedSize: number;
  entryCount: number;
}

// ======================================================
// CONSTANTS
// ======================================================

const LOCAL_FILE_HEADER_SIGNATURE = 0x04034b50;
const CENTRAL_DIRECTORY_SIGNATURE = 0x02014b50;
const END_OF_CENTRAL_DIRECTORY_SIGNATURE = 0x06054b50;

const ZIP_VERSION = 20;

const ZIP_METHOD_STORE = 0;
const ZIP_METHOD_DEFLATE = 8;

const ZIP_FLAG_UTF8 = 1 << 11;

const MAX_UINT16 = 0xffff;
const MAX_UINT32 = 0xffffffff;

const DEFAULT_MAX_ENTRIES = 10000;
const DEFAULT_MAX_ENTRY_SIZE = 512 * 1024 * 1024;
const DEFAULT_MAX_TOTAL_SIZE = 2 * 1024 * 1024 * 1024;

// ======================================================
// ERRORS
// ======================================================

export class PptxZipError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PptxZipError";
  }
}

export class PptxZipLimitError extends PptxZipError {
  constructor(message: string) {
    super(message);
    this.name = "PptxZipLimitError";
  }
}

export class PptxZipEntryError extends PptxZipError {
  constructor(message: string) {
    super(message);
    this.name = "PptxZipEntryError";
  }
}

export class PptxZipFormatError extends PptxZipError {
  constructor(message: string) {
    super(message);
    this.name = "PptxZipFormatError";
  }
}

// ======================================================
// CRC32 TABLE
// ======================================================

const CRC32_TABLE = new Uint32Array(256);

function initializeCrc32Table(): void {
  for (let index = 0; index < 256; index++) {
    let value = index;

    for (let bit = 0; bit < 8; bit++) {
      value =
        value & 1
          ? 0xedb88320 ^ (value >>> 1)
          : value >>> 1;
    }

    CRC32_TABLE[index] = value >>> 0;
  }
}

initializeCrc32Table();

// ======================================================
// CRC32
// ======================================================

export function calculateCrc32(data: Uint8Array): number {
  let crc = 0xffffffff;

  for (let index = 0; index < data.length; index++) {
    const byte = data[index];

    crc =
      CRC32_TABLE[(crc ^ byte) & 0xff] ^
      (crc >>> 8);
  }

  return (crc ^ 0xffffffff) >>> 0;
}

// ======================================================
// BUFFER HELPERS
// ======================================================

function toBuffer(data: Uint8Array | string): Buffer {
  if (typeof data === "string") {
    return Buffer.from(data, "utf8");
  }

  if (!(data instanceof Uint8Array)) {
    throw new PptxZipEntryError(
      "ZIP entry data must be a string or Uint8Array."
    );
  }

  return Buffer.from(data);
}

function concatBuffers(buffers: Buffer[]): Buffer {
  return Buffer.concat(buffers);
}

function createBuffer(size: number): Buffer {
  if (!Number.isSafeInteger(size) || size < 0) {
    throw new PptxZipFormatError(
      `Invalid buffer size: ${size}`
    );
  }

  return Buffer.alloc(size);
}

// ======================================================
// INTEGER VALIDATION
// ======================================================

function assertUint16(value: number, field: string): void {
  if (
    !Number.isInteger(value) ||
    value < 0 ||
    value > MAX_UINT16
  ) {
    throw new PptxZipFormatError(
      `${field} exceeds ZIP 16-bit limits.`
    );
  }
}

function assertUint32(value: number, field: string): void {
  if (
    !Number.isSafeInteger(value) ||
    value < 0 ||
    value > MAX_UINT32
  ) {
    throw new PptxZipLimitError(
      `${field} exceeds ZIP32 limits. ZIP64 is not supported.`
    );
  }
}

// ======================================================
// PATH VALIDATION
// ======================================================

export function normalizePptxZipPath(input: string): string {
  if (!input || !input.trim()) {
    throw new PptxZipEntryError(
      "ZIP entry path cannot be empty."
    );
  }

  if (input.includes("\0")) {
    throw new PptxZipEntryError(
      "ZIP entry path contains a null character."
    );
  }

  if (input.includes("\\")) {
    throw new PptxZipEntryError(
      "ZIP entry paths must use forward slashes."
    );
  }

  if (
    input.startsWith("/") ||
    /^[a-zA-Z]:/.test(input)
  ) {
    throw new PptxZipEntryError(
      `Absolute ZIP paths are not allowed: ${input}`
    );
  }

  const parts = input.split("/");

  if (
    parts.some(
      (part) =>
        part === "." ||
        part === ".." ||
        part.length === 0
    )
  ) {
    throw new PptxZipEntryError(
      `Invalid ZIP entry path: ${input}`
    );
  }

  return parts.join("/");
}

// ======================================================
// DOS DATE AND TIME
// ======================================================

export interface PptxZipDosDateTime {
  dosDate: number;
  dosTime: number;
}

export function toDosDateTime(date: Date): PptxZipDosDateTime {
  if (
    !(date instanceof Date) ||
    !Number.isFinite(date.getTime())
  ) {
    throw new PptxZipFormatError(
      "Invalid ZIP entry date."
    );
  }

  const year = Math.min(
    2107,
    Math.max(1980, date.getFullYear())
  );

  const month = date.getMonth() + 1;
  const day = date.getDate();

  const hours = date.getHours();
  const minutes = date.getMinutes();
  const seconds = Math.floor(date.getSeconds() / 2);

  const dosDate =
    ((year - 1980) << 9) |
    (month << 5) |
    day;

  const dosTime =
    (hours << 11) |
    (minutes << 5) |
    seconds;

  return { dosDate, dosTime };
}

// ======================================================
// COMPRESSION
// ======================================================

function resolveCompressionMethod(
  compression: PptxZipCompression
): number {
  switch (compression) {
    case "store":
      return ZIP_METHOD_STORE;

    case "deflate":
      return ZIP_METHOD_DEFLATE;

    default:
      throw new PptxZipFormatError(
        `Unsupported compression method: ${compression}`
      );
  }
}

function compressData(
  data: Buffer,
  method: number,
  level: number
): Buffer {
  if (method === ZIP_METHOD_STORE) {
    return Buffer.from(data);
  }

  if (method === ZIP_METHOD_DEFLATE) {
    if (
      !Number.isInteger(level) ||
      level < 0 ||
      level > 9
    ) {
      throw new PptxZipFormatError(
        "Compression level must be between 0 and 9."
      );
    }

    return deflateRawSync(data, { level });
  }

  throw new PptxZipFormatError(
    `Unknown compression method: ${method}`
  );
}

// ======================================================
// INTERNAL ENTRY
// ======================================================

interface InternalZipEntry {
  path: string;
  filenameBytes: Buffer;
  originalData: Buffer;
  compressedData: Buffer;
  crc32: number;
  compressionMethod: number;
  dosDate: number;
  dosTime: number;
  localHeaderOffset: number;
}

// ======================================================
// LOCAL FILE HEADER
// ======================================================

export function createLocalFileHeader(
  entry: InternalZipEntry
): Buffer {
  const filenameLength = entry.filenameBytes.length;

  assertUint16(filenameLength, "Filename length");

  assertUint32(
    entry.compressedData.length,
    "Compressed file size"
  );

  assertUint32(
    entry.originalData.length,
    "Uncompressed file size"
  );

  const header = createBuffer(30 + filenameLength);

  let offset = 0;

  header.writeUInt32LE(LOCAL_FILE_HEADER_SIGNATURE, offset);
  offset += 4;

  header.writeUInt16LE(ZIP_VERSION, offset);
  offset += 2;

  header.writeUInt16LE(ZIP_FLAG_UTF8, offset);
  offset += 2;

  header.writeUInt16LE(entry.compressionMethod, offset);
  offset += 2;

  header.writeUInt16LE(entry.dosTime, offset);
  offset += 2;

  header.writeUInt16LE(entry.dosDate, offset);
  offset += 2;

  header.writeUInt32LE(entry.crc32, offset);
  offset += 4;

  header.writeUInt32LE(entry.compressedData.length, offset);
  offset += 4;

  header.writeUInt32LE(entry.originalData.length, offset);
  offset += 4;

  header.writeUInt16LE(filenameLength, offset);
  offset += 2;

  header.writeUInt16LE(0, offset);
  offset += 2;

  entry.filenameBytes.copy(header, offset);

  return header;
}

// ======================================================
// CENTRAL DIRECTORY HEADER
// ======================================================

export function createCentralDirectoryHeader(
  entry: InternalZipEntry
): Buffer {
  const filenameLength = entry.filenameBytes.length;

  assertUint16(filenameLength, "Filename length");

  assertUint32(
    entry.compressedData.length,
    "Compressed file size"
  );

  assertUint32(
    entry.originalData.length,
    "Uncompressed file size"
  );

  assertUint32(
    entry.localHeaderOffset,
    "Local header offset"
  );

  const header = createBuffer(46 + filenameLength);

  let offset = 0;

  header.writeUInt32LE(CENTRAL_DIRECTORY_SIGNATURE, offset);
  offset += 4;

  header.writeUInt16LE(ZIP_VERSION, offset);
  offset += 2;

  header.writeUInt16LE(ZIP_VERSION, offset);
  offset += 2;

  header.writeUInt16LE(ZIP_FLAG_UTF8, offset);
  offset += 2;

  header.writeUInt16LE(entry.compressionMethod, offset);
  offset += 2;

  header.writeUInt16LE(entry.dosTime, offset);
  offset += 2;

  header.writeUInt16LE(entry.dosDate, offset);
  offset += 2;

  header.writeUInt32LE(entry.crc32, offset);
  offset += 4;

  header.writeUInt32LE(entry.compressedData.length, offset);
  offset += 4;

  header.writeUInt32LE(entry.originalData.length, offset);
  offset += 4;

  header.writeUInt16LE(filenameLength, offset);
  offset += 2;

  header.writeUInt16LE(0, offset);
  offset += 2;

  header.writeUInt16LE(0, offset);
  offset += 2;

  header.writeUInt16LE(0, offset);
  offset += 2;

  header.writeUInt16LE(0, offset);
  offset += 2;

  header.writeUInt32LE(0, offset);
  offset += 4;

  header.writeUInt32LE(entry.localHeaderOffset, offset);
  offset += 4;

  entry.filenameBytes.copy(header, offset);

  return header;
}

// ======================================================
// END OF CENTRAL DIRECTORY
// ======================================================

export function createEndOfCentralDirectory(
  entryCount: number,
  centralDirectorySize: number,
  centralDirectoryOffset: number
): Buffer {
  assertUint16(entryCount, "ZIP entry count");

  assertUint32(
    centralDirectorySize,
    "Central directory size"
  );

  assertUint32(
    centralDirectoryOffset,
    "Central directory offset"
  );

  const record = createBuffer(22);

  let offset = 0;

  record.writeUInt32LE(
    END_OF_CENTRAL_DIRECTORY_SIGNATURE,
    offset
  );
  offset += 4;

  record.writeUInt16LE(0, offset);
  offset += 2;

  record.writeUInt16LE(0, offset);
  offset += 2;

  record.writeUInt16LE(entryCount, offset);
  offset += 2;

  record.writeUInt16LE(entryCount, offset);
  offset += 2;

  record.writeUInt32LE(centralDirectorySize, offset);
  offset += 4;

  record.writeUInt32LE(centralDirectoryOffset, offset);
  offset += 4;

  record.writeUInt16LE(0, offset);

  return record;
}

// ======================================================
// ZIP WRITER
// ======================================================

export class PptxZipWriter {
  private readonly options: Required<PptxZipOptions>;

  private readonly entries = new Map<string, PptxZipEntry>();

  constructor(options: PptxZipOptions = {}) {
    this.options = {
      compression: options.compression ?? "deflate",
      compressionLevel: options.compressionLevel ?? 6,
      defaultDate: options.defaultDate ?? new Date(),
      maxEntries: options.maxEntries ?? DEFAULT_MAX_ENTRIES,
      maxEntrySize:
        options.maxEntrySize ?? DEFAULT_MAX_ENTRY_SIZE,
      maxTotalSize:
        options.maxTotalSize ?? DEFAULT_MAX_TOTAL_SIZE,
    };

    this.validateOptions();
  }

  private validateOptions(): void {
    resolveCompressionMethod(this.options.compression);

    if (
      !Number.isInteger(this.options.compressionLevel) ||
      this.options.compressionLevel < 0 ||
      this.options.compressionLevel > 9
    ) {
      throw new PptxZipFormatError(
        "Compression level must be between 0 and 9."
      );
    }

    if (
      !Number.isInteger(this.options.maxEntries) ||
      this.options.maxEntries < 1 ||
      this.options.maxEntries > MAX_UINT16
    ) {
      throw new PptxZipLimitError(
        "Invalid ZIP maximum entry count."
      );
    }

    if (
      !Number.isSafeInteger(this.options.maxEntrySize) ||
      this.options.maxEntrySize <= 0 ||
      this.options.maxEntrySize > MAX_UINT32
    ) {
      throw new PptxZipLimitError(
        "Invalid ZIP maximum entry size."
      );
    }

    if (
      !Number.isSafeInteger(this.options.maxTotalSize) ||
      this.options.maxTotalSize <= 0
    ) {
      throw new PptxZipLimitError(
        "Invalid ZIP maximum total size."
      );
    }

    toDosDateTime(this.options.defaultDate);
  }

  // ----------------------------------------------------
  // ADD ENTRY
  // ----------------------------------------------------

  add(entry: PptxZipEntry): void {
    const path = normalizePptxZipPath(entry.path);

    if (this.entries.has(path)) {
      throw new PptxZipEntryError(
        `Duplicate ZIP entry: ${path}`
      );
    }

    if (this.entries.size >= this.options.maxEntries) {
      throw new PptxZipLimitError(
        "Maximum ZIP entry count exceeded."
      );
    }

    const data = toBuffer(entry.data);

    if (data.length > this.options.maxEntrySize) {
      throw new PptxZipLimitError(
        `ZIP entry exceeds size limit: ${path}`
      );
    }

    const totalSize =
      this.getTotalUncompressedSize() + data.length;

    if (totalSize > this.options.maxTotalSize) {
      throw new PptxZipLimitError(
        "ZIP total uncompressed size limit exceeded."
      );
    }

    const compression =
      entry.compression ?? this.options.compression;

    resolveCompressionMethod(compression);

    const level =
      entry.compressionLevel ??
      this.options.compressionLevel;

    if (
      !Number.isInteger(level) ||
      level < 0 ||
      level > 9
    ) {
      throw new PptxZipFormatError(
        "Entry compression level must be between 0 and 9."
      );
    }

    const date = entry.date ?? this.options.defaultDate;

    toDosDateTime(date);

    this.entries.set(path, {
      ...entry,
      path,
      data,
      date,
    });
  }

  // ----------------------------------------------------
  // ADD MANY
  // ----------------------------------------------------

  addMany(entries: PptxZipEntry[]): void {
    for (const entry of entries) {
      this.add(entry);
    }
  }

  // ----------------------------------------------------
  // REMOVE
  // ----------------------------------------------------

  remove(path: string): boolean {
    return this.entries.delete(normalizePptxZipPath(path));
  }

  // ----------------------------------------------------
  // CHECK
  // ----------------------------------------------------

  has(path: string): boolean {
    return this.entries.has(normalizePptxZipPath(path));
  }

  get count(): number {
    return this.entries.size;
  }

  getTotalUncompressedSize(): number {
    let total = 0;

    for (const entry of this.entries.values()) {
      total += entry.data.length;

      if (!Number.isSafeInteger(total)) {
        throw new PptxZipLimitError(
          "ZIP total size exceeds safe integer limits."
        );
      }
    }

    return total;
  }

  // ----------------------------------------------------
  // BUILD ZIP
  // ----------------------------------------------------

  build(): PptxZipResult {
    if (this.entries.size > MAX_UINT16) {
      throw new PptxZipLimitError(
        "ZIP64 is required for this number of entries."
      );
    }

    const localParts: Buffer[] = [];
    const centralParts: Buffer[] = [];

    const results: PptxZipEntryResult[] = [];

    let localOffset = 0;

    for (const entry of this.entries.values()) {
      const originalData = Buffer.from(entry.data);

      const compression =
        entry.compression ?? this.options.compression;

      const compressionMethod =
        resolveCompressionMethod(compression);

      const compressionLevel =
        entry.compressionLevel ??
        this.options.compressionLevel;

      const compressedData = compressData(
        originalData,
        compressionMethod,
        compressionLevel
      );

      const filenameBytes = Buffer.from(entry.path, "utf8");

      assertUint16(filenameBytes.length, "Filename length");

      const checksum = calculateCrc32(originalData);

      // entry.date is optional. Use the configured default
      // date when an entry does not provide its own date.
      const entryDate = entry.date ?? this.options.defaultDate;

      const dateTime = toDosDateTime(entryDate);

      const internalEntry: InternalZipEntry = {
        path: entry.path,
        filenameBytes,
        originalData,
        compressedData,
        crc32: checksum,
        compressionMethod,
        dosDate: dateTime.dosDate,
        dosTime: dateTime.dosTime,
        localHeaderOffset: localOffset,
      };

      const localHeader =
        createLocalFileHeader(internalEntry);

      const localRecord = concatBuffers([
        localHeader,
        compressedData,
      ]);

      localParts.push(localRecord);

      const centralHeader =
        createCentralDirectoryHeader(internalEntry);

      centralParts.push(centralHeader);

      results.push({
        path: entry.path,
        crc32: checksum,
        compressedSize: compressedData.length,
        uncompressedSize: originalData.length,
        compressionMethod,
        localHeaderOffset: localOffset,
      });

      localOffset += localRecord.length;

      assertUint32(
        localOffset,
        "Local file records size"
      );
    }

    const localData = concatBuffers(localParts);
    const centralDirectory = concatBuffers(centralParts);

    const centralDirectoryOffset = localData.length;
    const centralDirectorySize = centralDirectory.length;

    const endRecord = createEndOfCentralDirectory(
      results.length,
      centralDirectorySize,
      centralDirectoryOffset
    );

    const output = concatBuffers([
      localData,
      centralDirectory,
      endRecord,
    ]);

    return {
      data: new Uint8Array(output),
      entries: results,
      totalSize: this.getTotalUncompressedSize(),
      compressedSize: output.length,
      entryCount: results.length,
    };
  }

  // ----------------------------------------------------
  // CLEAR
  // ----------------------------------------------------

  clear(): void {
    this.entries.clear();
  }
}

// ======================================================
// FACTORY
// ======================================================

export function createPptxZipWriter(
  options: PptxZipOptions = {}
): PptxZipWriter {
  return new PptxZipWriter(options);
}

// ======================================================
// CONVENIENCE FUNCTION
// ======================================================

export function createPptxZip(
  entries: PptxZipEntry[],
  options: PptxZipOptions = {}
): Uint8Array {
  const writer = createPptxZipWriter(options);

  writer.addMany(entries);

  return writer.build().data;
}

// ======================================================
// DEFAULT PPTX ZIP OPTIONS
// ======================================================

export function createPptxZipOptions(): PptxZipOptions {
  return {
    compression: "deflate",
    compressionLevel: 6,
    maxEntries: DEFAULT_MAX_ENTRIES,
    maxEntrySize: DEFAULT_MAX_ENTRY_SIZE,
    maxTotalSize: DEFAULT_MAX_TOTAL_SIZE,
  };
}
