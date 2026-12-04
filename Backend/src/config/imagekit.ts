
import "dotenv/config";

import ImageKit from "imagekit";
import { logger } from "../utils/logger.js";

// =====================================
// ImageKit Environment Configuration
// =====================================

function getRequiredEnv(key: string): string {
  const value = process.env[key]?.trim();

  if (!value) {
    throw new Error(
      `Missing required ImageKit environment variable: ${key}`
    );
  }

  return value;
}

const publicKey = getRequiredEnv("IMAGEKIT_PUBLIC_KEY");
const privateKey = getRequiredEnv("IMAGEKIT_PRIVATE_KEY");
const rawUrlEndpoint = getRequiredEnv("IMAGEKIT_URL_ENDPOINT");

let urlEndpoint: string;

try {
  const parsedUrl = new URL(rawUrlEndpoint);

  if (parsedUrl.protocol !== "https:") {
    throw new Error("ImageKit URL endpoint must use HTTPS.");
  }

  urlEndpoint = rawUrlEndpoint.replace(/\/+$/, "");
} catch {
  throw new Error(
    "Invalid IMAGEKIT_URL_ENDPOINT. Provide a valid HTTPS URL."
  );
}

// =====================================
// Initialize ImageKit
// =====================================

export const imagekit = new ImageKit({
  publicKey,
  privateKey,
  urlEndpoint,
});

logger.info("ImageKit configuration initialized successfully.");

// =====================================
// Helper Functions
// =====================================

function getErrorDetails(error: unknown): {
  message: string;
  code?: string;
  status?: number;
} {
  if (error instanceof Error) {
    const details = error as Error & {
      code?: string;
      status?: number;
      response?: {
        status?: number;
      };
    };

    return {
      message: details.message,
      code: details.code,
      status: details.status ?? details.response?.status,
    };
  }

  return {
    message: String(error),
  };
}

function validateFileName(fileName: string): string {
  if (typeof fileName !== "string" || !fileName.trim()) {
    throw new Error("A valid file name is required.");
  }

  const normalizedFileName = fileName.trim();

  if (
    normalizedFileName === "." ||
    normalizedFileName === ".." ||
    normalizedFileName.includes("/") ||
    normalizedFileName.includes("\\") ||
    /[\x00-\x1F\x7F]/.test(normalizedFileName)
  ) {
    throw new Error("File name contains invalid characters.");
  }

  if (normalizedFileName.length > 255) {
    throw new Error("File name is too long.");
  }

  return normalizedFileName;
}

function validateFolder(folder: string): string {
  if (typeof folder !== "string" || !folder.trim()) {
    throw new Error("A valid ImageKit folder is required.");
  }

  const normalizedFolder =
    "/" + folder.trim().replace(/^\/+|\/+$/g, "");

  const segments = normalizedFolder
    .split("/")
    .filter(Boolean);

  if (
    segments.some(
      (segment) =>
        segment === "." ||
        segment === ".." ||
        /[\x00-\x1F\x7F\\]/.test(segment)
    )
  ) {
    throw new Error("Invalid ImageKit folder path.");
  }

  return normalizedFolder;
}

function isRetryableError(error: unknown): boolean {
  const details = getErrorDetails(error);

  const retryableCodes = [
    "ECONNRESET",
    "ETIMEDOUT",
    "ECONNABORTED",
    "EAI_AGAIN",
    "ENOTFOUND",
    "EPIPE",
  ];

  const retryableStatuses = [
    408,
    429,
    500,
    502,
    503,
    504,
  ];

  return (
    retryableCodes.includes(details.code ?? "") ||
    retryableStatuses.includes(details.status ?? 0)
  );
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// =====================================
// Upload File to ImageKit
// =====================================

export async function uploadToImageKit(
  fileBuffer: Buffer,
  fileName: string,
  folder: string = "/meettools/uploads"
) {
  if (!Buffer.isBuffer(fileBuffer) || fileBuffer.length === 0) {
    throw new Error(
      "Cannot upload an empty or invalid file buffer."
    );
  }

  const safeFileName = validateFileName(fileName);
  const safeFolder = validateFolder(folder);

  const MAX_ATTEMPTS = 3;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    try {
      logger.info(
        {
          fileName: safeFileName,
          attempt,
          maxAttempts: MAX_ATTEMPTS,
        },
        "Uploading file to ImageKit"
      );

      const response = await imagekit.upload({
        file: fileBuffer,
        fileName: safeFileName,
        folder: safeFolder,
        useUniqueFileName: true,
      });

      logger.info(
        {
          fileName: safeFileName,
          fileId: response.fileId,
        },
        "File uploaded successfully to ImageKit"
      );

      return response;
    } catch (error: unknown) {
      const details = getErrorDetails(error);

      const shouldRetry =
        attempt < MAX_ATTEMPTS &&
        isRetryableError(error);

      logger.error(
        {
          fileName: safeFileName,
          attempt,
          maxAttempts: MAX_ATTEMPTS,
          errorCode: details.code,
          status: details.status,
          errorMessage: details.message,
          retrying: shouldRetry,
        },
        "ImageKit upload failed"
      );

      if (!shouldRetry) {
        throw new Error(
          `Failed to upload file to ImageKit: ${details.message}`
        );
      }

      const delay = attempt * 1500;

      logger.warn(
        {
          fileName: safeFileName,
          nextAttempt: attempt + 1,
          retryDelayMs: delay,
        },
        "Retrying ImageKit upload"
      );

      await wait(delay);
    }
  }

  throw new Error("ImageKit upload failed after all retry attempts.");
}

// =====================================
// Delete File from ImageKit
// =====================================

export async function deleteFromImageKit(
  fileId: string
): Promise<void> {
  if (typeof fileId !== "string" || !fileId.trim()) {
    throw new Error("A valid ImageKit file ID is required.");
  }

  const normalizedFileId = fileId.trim();

  try {
    await imagekit.deleteFile(normalizedFileId);

    logger.info(
      {
        fileId: normalizedFileId,
      },
      "Successfully deleted ImageKit file"
    );
  } catch (error: unknown) {
    const details = getErrorDetails(error);

    logger.error(
      {
        fileId: normalizedFileId,
        errorCode: details.code,
        status: details.status,
        errorMessage: details.message,
      },
      "ImageKit file deletion failed"
    );

    throw new Error(
      `Failed to delete file from ImageKit: ${details.message}`
    );
  }
}
