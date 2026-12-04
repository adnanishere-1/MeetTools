
import { useMemo } from "react";

// =====================================
// TYPES
// =====================================

export type ConversionErrorType =
  | "validation"
  | "unsupported_file"
  | "file_size"
  | "upload"
  | "conversion"
  | "processing"
  | "queue"
  | "network"
  | "server"
  | "expired"
  | "unknown";

interface ConversionErrorProps {
  error: string | Error | { message?: string; code?: string } | null;

  type?: ConversionErrorType;

  title?: string;

  onRetry?: () => void;

  onDismiss?: () => void;

  retrying?: boolean;

  className?: string;
}

// =====================================
// ERROR CONFIGURATION
// =====================================

interface ErrorConfig {
  title: string;
  description: string;
  icon: string;
}

const ERROR_CONFIG: Record<ConversionErrorType, ErrorConfig> = {
  validation: {
    title: "Invalid File",
    description: "Please check your selected file and try again.",
    icon: "!",
  },

  unsupported_file: {
    title: "Unsupported File Format",
    description: "The selected file format is not supported.",
    icon: "!",
  },

  file_size: {
    title: "File Too Large",
    description: "Your file exceeds the allowed upload size.",
    icon: "!",
  },

  upload: {
    title: "Upload Failed",
    description: "Your file could not be uploaded.",
    icon: "↑",
  },

  conversion: {
    title: "Conversion Failed",
    description: "We could not convert your file.",
    icon: "!",
  },

  processing: {
    title: "Processing Failed",
    description: "An error occurred while processing your document.",
    icon: "!",
  },

  queue: {
    title: "Job Submission Failed",
    description: "Your conversion job could not be submitted.",
    icon: "!",
  },

  network: {
    title: "Connection Problem",
    description: "Please check your internet connection and try again.",
    icon: "↔",
  },

  server: {
    title: "Server Error",
    description: "Something went wrong on our server.",
    icon: "!",
  },

  expired: {
    title: "Document Expired",
    description: "Your document is no longer available.",
    icon: "⌛",
  },

  unknown: {
    title: "Something Went Wrong",
    description: "An unexpected error occurred.",
    icon: "!",
  },
};

// =====================================
// ERROR MESSAGE HELPER
// =====================================

function getErrorMessage(
  error: ConversionErrorProps["error"]
): string | null {
  if (!error) {
    return null;
  }

  if (typeof error === "string") {
    return error.trim() || null;
  }

  if (error instanceof Error) {
    return error.message || null;
  }

  if (
    typeof error === "object" &&
    typeof error.message === "string"
  ) {
    return error.message.trim() || null;
  }

  return null;
}

// =====================================
// ERROR TYPE DETECTION
// =====================================

function detectErrorType(
  error: ConversionErrorProps["error"]
): ConversionErrorType {
  const message = getErrorMessage(error)?.toLowerCase() || "";

  if (
    message.includes("unsupported") ||
    message.includes("not supported") ||
    message.includes("invalid format")
  ) {
    return "unsupported_file";
  }

  if (
    message.includes("file size") ||
    message.includes("too large") ||
    message.includes("limit")
  ) {
    return "file_size";
  }

  if (
    message.includes("network") ||
    message.includes("connection") ||
    message.includes("timeout")
  ) {
    return "network";
  }

  if (
    message.includes("expired")
  ) {
    return "expired";
  }

  if (
    message.includes("upload")
  ) {
    return "upload";
  }

  if (
    message.includes("queue")
  ) {
    return "queue";
  }

  if (
    message.includes("validation") ||
    message.includes("invalid file")
  ) {
    return "validation";
  }

  if (
    message.includes("processing")
  ) {
    return "processing";
  }

  if (
    message.includes("conversion") ||
    message.includes("convert")
  ) {
    return "conversion";
  }

  return "unknown";
}

// =====================================
// COMPONENT
// =====================================

function ConversionError({
  error,
  type,
  title,
  onRetry,
  onDismiss,
  retrying = false,
  className = "",
}: ConversionErrorProps) {
  const errorMessage = useMemo(
    () => getErrorMessage(error),
    [error]
  );

  const detectedType = useMemo(
    () => type || detectErrorType(error),
    [type, error]
  );

  if (!errorMessage) {
    return null;
  }

  const config = ERROR_CONFIG[detectedType];

  const isRetryAllowed =
    typeof onRetry === "function" &&
    detectedType !== "expired" &&
    detectedType !== "unsupported_file" &&
    detectedType !== "validation" &&
    detectedType !== "file_size";

  return (
    <section
      className={`w-full rounded-xl border border-red-200 bg-white p-5 shadow-sm ${className}`}
      role="alert"
      aria-live="assertive"
    >
      {/* Header */}
      <div className="flex items-start gap-3">
        <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-red-100 text-lg font-bold text-red-700">
          {config.icon}
        </div>

        <div className="min-w-0 flex-1">
          <h3 className="text-base font-semibold text-red-800">
            {title || config.title}
          </h3>

          <p className="mt-1 text-sm text-gray-600">
            {config.description}
          </p>
        </div>

        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            disabled={retrying}
            aria-label="Dismiss error"
            className="rounded-lg px-2 py-1 text-gray-400 hover:bg-gray-100 hover:text-gray-700 disabled:opacity-50"
          >
            ✕
          </button>
        )}
      </div>

      {/* Actual Error */}
      <div className="mt-4 rounded-lg bg-red-50 p-3">
        <p className="break-words text-sm text-red-800">
          {errorMessage}
        </p>
      </div>

      {/* Actions */}
      {isRetryAllowed && (
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onRetry}
            disabled={retrying}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-red-600 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {retrying ? (
              <>
                <span
                  className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent"
                  aria-hidden="true"
                />
                Retrying...
              </>
            ) : (
              "Try Again"
            )}
          </button>
        </div>
      )}

      {/* Guidance */}
      {detectedType === "expired" && (
        <p className="mt-4 text-sm text-gray-600">
          Please upload your original file again to start a new conversion.
        </p>
      )}

      {(detectedType === "validation" ||
        detectedType === "unsupported_file" ||
        detectedType === "file_size") && (
        <p className="mt-4 text-sm text-gray-600">
          Check the file format and size requirements before uploading again.
        </p>
      )}

      {detectedType === "network" && (
        <p className="mt-4 text-sm text-gray-600">
          Check your internet connection before trying again.
        </p>
      )}
    </section>
  );
}

export default ConversionError;
