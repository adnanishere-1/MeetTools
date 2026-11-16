
"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import { imageEnhancerService } from "@/services/imageEnhancer.service";

import type { EnhancementSettings } from "@/components/tools/image-enhancer/EnhancementEditor";

import type { EnhancementResultData } from "@/components/tools/image-enhancer/EnhancementResult";

import type { ImageEnhancerStatusType } from "@/components/tools/image-enhancer/ImageEnhancerStatus";

const POLLING_INTERVALS = [3000, 5000, 8000];
const MAX_POLLING_ATTEMPTS = 60;
const MAX_STATUS_RETRIES = 4;
const MAX_RESULT_RETRIES = 5;
const RESULT_RETRY_INTERVAL = 2000;

interface JobState {
  jobId: string;
}

interface EnhancementResultWithJobId extends EnhancementResultData {
  jobId: string;
}

function getErrorMessage(
  error: unknown,
  fallback: string
): string {
  if (error instanceof Error && error.message) {
    return error.message;
  }

  return fallback;
}

function isAbortError(error: unknown): boolean {
  return (
    error instanceof Error &&
    error.name === "AbortError"
  );
}

function getHttpStatus(error: unknown): number | undefined {
  if (
    typeof error === "object" &&
    error !== null &&
    "status" in error &&
    typeof error.status === "number"
  ) {
    return error.status;
  }

  return undefined;
}

function isRetryableStatusError(error: unknown): boolean {
  const status = getHttpStatus(error);

  return (
    status === 0 ||
    status === 408 ||
    status === 429 ||
    (status !== undefined && status >= 500)
  );
}

function isResultPendingError(error: unknown): boolean {
  const status = getHttpStatus(error);

  return (
    status === 404 ||
    status === 409 ||
    status === 425 ||
    isRetryableStatusError(error)
  );
}

function normalizeStatus(
  status: unknown
): ImageEnhancerStatusType {
  switch (status) {
    case "uploading":
    case "queued":
    case "processing":
    case "completed":
    case "failed":
      return status;

    default:
      return "processing";
  }
}

export function useImageEnhancer() {
  const [file, setFileState] = useState<File | null>(null);

  const [previewUrl, setPreviewUrl] = useState<string | null>(
    null
  );

  const [settings, setSettings] = useState<EnhancementSettings>({
    scale: 2,
    format: "original",
    quality: 90,
  });

  const [result, setResult] =
    useState<EnhancementResultWithJobId | null>(null);

  const [status, setStatus] =
    useState<ImageEnhancerStatusType>("idle");

  const [error, setError] = useState<string | null>(null);

  const [job, setJob] = useState<JobState | null>(null);

  const uploadControllerRef =
    useRef<AbortController | null>(null);

  const isLoading =
    status === "uploading" ||
    status === "queued" ||
    status === "processing";

  /**
   * Release the previous local preview URL.
   */
  useEffect(() => {
    return () => {
      if (previewUrl?.startsWith("blob:")) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  /**
   * Abort an active upload when the hook unmounts.
   */
  useEffect(() => {
    return () => {
      uploadControllerRef.current?.abort();
      uploadControllerRef.current = null;
    };
  }, []);

  /**
   * Select or replace the source image.
   */
  const setFile = useCallback(
    (selectedFile: File | null) => {
      uploadControllerRef.current?.abort();
      uploadControllerRef.current = null;

      const newPreviewUrl = selectedFile
        ? URL.createObjectURL(selectedFile)
        : null;

      setFileState(selectedFile);
      setPreviewUrl(newPreviewUrl);
      setResult(null);
      setError(null);
      setJob(null);
      setStatus("idle");
    },
    []
  );

  /**
   * Update image enhancement settings.
   */
  const updateSettings = useCallback(
    (updatedSettings: Partial<EnhancementSettings>) => {
      setSettings((currentSettings) => ({
        ...currentSettings,
        ...updatedSettings,
      }));
    },
    []
  );

  /**
   * Upload the selected image and create an enhancement job.
   */
  const enhanceImage = useCallback(async () => {
    if (!file || isLoading) {
      return;
    }

    uploadControllerRef.current?.abort();

    const controller = new AbortController();

    uploadControllerRef.current = controller;

    setResult(null);
    setError(null);
    setJob(null);
    setStatus("uploading");

    try {
      const response =
        await imageEnhancerService.enhanceImage(
          {
            image: file,
          },
          controller.signal
        );

      if (controller.signal.aborted) {
        return;
      }

      const jobId = response?.data?.jobId;

      if (
        typeof jobId !== "string" ||
        !jobId.trim()
      ) {
        throw new Error(
          "The server did not return a valid job ID."
        );
      }

      setStatus(normalizeStatus(response.data.status));

      setJob({ jobId });
    } catch (err) {
      if (
        controller.signal.aborted ||
        isAbortError(err)
      ) {
        return;
      }

      setError(
        getErrorMessage(
          err,
          "Unable to start image enhancement. Please try again."
        )
      );

      setStatus("failed");
    } finally {
      if (uploadControllerRef.current === controller) {
        uploadControllerRef.current = null;
      }
    }
  }, [file, isLoading]);

  /**
   * Poll the enhancement job status.
   * Only one polling loop runs for each job.
   */
  const activeJobId = job?.jobId;

  useEffect(() => {
    if (!activeJobId) {
      return;
    }

    let cancelled = false;

    let timer: ReturnType<typeof setTimeout> | undefined;
    let cancelWait: (() => void) | undefined;

    const controller = new AbortController();

    /**
     * Wait with proper cancellation support.
     */
    const wait = (milliseconds: number): Promise<void> => {
      return new Promise((resolve) => {
        timer = setTimeout(() => {
          timer = undefined;
          cancelWait = undefined;
          resolve();
        }, milliseconds);

        cancelWait = () => {
          if (timer !== undefined) {
            clearTimeout(timer);
            timer = undefined;
          }

          cancelWait = undefined;
          resolve();
        };
      });
    };

    /**
     * Select a longer interval as polling continues.
     */
    const getPollingInterval = (attempts: number): number => {
      const intervalIndex = Math.min(
        Math.floor(attempts / 10),
        POLLING_INTERVALS.length - 1
      );

      return POLLING_INTERVALS[intervalIndex];
    };

    /**
     * Retrieve the completed enhancement result.
     */
    const retrieveResult = async (): Promise<void> => {
      let lastError: unknown;

      for (
        let attempt = 0;
        attempt < MAX_RESULT_RETRIES;
        attempt++
      ) {
        if (cancelled || controller.signal.aborted) {
          return;
        }

        try {
          const resultResponse =
            await imageEnhancerService.getEnhancementResult(
              activeJobId,
              controller.signal
            );

          if (cancelled || controller.signal.aborted) {
            return;
          }

          const resultData = resultResponse?.data;

          if (
            !resultData ||
            typeof resultData.downloadUrl !== "string" ||
            !resultData.downloadUrl.trim()
          ) {
            throw new Error(
              "Enhanced image download URL was not returned."
            );
          }

          const output = resultData.output;

          const fileName = output?.format
            ? `enhanced-image.${output.format}`
            : "enhanced-image";

          setResult({
            jobId: activeJobId,
            url: resultData.downloadUrl,
            fileName,
            ...(output?.format
              ? { format: output.format }
              : {}),
            ...(typeof output?.width === "number"
              ? { width: output.width }
              : {}),
            ...(typeof output?.height === "number"
              ? { height: output.height }
              : {}),
            ...(typeof output?.size === "number"
              ? { size: output.size }
              : {}),
          });

          setError(null);
          setStatus("completed");
          setJob(null);

          return;
        } catch (err) {
          if (
            cancelled ||
            controller.signal.aborted ||
            isAbortError(err)
          ) {
            return;
          }

          lastError = err;

          if (
            !isResultPendingError(err) ||
            attempt === MAX_RESULT_RETRIES - 1
          ) {
            throw err;
          }

          await wait(RESULT_RETRY_INTERVAL);
        }
      }

      if (lastError) {
        throw lastError;
      }
    };

    /**
     * Check the job status until completion or failure.
     */
    const poll = async () => {
      let attempts = 0;
      let consecutiveErrors = 0;

      try {
        while (
          !cancelled &&
          !controller.signal.aborted &&
          attempts < MAX_POLLING_ATTEMPTS
        ) {
          await wait(getPollingInterval(attempts));

          if (cancelled || controller.signal.aborted) {
            return;
          }

          attempts++;

          try {
            const response =
              await imageEnhancerService.getJobStatus(
                activeJobId,
                controller.signal
              );

            if (cancelled || controller.signal.aborted) {
              return;
            }

            const jobData = response?.data;

            if (!jobData) {
              throw new Error(
                "The server returned an invalid job status."
              );
            }

            consecutiveErrors = 0;

            const currentStatus = normalizeStatus(
              jobData.status
            );

            /**
             * Retrieve the result when processing is complete.
             */
            if (currentStatus === "completed") {
              await retrieveResult();
              return;
            }

            /**
             * Stop polling when the job fails.
             */
            if (currentStatus === "failed") {
              setError(
                jobData.error?.message ||
                  "Image enhancement failed. Please try again."
              );

              setStatus("failed");
              setJob(null);

              return;
            }

            /**
             * Update the current processing status.
             */
            setStatus(currentStatus);
          } catch (err) {
            if (
              cancelled ||
              controller.signal.aborted ||
              isAbortError(err)
            ) {
              return;
            }

            if (
              isRetryableStatusError(err) &&
              consecutiveErrors < MAX_STATUS_RETRIES
            ) {
              consecutiveErrors++;
              continue;
            }

            throw err;
          }
        }

        if (cancelled || controller.signal.aborted) {
          return;
        }

        setError(
          "Image processing is taking longer than expected. Please try again later."
        );

        setStatus("failed");
        setJob(null);
      } catch (err) {
        if (
          cancelled ||
          controller.signal.aborted ||
          isAbortError(err)
        ) {
          return;
        }

        setError(
          getErrorMessage(
            err,
            "Unable to retrieve image enhancement status."
          )
        );

        setStatus("failed");
        setJob(null);
      }
    };

    void poll();

    return () => {
      cancelled = true;
      controller.abort();
      cancelWait?.();

      if (timer !== undefined) {
        clearTimeout(timer);
        timer = undefined;
      }
    };
  }, [activeJobId]);

  /**
   * Reset the complete image enhancer state.
   */
  const reset = useCallback(() => {
    uploadControllerRef.current?.abort();
    uploadControllerRef.current = null;

    setFileState(null);
    setPreviewUrl(null);
    setResult(null);
    setError(null);
    setJob(null);
    setStatus("idle");
  }, []);

  return {
    file,
    previewUrl,
    result,
    settings,
    status,
    error,
    isLoading,
    setFile,
    updateSettings,
    enhanceImage,
    reset,
  };
}
