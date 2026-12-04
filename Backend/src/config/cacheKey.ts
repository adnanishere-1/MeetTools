
import crypto from "crypto";

const CACHE_KEY_PREFIX = "meettools";
const CACHE_KEY_VERSION = "v1";

/**
 * Deterministic JSON:
 * Object keys are sorted so equivalent data produces
 * the same cache key.
 */
export function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") {
    return JSON.stringify(value);
  }

  if (Array.isArray(value)) {
    return `[${value.map(stableStringify).join(",")}]`;
  }

  const record = value as Record<string, unknown>;
  const keys = Object.keys(record).sort();

  return `{${keys
    .map(
      (key) =>
        `${JSON.stringify(key)}:${stableStringify(record[key])}`
    )
    .join(",")}}`;
}

/**
 * SHA-256 hash for private or long values.
 */
export function hashCacheValue(value: string): string {
  return crypto
    .createHash("sha256")
    .update(value)
    .digest("hex");
}

/**
 * Create a general cache key.
 * Owner ID is included to prevent cross-user cache sharing.
 */
export function createCacheKey(
  namespace: string,
  ownerId: string,
  data: unknown
): string {
  if (!namespace.trim()) {
    throw new Error("Cache namespace is required");
  }

  if (!ownerId.trim()) {
    throw new Error("Cache ownerId is required");
  }

  const safeNamespace = namespace
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, "_");

  const ownerHash = hashCacheValue(ownerId);
  const dataHash = hashCacheValue(stableStringify(data));

  return [
    CACHE_KEY_PREFIX,
    CACHE_KEY_VERSION,
    safeNamespace,
    ownerHash,
    dataHash,
  ].join(":");
}

/**
 * History cache key with pagination and filters.
 */
export function createHistoryCacheKey(
  ownerId: string,
  page: number,
  limit: number,
  filters: Record<string, unknown> = {}
): string {
  return createCacheKey("history", ownerId, {
    page,
    limit,
    filters,
  });
}

/**
 * Conversion cache key.
 * fileHash should be the SHA-256 hash of the file contents.
 */
export function createFileConversionCacheKey(
  ownerId: string,
  fileHash: string,
  conversionType: string,
  options: Record<string, unknown> = {}
): string {
  return createCacheKey("conversion", ownerId, {
    fileHash,
    conversionType: conversionType.trim().toLowerCase(),
    options,
  });
}

/**
 * Individual document cache key.
 */
export function createDocumentCacheKey(
  ownerId: string,
  documentId: string
): string {
  return createCacheKey("document", ownerId, {
    documentId,
  });
}
