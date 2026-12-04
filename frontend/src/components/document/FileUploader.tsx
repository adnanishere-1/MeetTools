
"use client";

import { useCallback, useRef, useState } from "react";

// =====================================
// TYPES
// =====================================

interface FileUploaderProps {
  onFileSelect: (file: File) => void;
  accept?: string[];
  maxSizeMB?: number;
  selectedFile?: File | null;
  disabled?: boolean;
  error?: string | null;
  title?: string;
  description?: string;
  onRemove?: () => void;
}

interface ValidationResult {
  valid: boolean;
  error?: string;
}

// =====================================
// DEFAULT VALUES
// =====================================

const DEFAULT_ACCEPTED_TYPES = [
  ".pdf",
  ".doc",
  ".docx",
  ".jpg",
  ".jpeg",
  ".png",
  ".ppt",
  ".pptx",
  ".xls",
  ".xlsx",
  ".csv",
  ".html",
];

const DEFAULT_MAX_SIZE_MB = 25;

// =====================================
// MIME TYPE MAPPING
// =====================================

const MIME_TYPE_MAP: Record<string, string[]> = {
  ".xls": ["application/vnd.ms-excel"],
  ".xlsx": [
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ],
  ".csv": [
    "text/csv",
    "application/csv",
    "application/vnd.ms-excel",
    "text/plain",
  ],
};

// =====================================
// ICONS
// =====================================

function UploadIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-8 w-8"
      aria-hidden="true"
    >
      <path d="M12 16V4" />
      <path d="m7 9 5-5 5 5" />
      <path d="M20 16.5v2A1.5 1.5 0 0 1 18.5 20h-13A1.5 1.5 0 0 1 4 18.5v-2" />
    </svg>
  );
}

function FileIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-7 w-7"
      aria-hidden="true"
    >
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <path d="M14 2v6h6" />
      <path d="M8 13h8" />
      <path d="M8 17h8" />
    </svg>
  );
}

function RemoveIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4"
      aria-hidden="true"
    >
      <path d="M3 6h18" />
      <path d="M8 6V4h8v2" />
      <path d="m19 6-1 14H6L5 6" />
      <path d="M10 11v5M14 11v5" />
    </svg>
  );
}

function CheckIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-4 w-4"
      aria-hidden="true"
    >
      <path d="m5 12 4 4L19 6" />
    </svg>
  );
}

// =====================================
// COMPONENT
// =====================================

function FileUploader({
  onFileSelect,
  accept = DEFAULT_ACCEPTED_TYPES,
  maxSizeMB = DEFAULT_MAX_SIZE_MB,
  selectedFile = null,
  disabled = false,
  error = null,
  title = "Upload your file",
  description = "Drag and drop your file here, or browse",
  onRemove,
}: FileUploaderProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);

  // =====================================
  // ACCEPTED FORMATS
  // =====================================

  const normalizedAccept = accept.map((item) => item.toLowerCase().trim());

  const allowedExtensions = normalizedAccept.filter((item) =>
    item.startsWith(".")
  );

  const allowedMimeTypes = normalizedAccept.filter((item) =>
    item.includes("/")
  );

  const acceptAttribute = normalizedAccept.join(",");

  // =====================================
  // FILE VALIDATION
  // =====================================

  const validateFile = useCallback(
    (file: File): ValidationResult => {
      if (!(file instanceof File)) {
        return {
          valid: false,
          error: "Please select a valid file.",
        };
      }

      if (file.size <= 0) {
        return {
          valid: false,
          error: "Empty files are not allowed.",
        };
      }

      const maxSizeBytes = maxSizeMB * 1024 * 1024;

      if (file.size > maxSizeBytes) {
        return {
          valid: false,
          error: `File size must not exceed ${maxSizeMB} MB.`,
        };
      }

      const extension = `.${file.name.split(".").pop()?.toLowerCase()}`;

      const extensionMatches = allowedExtensions.includes(extension);

      const mimeTypesForExtension = MIME_TYPE_MAP[extension] || [];

      const mimeMatches =
        allowedMimeTypes.includes(file.type.toLowerCase()) ||
        mimeTypesForExtension.includes(file.type.toLowerCase());

      // Accept if extension matches OR MIME type matches.
      if (!extensionMatches && !mimeMatches) {
        const formats = allowedExtensions.length
          ? allowedExtensions.join(", ")
          : allowedMimeTypes.join(", ");

        return {
          valid: false,
          error: `Allowed formats: ${formats}`,
        };
      }

      return { valid: true };
    },
    [allowedExtensions, allowedMimeTypes, maxSizeMB]
  );

  // =====================================
  // HANDLE FILE
  // =====================================

  const handleFile = useCallback(
    (file?: File) => {
      if (!file || disabled) return;

      setValidationError(null);

      const result = validateFile(file);

      if (!result.valid) {
        setValidationError(result.error ?? "Invalid file selected.");

        if (inputRef.current) {
          inputRef.current.value = "";
        }

        return;
      }

      onFileSelect(file);
    },
    [disabled, onFileSelect, validateFile]
  );

  // =====================================
  // FILE INPUT CHANGE
  // =====================================

  const handleInputChange = (
    event: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = event.target.files?.[0];

    handleFile(file);

    // Allows selecting the same file again.
    event.target.value = "";
  };

  // =====================================
  // DRAG EVENTS
  // =====================================

  const handleDragOver = (
    event: React.DragEvent<HTMLDivElement>
  ) => {
    event.preventDefault();

    if (!disabled) {
      setIsDragging(true);
    }
  };

  const handleDragLeave = (
    event: React.DragEvent<HTMLDivElement>
  ) => {
    event.preventDefault();

    const relatedTarget = event.relatedTarget;

    if (
      !relatedTarget ||
      !event.currentTarget.contains(relatedTarget as Node)
    ) {
      setIsDragging(false);
    }
  };

  const handleDrop = (
    event: React.DragEvent<HTMLDivElement>
  ) => {
    event.preventDefault();
    setIsDragging(false);

    if (disabled) return;

    const files = event.dataTransfer.files;

    if (files.length > 1) {
      setValidationError("Please select only one file.");
      return;
    }

    handleFile(files[0]);
  };

  // =====================================
  // OPEN FILE PICKER
  // =====================================

  const openFilePicker = () => {
    if (!disabled) {
      inputRef.current?.click();
    }
  };

  // =====================================
  // REMOVE FILE
  // =====================================

  const handleRemove = () => {
    if (disabled) return;

    setValidationError(null);
    onRemove?.();

    if (inputRef.current) {
      inputRef.current.value = "";
    }
  };

  // =====================================
  // FORMAT FILE SIZE
  // =====================================

  const formatFileSize = (size: number): string => {
    if (size < 1024) {
      return `${size} Bytes`;
    }

    if (size < 1024 * 1024) {
      return `${(size / 1024).toFixed(2)} KB`;
    }

    return `${(size / (1024 * 1024)).toFixed(2)} MB`;
  };

  // =====================================
  // DISPLAY ERROR
  // =====================================

  const displayedError = validationError || error;

  const fileExtension =
    selectedFile?.name.split(".").pop()?.toUpperCase() || "FILE";

  // =====================================
  // RENDER
  // =====================================

  return (
    <div className="w-full">
      <input
        ref={inputRef}
        type="file"
        accept={acceptAttribute}
        className="hidden"
        disabled={disabled}
        onChange={handleInputChange}
        aria-label="Choose a file to upload"
      />

      {!selectedFile ? (
        <div
          role="button"
          tabIndex={disabled ? -1 : 0}
          aria-disabled={disabled}
          aria-label="Upload file. Click or drag and drop a file here."
          onClick={openFilePicker}
          onKeyDown={(event) => {
            if (
              !disabled &&
              (event.key === "Enter" || event.key === " ")
            ) {
              event.preventDefault();
              openFilePicker();
            }
          }}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          className={`
            group relative flex min-h-64 w-full
            flex-col items-center justify-center
            overflow-hidden rounded-2xl border-2 border-dashed
            p-6 text-center transition-all duration-300 sm:p-9
            ${
              isDragging
                ? "scale-[1.01] border-[#fb8500] bg-[#fb8500]/10 shadow-lg shadow-[#fb8500]/10"
                : "border-[#fb8500]/30 bg-[#fffaf6] hover:border-[#fb8500] hover:bg-[#fff7f2] hover:shadow-lg hover:shadow-[#fb8500]/5"
            }
            ${
              disabled
                ? "cursor-not-allowed opacity-50"
                : "cursor-pointer"
            }
          `}
        >
          <div className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-[#fb8500]/5 transition-transform duration-500 group-hover:scale-150" />

          <div className="pointer-events-none absolute -bottom-12 -left-12 h-36 w-36 rounded-full bg-[#fb8500]/5 transition-transform duration-500 group-hover:scale-150" />

          <div
            className={`
              relative mb-5 flex h-16 w-16 items-center
              justify-center rounded-2xl transition-all duration-300
              ${
                isDragging
                  ? "scale-110 bg-[#fb8500] text-white"
                  : "bg-[#fb8500]/10 text-[#fb8500] group-hover:-translate-y-1 group-hover:bg-[#fb8500] group-hover:text-white"
              }
            `}
          >
            <UploadIcon />
          </div>

          <h3 className="relative text-lg font-extrabold text-[#202020]">
            {isDragging ? "Drop your file here" : title}
          </h3>

          <p className="relative mt-2 max-w-sm text-sm leading-relaxed text-[#777777]">
            {isDragging
              ? "Release your file to select it."
              : description}
          </p>

          <span className="relative mt-5 inline-flex items-center gap-2 rounded-xl bg-[#fb8500] px-6 py-3 text-sm font-bold text-white shadow-md shadow-[#fb8500]/20 transition-all duration-300 group-hover:-translate-y-0.5 group-hover:bg-[#e87500] group-hover:shadow-lg">
            <UploadIcon />
            Browse Files
          </span>

          <div className="relative mt-6 flex flex-wrap items-center justify-center gap-x-3 gap-y-2">
            <span className="rounded-full border border-[#fb8500]/15 bg-white px-3 py-1 text-[10px] font-bold text-[#777777]">
              Supported: {allowedExtensions.join(", ")}
            </span>

            <span className="rounded-full border border-[#fb8500]/15 bg-white px-3 py-1 text-[10px] font-bold text-[#777777]">
              Max {maxSizeMB} MB
            </span>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-4 rounded-2xl border border-[#fb8500]/25 bg-white p-4 shadow-sm transition-all duration-300 hover:shadow-md sm:flex-row sm:items-center sm:justify-between sm:p-5">
          <div className="flex min-w-0 items-center gap-4">
            <div className="relative flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#fb8500]/10 text-[#fb8500]">
              <FileIcon />

              <span className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full border-2 border-white bg-green-500 text-white">
                <CheckIcon />
              </span>
            </div>

            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-extrabold text-[#202020]">
                {selectedFile.name}
              </p>

              <div className="mt-1.5 flex flex-wrap items-center gap-2">
                <span className="rounded-md bg-[#fb8500]/10 px-2 py-0.5 text-[10px] font-extrabold text-[#e87500]">
                  {fileExtension}
                </span>

                <span className="text-xs text-[#888888]">
                  {formatFileSize(selectedFile.size)}
                </span>

                <span className="flex items-center gap-1 text-[10px] font-bold text-green-600">
                  <CheckIcon />
                  Ready
                </span>
              </div>
            </div>
          </div>

          {onRemove && (
            <button
              type="button"
              onClick={handleRemove}
              disabled={disabled}
              aria-label="Remove selected file"
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl border border-red-100 bg-red-50 px-4 py-2.5 text-xs font-bold text-red-600 transition-all hover:border-red-200 hover:bg-red-100 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
            >
              <RemoveIcon />
              Remove File
            </button>
          )}
        </div>
      )}

      {displayedError && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="mt-0.5 h-4 w-4 shrink-0"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="10" />
            <path d="M12 8v4M12 16h.01" />
          </svg>

          <span>{displayedError}</span>
        </div>
      )}
    </div>
  );
}

export default FileUploader;
