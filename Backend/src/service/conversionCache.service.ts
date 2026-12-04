
import {
  getCache,
  setCache,
  deleteCache,
} from "./cache.service.js";

import {
  createFileConversionCacheKey,
  hashCacheValue,
} from "../config/cacheKey.js";

import { DocumentModel } from "../models/Document.model.js";

const CONVERSION_CACHE_TTL_SECONDS = 120;

export interface ConversionCacheInput {
  ownerId: string;
  fileBuffer: Buffer;
  conversionType: string;
  options?: Record<string, unknown>;
}

interface ConversionCacheValue {
  documentId: string;
}

function createKey(input: ConversionCacheInput): string {
  const fileHash = hashCacheValue(
    input.fileBuffer.toString("base64")
  );

  return createFileConversionCacheKey(
    input.ownerId,
    fileHash,
    input.conversionType,
    input.options ?? {}
  );
}

/**
 * ownerId format:
 * user:<userId>
 * guest:<guestId>
 */
function getOwnerFilter(
  ownerId: string
): { userId: string } | { guestId: string } | null {
  if (ownerId.startsWith("user:")) {
    const userId = ownerId.slice("user:".length);

    return userId ? { userId } : null;
  }

  if (ownerId.startsWith("guest:")) {
    const guestId = ownerId.slice("guest:".length);

    return guestId ? { guestId } : null;
  }

  return null;
}

/**
 * Return a previously completed conversion only after
 * verifying ownership and expiry in MongoDB.
 */
export async function getConversionCache(
  input: ConversionCacheInput
): Promise<string | null> {
  if (
    !input.ownerId ||
    !input.fileBuffer ||
    input.fileBuffer.length === 0
  ) {
    return null;
  }

  const ownerFilter = getOwnerFilter(input.ownerId);

  if (!ownerFilter) {
    return null;
  }

  const key = createKey(input);

  const cached = await getCache<ConversionCacheValue>(key);

  if (!cached?.documentId) {
    return null;
  }

  try {
    const document = await DocumentModel.findOne({
      _id: cached.documentId,
      ...ownerFilter,
    }).lean();

    const validDocument =
      document &&
      document.status === "completed" &&
      (
        !document.expiresAt ||
        new Date(document.expiresAt).getTime() > Date.now()
      );

    if (!validDocument) {
      await deleteCache(key);
      return null;
    }

    return String(document._id);
  } catch {
    // Fail closed: don't serve cache if Mongo verification fails.
    await deleteCache(key);
    return null;
  }
}

/**
 * Cache the document ID for 120 seconds.
 * Call only after MongoDB confirms conversion completed.
 */
export async function setConversionCache(
  input: ConversionCacheInput,
  documentId: string
): Promise<boolean> {
  if (
    !input.ownerId ||
    !documentId ||
    !input.fileBuffer ||
    input.fileBuffer.length === 0 ||
    !getOwnerFilter(input.ownerId)
  ) {
    return false;
  }

  const key = createKey(input);

  const value: ConversionCacheValue = {
    documentId,
  };

  return setCache(
    key,
    value,
    CONVERSION_CACHE_TTL_SECONDS
  );
}

/**
 * Remove this conversion's cache entry.
 */
export async function invalidateConversionCache(
  input: ConversionCacheInput
): Promise<boolean> {
  if (
    !input.ownerId ||
    !input.fileBuffer ||
    input.fileBuffer.length === 0
  ) {
    return false;
  }

  const key = createKey(input);

  return deleteCache(key);
}
