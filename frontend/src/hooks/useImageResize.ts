
"use client";

import {
  useState,
  useCallback,
  useEffect,
  useRef,
} from "react";

import axios from "axios";
import { toast } from "sonner";

import {
  imageService,
  type ResizeOptions as BaseResizeOptions,
} from "../services/imageService";

export interface ResizeOptions extends BaseResizeOptions {
  targetKb?: number;
}

type ResizeStatus =
  | "idle"
  | "uploading"
  | "processing"
  | "completed"
  | "failed";

interface JobResult {
  status?: string;
  jobId?: string;
  failedReason?: string;
  [key: string]: unknown;
}

interface ImageDimensions {
  width: number;
  height: number;
}

// Adaptive polling configuration
const POLLING_INTERVALS = [
  3000,
  5000,
  8000,
];

const MAX_POLLING_ATTEMPTS = 60;
const MAX_STATUS_RETRIES = 3;

function getImageDimensions(file: File): Promise<ImageDimensions> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    const objectUrl = URL.createObjectURL(file);

    image.onload = () => {
      const dimensions = {
        width: image.naturalWidth,
        height: image.naturalHeight,
      };

      URL.revokeObjectURL(objectUrl);
      resolve(dimensions);
    };

    image.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error("Unable to read image dimensions."));
    };

    image.src = objectUrl;
  });
}

async function getResizeOptions(
  file: File,
  options: ResizeOptions
): Promise<ResizeOptions> {
  if (options.maintainAspectRatio === false) {
    return options;
  }

  const hasWidth =
    options.width !== undefined &&
    Number.isFinite(options.width) &&
    options.width > 0;

  const hasHeight =
    options.height !== undefined &&
    Number.isFinite(options.height) &&
    options.height > 0;

  if (!hasWidth && !hasHeight) {
    return {
      ...options,
      maintainAspectRatio: true,
    };
  }

  const original = await getImageDimensions(file);
  const aspectRatio = original.width / original.height;

  let width = options.width;
  let height = options.height;

  if (hasWidth && !hasHeight) {
    height = Math.round(width! / aspectRatio);
  } else if (!hasWidth && hasHeight) {
    width = Math.round(height! * aspectRatio);
  } else if (hasWidth && hasHeight) {
    height = Math.round(width! / aspectRatio);
  }

  return {
    ...options,
    width,
    height,
    maintainAspectRatio: true,
  };
}

function getErrorMessage(
  error: unknown,
  fallback: string
): string {
  if (axios.isAxiosError(error)) {
    return (
      error.response?.data?.error?.message ||
      error.response?.data?.message ||
      error.message ||
      fallback
    );
  }

  if (error instanceof Error) {
    return error.message;
  }

  return fallback;
}

function isRetryableStatusError(error: unknown): boolean {
  if (!axios.isAxiosError(error)) {
    return false;
  }

  const status = error.response?.status;

  return (
    !status ||
    status === 408 ||
    status === 429 ||
    status >= 500
  );
}

export function useImageResize() {
  const [loading, setLoading] = useState(false);

  const [status, setStatus] =
    useState<ResizeStatus>("idle");

  const [progressMessage, setProgressMessage] =
    useState("");

  const [result, setResult] =
    useState<JobResult | null>(null);

  const [error, setError] =
    useState<string | null>(null);

  const timerRef =
    useRef<ReturnType<typeof setTimeout> | null>(null);

  const mountedRef = useRef(true);
  const requestIdRef = useRef(0);
  const busyRef = useRef(false);

  const stopPolling = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;
      requestIdRef.current += 1;
      busyRef.current = false;
      stopPolling();
    };
  }, [stopPolling]);

  // Adaptive polling with bounded retries and timeout
  const pollJobStatus = useCallback(
    (jobId: string, requestId: number) => {
      let attempts = 0;
      let consecutiveErrors = 0;

      const isCurrentRequest = () =>
        mountedRef.current &&
        requestId === requestIdRef.current;

      const scheduleNextCheck = (delay: number) => {
        if (!isCurrentRequest()) {
          return;
        }

        timerRef.current = setTimeout(
          checkStatus,
          delay
        );
      };

      const finishWithError = (message: string) => {
        if (!isCurrentRequest()) {
          return;
        }

        stopPolling();

        setError(message);
        setStatus("failed");
        setLoading(false);

        setProgressMessage(
          "Unable to check image processing status."
        );

        toast.error("Status check failed", {
          description: message,
        });

        busyRef.current = false;
      };

      const checkStatus = async () => {
        if (!isCurrentRequest()) {
          return;
        }

        timerRef.current = null;

        if (attempts >= MAX_POLLING_ATTEMPTS) {
          finishWithError(
            "Image processing timed out. Please try again."
          );
          return;
        }

        attempts += 1;

        try {
          const rawData =
            await imageService.checkJobStatus(jobId);

          if (!isCurrentRequest()) {
            return;
          }

          const data = rawData as JobResult;

          consecutiveErrors = 0;

          if (data.status === "completed") {
            stopPolling();

            setResult(data);
            setStatus("completed");
            setLoading(false);
            setError(null);

            setProgressMessage(
              "Image processed successfully!"
            );

            busyRef.current = false;
            return;
          }

          if (data.status === "failed") {
            stopPolling();

            const failMsg =
              data.failedReason ||
              "Image processing failed.";

            setError(failMsg);
            setStatus("failed");
            setLoading(false);

            setProgressMessage(
              "Image processing failed."
            );

            toast.error("Image processing failed", {
              description: failMsg,
            });

            busyRef.current = false;
            return;
          }

          setStatus("processing");

          setProgressMessage(
            data.status === "waiting" ||
              data.status === "queued"
              ? "wait..."
              : "Background processing your image..."
          );

          const intervalIndex = Math.min(
            Math.floor(attempts / 10),
            POLLING_INTERVALS.length - 1
          );

          scheduleNextCheck(
            POLLING_INTERVALS[intervalIndex]
          );
        } catch (err: unknown) {
          if (!isCurrentRequest()) {
            return;
          }

          if (
            isRetryableStatusError(err) &&
            consecutiveErrors < MAX_STATUS_RETRIES
          ) {
            consecutiveErrors += 1;

            scheduleNextCheck(
              POLLING_INTERVALS[
                Math.min(
                  consecutiveErrors - 1,
                  POLLING_INTERVALS.length - 1
                )
              ]
            );

            return;
          }

          finishWithError(
            getErrorMessage(
              err,
              "Error checking job status."
            )
          );
        }
      };

      // First status check after 3 seconds
      scheduleNextCheck(POLLING_INTERVALS[0]);
    },
    [stopPolling]
  );

  // Upload image and start backend processing
  const handleResize = useCallback(
    async (
      file: File,
      options: ResizeOptions
    ): Promise<void> => {
      if (busyRef.current) {
        return;
      }

      if (!file) {
        const errMsg = "Please select an image first.";

        setError(errMsg);
        setStatus("failed");
        toast.warning(errMsg);
        return;
      }

      busyRef.current = true;

      requestIdRef.current += 1;

      const requestId = requestIdRef.current;

      stopPolling();

      setLoading(true);
      setStatus("uploading");
      setError(null);
      setResult(null);

      setProgressMessage(
        "Reading image dimensions..."
      );

      try {
        const finalOptions = await getResizeOptions(
          file,
          options
        );

        if (
          !mountedRef.current ||
          requestId !== requestIdRef.current
        ) {
          return;
        }

        setProgressMessage("Uploading image...");

        const response =
          await imageService.resizeImage(
            file,
            finalOptions
          );

        if (
          !mountedRef.current ||
          requestId !== requestIdRef.current
        ) {
          return;
        }

        const jobId = response.jobId;

        if (!jobId) {
          throw new Error(
            "Backend did not return a job ID."
          );
        }

        setStatus("processing");

        setProgressMessage(
          "Image processing in background..."
        );

        pollJobStatus(String(jobId), requestId);
      } catch (err: unknown) {
        if (
          !mountedRef.current ||
          requestId !== requestIdRef.current
        ) {
          return;
        }

        if (axios.isAxiosError(err)) {
          const status = err.response?.status;

          const serverMessage =
            err.response?.data?.error?.message ||
            err.response?.data?.message ||
            err.response?.data?.error;

          if (status === 429) {
            toast.error("Too Many Requests", {
              description:
                serverMessage ||
                "You have reached your request limit. Please try again later.",
            });

            setError("Rate limit reached");
            setStatus("failed");
            setLoading(false);
            busyRef.current = false;
            return;
          }
        }

        const message = getErrorMessage(
          err,
          "Failed to upload or process image."
        );

        setError(message);
        setStatus("failed");
        setLoading(false);

        setProgressMessage(
          "Image upload or processing request failed."
        );

        toast.error("Operation failed", {
          description: message,
        });

        busyRef.current = false;
      }
    },
    [pollJobStatus, stopPolling]
  );

  // Reset hook to initial state
  const resetResize = useCallback(() => {
    requestIdRef.current += 1;

    stopPolling();
    busyRef.current = false;

    setLoading(false);
    setStatus("idle");
    setProgressMessage("");
    setResult(null);
    setError(null);
  }, [stopPolling]);

  return {
    handleResize,
    loading,
    status,
    progressMessage,
    result,
    error,
    resetResize,
  };
}
