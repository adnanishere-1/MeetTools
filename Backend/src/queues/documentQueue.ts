
import {
  Queue,
  type JobsOptions,
} from "bullmq";

import Redis from "ioredis";

import {
  redisConnectionOptions,
} from "../config/redis.js";

// ======================================================
// QUEUE CONFIGURATION
// ======================================================

export const DOCUMENT_QUEUE_NAME =
  "meettools-document-queue";

export const DOCUMENT_QUEUE_PREFIX = "meettools";

// ======================================================
// JOB NAMES
// ======================================================

export const DOCUMENT_JOB_NAMES = {
  PDF_WORD: "pdf-word-conversion",
  PDF_IMAGE: "pdf-image-conversion",
  POWERPOINT_PDF: "powerpoint-pdf-conversion",
  EXCEL_PDF: "excel-pdf-conversion",
  HTML_PDF: "html-pdf-conversion",
} as const;

export type DocumentJobName =
  (typeof DOCUMENT_JOB_NAMES)[keyof typeof DOCUMENT_JOB_NAMES];

// ======================================================
// JOB DATA
// ======================================================

export interface DocumentQueueJobData {
  documentId: string;

  conversionType:
    | "pdf-to-word"
    | "word-to-pdf"
    | "jpg-to-pdf"
    | "pdf-to-jpg"
    | "pdf-to-png"
    | "powerpoint-to-pdf"
    | "pdf-to-powerpoint"
    | "excel-to-pdf"
    | "pdf-to-excel"
    | "html-to-pdf";
}

// ======================================================
// DEFAULT JOB OPTIONS
// ======================================================

const defaultJobOptions: JobsOptions = {
  attempts: 3,

  backoff: {
    type: "exponential",
    delay: 5000,
  },

  removeOnComplete: {
    age: 24 * 60 * 60,
    count: 1000,
  },

  removeOnFail: {
    age: 7 * 24 * 60 * 60,
    count: 2000,
  },
};

// ======================================================
// REDIS CONNECTION
// ======================================================

const documentQueueRedis = new Redis(
  redisConnectionOptions
);

documentQueueRedis.on("error", (error) => {
  console.error(
    "[DocumentQueue] Redis connection error:",
    error.message
  );
});

documentQueueRedis.on("ready", () => {
  console.info(
    "[DocumentQueue] Redis connection ready."
  );
});

// ======================================================
// DOCUMENT QUEUE
// ======================================================

export const documentQueue = new Queue<
  DocumentQueueJobData,
  unknown,
  DocumentJobName
>(
  DOCUMENT_QUEUE_NAME,
  {
    connection: documentQueueRedis,

    defaultJobOptions,

    prefix: DOCUMENT_QUEUE_PREFIX,
  }
);

// ======================================================
// QUEUE JOB VALIDATION
// ======================================================

const expectedJobNames: Record<
  DocumentQueueJobData["conversionType"],
  DocumentJobName
> = {
  "pdf-to-word": DOCUMENT_JOB_NAMES.PDF_WORD,
  "word-to-pdf": DOCUMENT_JOB_NAMES.PDF_WORD,

  "jpg-to-pdf": DOCUMENT_JOB_NAMES.PDF_IMAGE,
  "pdf-to-jpg": DOCUMENT_JOB_NAMES.PDF_IMAGE,
  "pdf-to-png": DOCUMENT_JOB_NAMES.PDF_IMAGE,

  "powerpoint-to-pdf":
    DOCUMENT_JOB_NAMES.POWERPOINT_PDF,

  "pdf-to-powerpoint":
    DOCUMENT_JOB_NAMES.POWERPOINT_PDF,

  "excel-to-pdf": DOCUMENT_JOB_NAMES.EXCEL_PDF,
  "pdf-to-excel": DOCUMENT_JOB_NAMES.EXCEL_PDF,

  "html-to-pdf": DOCUMENT_JOB_NAMES.HTML_PDF,
};

function validateJobData(
  jobName: DocumentJobName,
  data: DocumentQueueJobData
): void {
  if (!data || typeof data !== "object") {
    throw new Error(
      "Document queue job data is required."
    );
  }

  if (
    typeof data.documentId !== "string" ||
    !data.documentId.trim()
  ) {
    throw new Error(
      "Valid document ID is required."
    );
  }

  if (!data.conversionType) {
    throw new Error(
      "Conversion type is required."
    );
  }

  const expectedJobName =
    expectedJobNames[data.conversionType];

  if (!expectedJobName) {
    throw new Error(
      `Unsupported conversion type: ${data.conversionType}`
    );
  }

  if (expectedJobName !== jobName) {
    throw new Error(
      `Invalid job name "${jobName}" for "${data.conversionType}".`
    );
  }
}

// ======================================================
// ADD DOCUMENT JOB
// ======================================================

export async function addDocumentJob(
  jobName: DocumentJobName,
  data: DocumentQueueJobData
) {
  validateJobData(jobName, data);

  const job = await documentQueue.add(
    jobName,
    data,
    {
      jobId: data.documentId,
    }
  );

  if (!job.id) {
    throw new Error(
      "BullMQ failed to create document job."
    );
  }

  return job;
}

// ======================================================
// QUEUE HEALTH
// ======================================================

export async function getDocumentQueueStats() {
  const [
    waiting,
    active,
    completed,
    failed,
    delayed,
  ] = await Promise.all([
    documentQueue.getWaitingCount(),
    documentQueue.getActiveCount(),
    documentQueue.getCompletedCount(),
    documentQueue.getFailedCount(),
    documentQueue.getDelayedCount(),
  ]);

  return {
    queueName: DOCUMENT_QUEUE_NAME,
    waiting,
    active,
    completed,
    failed,
    delayed,
  };
}

// ======================================================
// GRACEFUL SHUTDOWN
// ======================================================

export async function closeDocumentQueue(): Promise<void> {
  await documentQueue.close();

  await documentQueueRedis.quit();
}

// ======================================================
// QUEUE EVENTS
// ======================================================

documentQueue.on("error", (error) => {
  console.error(
    "[DocumentQueue] Queue error:",
    error.message
  );
});

documentQueue.on("waiting", (job) => {
  console.info(
    "[DocumentQueue] Job waiting:",
    job.id
  );
});
