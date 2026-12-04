
import type { ReactNode } from "react";

// =====================================
// TYPES
// =====================================

export type DocumentStatus =
  | "pending"
  | "processing"
  | "completed"
  | "failed"
  | "expired";

interface ConversionProgressProps {
  status: DocumentStatus | null;
  progress?: number | null;
  fileName?: string;
  title?: string;
  description?: string;
  error?: string | null;
  className?: string;
}

// =====================================
// STATUS CONFIGURATION
// =====================================

interface StatusConfig {
  label: string;
  description: string;
  icon: ReactNode;
  color: string;
  background: string;
}

const STATUS_CONFIG: Record<DocumentStatus, StatusConfig> = {
  pending: {
    label: "Waiting for Processing",
    description: "Your file is waiting for a worker to process it.",
    icon: (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </svg>
    ),
    color: "text-amber-700",
    background: "bg-amber-100",
  },

  processing: {
    label: "Processing",
    description: "Your file is being converted. Please wait.",
    icon: (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M12 2v4" />
        <path d="m16.2 7.8 2.8-2.8" />
        <path d="M18 12h4" />
        <path d="m16.2 16.2 2.8 2.8" />
        <path d="M12 18v4" />
        <path d="m7.8 16.2-2.8 2.8" />
        <path d="M2 12h4" />
        <path d="m7.8 7.8-2.8-2.8" />
      </svg>
    ),
    color: "text-blue-700",
    background: "bg-blue-100",
  },

  completed: {
    label: "Conversion Completed",
    description: "Your file has been successfully converted.",
    icon: (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="m5 12 4 4L19 6" />
      </svg>
    ),
    color: "text-green-700",
    background: "bg-green-100",
  },

  failed: {
    label: "Conversion Failed",
    description: "Something went wrong while converting your file.",
    icon: (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="9" />
        <path d="m15 9-6 6" />
        <path d="m9 9 6 6" />
      </svg>
    ),
    color: "text-red-700",
    background: "bg-red-100",
  },

  expired: {
    label: "Document Expired",
    description: "This document is no longer available.",
    icon: (
      <svg
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="12" cy="12" r="9" />
        <path d="M12 7v5l3 2" />
      </svg>
    ),
    color: "text-gray-700",
    background: "bg-gray-100",
  },
};

// =====================================
// COMPONENT
// =====================================

function ConversionProgress({
  status,
  progress,
  fileName,
  title = "Conversion Progress",
  description,
  error,
  className = "",
}: ConversionProgressProps) {
  // No conversion started yet.
  if (!status) {
    return null;
  }

  const config = STATUS_CONFIG[status];

  // Backend progress is optional.
  // Do not invent progress when backend does not provide it.
  const hasProgress =
    typeof progress === "number" &&
    Number.isFinite(progress);

  const safeProgress = hasProgress
    ? Math.min(100, Math.max(0, progress))
    : null;

  const isActive =
    status === "pending" || status === "processing";

  const isTerminal =
    status === "completed" ||
    status === "failed" ||
    status === "expired";

  const statusDescription =
    description || config.description;

  return (
    <section
      className={`w-full rounded-xl border border-gray-200 bg-white p-5 shadow-sm ${className}`}
      aria-label="Document conversion progress"
      aria-live="polite"
    >
      {/* Header */}
      <div className="mb-5 flex items-start justify-between gap-4">
        <div>
          <h3 className="text-lg font-semibold text-gray-900">
            {title}
          </h3>

          {fileName && (
            <p className="mt-1 break-all text-sm text-gray-500">
              {fileName}
            </p>
          )}
        </div>

        <span
          className={`inline-flex shrink-0 items-center gap-2 rounded-full px-3 py-1.5 text-xs font-semibold ${config.background} ${config.color}`}
        >
          <span className="h-2 w-2 rounded-full bg-current" />
          {config.label}
        </span>
      </div>

      {/* Status */}
      <div className="flex items-start gap-3">
        <div
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full p-2.5 ${config.background} ${config.color}`}
        >
          <span
            className={
              status === "processing"
                ? "animate-spin"
                : ""
            }
          >
            {config.icon}
          </span>
        </div>

        <div className="min-w-0 flex-1">
          <p className="font-medium text-gray-800">
            {config.label}
          </p>

          <p className="mt-1 text-sm text-gray-500">
            {statusDescription}
          </p>
        </div>
      </div>

      {/* Progress bar */}
      {isActive && (
        <div className="mt-6">
          <div className="mb-2 flex items-center justify-between gap-3">
            <span className="text-sm font-medium text-gray-700">
              {status === "pending"
                ? "Waiting for processing"
                : "Conversion progress"}
            </span>

            {safeProgress !== null && (
              <span className="text-sm font-semibold tabular-nums text-gray-700">
                {Math.round(safeProgress)}%
              </span>
            )}
          </div>

          <div
            className="h-2.5 w-full overflow-hidden rounded-full bg-gray-100"
            role="progressbar"
            aria-label="Conversion progress"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={
              safeProgress !== null
                ? Math.round(safeProgress)
                : undefined
            }
            aria-valuetext={
              safeProgress !== null
                ? `${Math.round(safeProgress)} percent`
                : status === "pending"
                  ? "Waiting in queue"
                  : "Processing"
            }
          >
            {safeProgress !== null ? (
              <div
                className="h-full rounded-full bg-blue-600 transition-all duration-500"
                style={{ width: `${safeProgress}%` }}
              />
            ) : (
              <div className="h-full w-1/3 animate-pulse rounded-full bg-blue-600" />
            )}
          </div>

          {status === "pending" && (
            <p className="mt-2 text-xs text-gray-400">
              Your conversion will start when a worker becomes available.
            </p>
          )}
        </div>
      )}

      {/* Completed */}
      {status === "completed" && (
        <div className="mt-5 rounded-lg bg-green-50 p-3">
          <p className="text-sm font-medium text-green-800">
            Your conversion is complete. Your converted file is ready.
          </p>
        </div>
      )}

      {/* Failed */}
      {status === "failed" && (
        <div
          className="mt-5 rounded-lg bg-red-50 p-3"
          role="alert"
        >
          <p className="text-sm font-medium text-red-800">
            {error || "The conversion could not be completed."}
          </p>
        </div>
      )}

      {/* Expired */}
      {status === "expired" && (
        <div className="mt-5 rounded-lg bg-gray-100 p-3">
          <p className="text-sm text-gray-700">
            {error || "This document has expired. Please upload your file again."}
          </p>
        </div>
      )}

      {/* Terminal status without extra progress */}
      {isTerminal && safeProgress !== null && status === "completed" && (
        <p className="mt-3 text-right text-xs font-medium text-green-700">
          100% complete
        </p>
      )}
    </section>
  );
}

export default ConversionProgress;
