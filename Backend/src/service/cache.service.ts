
import { redis } from "../config/redis.js";
import { logger } from "../utils/logger.js";

const CACHE_KEY_PREFIX = "meettools:cache:";
const DEFAULT_TTL_SECONDS = 120;

// =====================================
// Cache Key
// =====================================

function getRedisKey(key: string): string {
  const normalizedKey = key.trim();

  if (!normalizedKey) {
    throw new Error("Cache key cannot be empty");
  }

  // Avoid adding the prefix twice.
  if (normalizedKey.startsWith(CACHE_KEY_PREFIX)) {
    return normalizedKey;
  }

  return `${CACHE_KEY_PREFIX}${normalizedKey}`;
}

// =====================================
// Get Cache
// =====================================

export async function getCache<T>(
  key: string
): Promise<T | null> {
  let redisKey: string;

  try {
    redisKey = getRedisKey(key);

    const cachedValue = await redis.get(redisKey);

    if (cachedValue === null) {
      return null;
    }

    try {
      return JSON.parse(cachedValue) as T;
    } catch {
      // Remove invalid JSON from Redis.
      await redis.del(redisKey);
      return null;
    }
  } catch (error) {
    logger.warn(
      {
        key,
        message:
          error instanceof Error
            ? error.message
            : "Unknown Redis error",
      },
      "Cache read failed"
    );

    return null;
  }
}

// =====================================
// Set Cache
// =====================================

export async function setCache<T>(
  key: string,
  value: T,
  ttlSeconds: number = DEFAULT_TTL_SECONDS
): Promise<boolean> {
  try {
    if (
      !Number.isInteger(ttlSeconds) ||
      ttlSeconds < 1
    ) {
      throw new Error("Cache TTL must be an integer of at least 1 second");
    }

    const redisKey = getRedisKey(key);
    const serializedValue = JSON.stringify(value);

    if (serializedValue === undefined) {
      throw new Error("Cache value cannot be serialized");
    }

    await redis.set(
      redisKey,
      serializedValue,
      "EX",
      ttlSeconds
    );

    return true;
  } catch (error) {
    logger.warn(
      {
        key,
        message:
          error instanceof Error
            ? error.message
            : "Unknown Redis error",
      },
      "Cache write failed"
    );

    return false;
  }
}

// =====================================
// Delete Cache
// =====================================

export async function deleteCache(
  key: string
): Promise<boolean> {
  try {
    const redisKey = getRedisKey(key);

    await redis.del(redisKey);

    return true;
  } catch (error) {
    logger.warn(
      {
        key,
        message:
          error instanceof Error
            ? error.message
            : "Unknown Redis error",
      },
      "Cache delete failed"
    );

    return false;
  }
}

// =====================================
// Delete Cache By Pattern
// =====================================

export async function deleteCacheByPattern(
  pattern: string
): Promise<boolean> {
  try {
    const normalizedPattern = pattern.trim();

    if (!normalizedPattern) {
      throw new Error("Cache pattern cannot be empty");
    }

    const redisPattern = normalizedPattern.startsWith(
      CACHE_KEY_PREFIX
    )
      ? normalizedPattern
      : `${CACHE_KEY_PREFIX}${normalizedPattern}`;

    let cursor = "0";

    do {
      const [nextCursor, keys] = await redis.scan(
        cursor,
        "MATCH",
        redisPattern,
        "COUNT",
        100
      );

      cursor = nextCursor;

      if (keys.length > 0) {
        await redis.del(...keys);
      }
    } while (cursor !== "0");

    return true;
  } catch (error) {
    logger.warn(
      {
        pattern,
        message:
          error instanceof Error
            ? error.message
            : "Unknown Redis error",
      },
      "Cache pattern delete failed"
    );

    return false;
  }
}

// =====================================
// Cache Health Check
// =====================================

export async function isCacheAvailable(): Promise<boolean> {
  try {
    return (await redis.ping()) === "PONG";
  } catch {
    return false;
  }
}
