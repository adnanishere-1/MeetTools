
"use client";

import { useEffect, useRef, useState } from "react";
import type { DocumentFile } from "@/services/document/document.types";

interface ConversionResultProps {
  outputFiles: DocumentFile[];
  title?: string;
  description?: string;
  status?: "completed" | "expired";
  error?: string | null;
  className?: string;
  onConvertAnother?: () => void;
  convertAnotherLabel?: string;
  downloadLabel?: string;
}

interface DownloadButtonProps {
  fileName: string;
  isDownloading: boolean;
  onClick: () => void;
  label?: string;
}

export function DownloadButton({
  fileName,
  isDownloading,
  onClick,
  label = "Download",
}: DownloadButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={isDownloading}
      className="inline-flex h-10 w-auto min-w-[130px] shrink-0 items-center justify-center gap-2 rounded-lg bg-[#fb8500] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#e87500] focus:outline-none focus:ring-2 focus:ring-[#fb8500] focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
      aria-label={`Download ${fileName}`}
    >
      {isDownloading ? (
        <>
          <span
            className="h-[16px] w-[16px] shrink-0 animate-spin rounded-full border-2 border-white border-t-transparent"
            aria-hidden="true"
          />
          Downloading...
        </>
      ) : (
        <>
          <svg
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className="h-4 w-4 shrink-0"
            aria-hidden="true"
          >
            <path d="M12 3v12" />
            <path d="m7 10 5 5 5-5" />
            <path d="M4 17v3h16v-3" />
          </svg>
          {label}
        </>
      )}
    </button>
  );
}

const formatFileSize = (size: number): string => {
  if (!Number.isFinite(size) || size < 0) {
    return "Unknown size";
  }

  if (size < 1024) return `${size} Bytes`;

  if (size < 1024 * 1024) {
    return `${(size / 1024).toFixed(2)} KB`;
  }

  if (size < 1024 * 1024 * 1024) {
    return `${(size / (1024 * 1024)).toFixed(2)} MB`;
  }

  return `${(size / (1024 * 1024 * 1024)).toFixed(2)} GB`;
};

const getFileExtension = (file: DocumentFile): string => {
  return (
    file.format?.toUpperCase() ||
    file.fileName.split(".").pop()?.toUpperCase() ||
    "FILE"
  );
};

function SuccessIcon({ className = "h-7 w-7" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="m5 12 4 4L19 6" />
    </svg>
  );
}

function FileIcon({ className = "h-7 w-7" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <path d="M14 2v6h6" />
      <path d="M8 13h8M8 17h8" />
    </svg>
  );
}

function BackToToolButton({
  onClick,
}: {
  onClick?: () => void;
}) {
  if (!onClick) return null;

  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex h-9 items-center justify-center gap-2 rounded-lg border border-[#fb8500]/30 bg-white px-3.5 text-xs font-semibold text-[#fb8500] transition hover:bg-[#fff0df] active:scale-[0.98] focus:outline-none focus:ring-2 focus:ring-[#fb8500] focus:ring-offset-2"
    >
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
        <path d="m15 18-6-6 6-6" />
      </svg>
      Back to Tool
    </button>
  );
}

function ConversionResult({
  outputFiles,
  title = "Conversion Completed!",
  description = "Your document has been successfully converted and is ready to download.",
  status = "completed",
  error,
  className = "",
  onConvertAnother,
  downloadLabel,
}: ConversionResultProps) {
  const [downloading, setDownloading] = useState<string[]>([]);
  const [downloadErrors, setDownloadErrors] = useState<
    Record<string, string>
  >({});

  // Automatically scroll to the result when this component appears.
  const resultRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const scrollToResult = () => {
      resultRef.current?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    };

    // Wait for the result to render before scrolling.
    const frameId = window.requestAnimationFrame(scrollToResult);

    return () => {
      window.cancelAnimationFrame(frameId);
    };
  }, []);

  const handleDownload = async (
    url: string,
    fileName: string,
    fileKey: string
  ) => {
    if (downloading.includes(fileKey)) return;

    setDownloading((current) =>
      current.includes(fileKey) ? current : [...current, fileKey]
    );

    setDownloadErrors((current) => {
      const updated = { ...current };
      delete updated[fileKey];
      return updated;
    });

    let objectUrl: string | null = null;

    try {
      const response = await fetch(url);

      if (!response.ok) {
        throw new Error(`Download failed (${response.status}).`);
      }

      const blob = await response.blob();

      if (!blob.size) {
        throw new Error("The downloaded file is empty.");
      }

      objectUrl = URL.createObjectURL(blob);

      const link = document.createElement("a");
      link.href = objectUrl;
      link.download = fileName;
      link.style.display = "none";

      document.body.appendChild(link);
      link.click();
      link.remove();

      const urlToRevoke = objectUrl;

      window.setTimeout(() => {
        URL.revokeObjectURL(urlToRevoke);
      }, 1000);

      objectUrl = null;
    } catch (downloadError) {
      console.error("Document download error:", downloadError);

      setDownloadErrors((current) => ({
        ...current,
        [fileKey]:
          downloadError instanceof Error
            ? downloadError.message
            : "Download failed. Please try again.",
      }));
    } finally {
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }

      setDownloading((current) =>
        current.filter((item) => item !== fileKey)
      );
    }
  };

  // Expired document
  if (status === "expired") {
    return (
      <section
        ref={resultRef}
        className={`mx-auto w-full max-w-3xl scroll-mt-6 overflow-hidden rounded-3xl border border-[#eee5de] bg-white shadow-[0_15px_45px_rgba(30,20,10,0.06)] ${className}`}
        aria-live="polite"
      >
        <div className="h-1.5 w-full bg-gradient-to-r from-[#fb8500] to-[#ffbd69]" />

        <div className="px-6 py-8 text-center sm:px-10 sm:py-10">
          <div className="mb-5 flex justify-start">
            <BackToToolButton onClick={onConvertAnother} />
          </div>

          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-3xl bg-amber-50 text-amber-600">
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              className="h-9 w-9"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="9" />
              <path d="M12 7v5l3 2" />
            </svg>
          </div>

          <p className="mt-6 text-xs font-bold tracking-[0.16em] text-amber-600">
            DOCUMENT UNAVAILABLE
          </p>

          <h3 className="mt-3 text-2xl font-extrabold tracking-tight text-gray-900">
            Document Expired
          </h3>

          <p className="mx-auto mt-3 max-w-md text-sm leading-7 text-gray-500">
            {error ||
              "This document is no longer available. Please upload your file and convert it again."}
          </p>
        </div>
      </section>
    );
  }

  // No output files
  if (!Array.isArray(outputFiles) || outputFiles.length === 0) {
    return (
      <section
        ref={resultRef}
        className={`mx-auto w-full max-w-3xl scroll-mt-6 overflow-hidden rounded-3xl border border-[#eee5de] bg-white shadow-[0_15px_45px_rgba(30,20,10,0.06)] ${className}`}
        aria-live="polite"
      >
        <div className="h-1.5 w-full bg-gradient-to-r from-[#fb8500] to-[#ffbd69]" />

        <div className="px-6 py-8 text-center sm:px-10 sm:py-10">
          <div className="mb-5 flex justify-start">
            <BackToToolButton onClick={onConvertAnother} />
          </div>

          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-3xl bg-gray-100 text-gray-500">
            <FileIcon className="h-9 w-9" />
          </div>

          <p className="mt-6 text-xs font-bold tracking-[0.16em] text-gray-500">
            NO FILES RECEIVED
          </p>

          <h3 className="mt-3 text-2xl font-extrabold tracking-tight text-gray-900">
            No Output Files Available
          </h3>

          <p className="mx-auto mt-3 max-w-md text-sm leading-7 text-gray-500">
            {error ||
              "The conversion was completed, but no output files were returned by the server."}
          </p>
        </div>
      </section>
    );
  }

  // Success result
  return (
    <section
      ref={resultRef}
      className={`mx-auto w-full max-w-3xl scroll-mt-6 overflow-hidden rounded-3xl border border-[#eee5de] bg-white shadow-[0_15px_45px_rgba(30,20,10,0.06)] ${className}`}
      aria-label="Conversion result"
      aria-live="polite"
    >
      <div className="h-1.5 w-full bg-gradient-to-r from-[#fb8500] to-[#ffbd69]" />

      {/* Back to Tool - Top */}
      <div className="px-5 pt-5 sm:px-9">
        <BackToToolButton onClick={onConvertAnother} />
      </div>

      {/* Success Header */}
      <div className="relative overflow-hidden bg-gradient-to-br from-[#fff7ed] via-[#fffaf5] to-white px-6 pb-9 pt-8 text-center sm:px-10 sm:pb-10">
        <div
          className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-[#fb8500]/[0.06]"
          aria-hidden="true"
        />

        <div
          className="pointer-events-none absolute -bottom-24 -left-16 h-52 w-52 rounded-full bg-[#fb8500]/[0.05]"
          aria-hidden="true"
        />

        <div className="relative">
          <div className="mx-auto flex h-[76px] w-[76px] items-center justify-center rounded-[25px] bg-[#fb8500] text-white shadow-[0_10px_25px_rgba(251,133,0,0.25)]">
            <SuccessIcon className="h-10 w-10" />
          </div>

          <div className="mt-6 inline-flex items-center gap-2 rounded-full border border-emerald-200 bg-emerald-50 px-3.5 py-1.5">
            <span className="h-2 w-2 rounded-full bg-emerald-500" />
            <span className="text-[10px] font-extrabold tracking-[0.13em] text-emerald-700">
              SUCCESSFULLY CONVERTED
            </span>
          </div>

          <h3 className="mt-5 text-2xl font-extrabold tracking-tight text-gray-900 sm:text-3xl">
            {title}
          </h3>

          <p className="mx-auto mt-3 max-w-lg text-sm leading-7 text-gray-500">
            {description}
          </p>
        </div>
      </div>

      {/* Output Files */}
      <div className="px-5 pb-7 sm:px-9 sm:pb-9">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h4 className="text-sm font-bold text-gray-900">
              Your converted files
            </h4>
            <p className="mt-1 text-xs text-gray-500">
              Ready to save to your device
            </p>
          </div>

          <span className="rounded-lg bg-[#fff3e6] px-3 py-1.5 text-xs font-bold text-[#d97706]">
            {outputFiles.length}{" "}
            {outputFiles.length === 1 ? "FILE" : "FILES"}
          </span>
        </div>

        <div className="space-y-3">
          {outputFiles.map((file, index) => {
            const format = getFileExtension(file);

            const downloadUrl =
              file.url || file.downloadUrl || null;

            const canDownload =
              typeof downloadUrl === "string" &&
              downloadUrl.trim().length > 0;

            const fileKey =
              file.fileId || `${file.fileName}-${index}`;

            const isDownloading = downloading.includes(fileKey);

            const buttonText =
              downloadLabel || `Download ${format} File`;

            return (
              <div
                key={fileKey}
                className="rounded-2xl border border-[#eee9e4] bg-[#fdfcfb] p-4 transition-colors hover:border-[#fb8500]/30 sm:p-5"
              >
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#fff0df] text-[#e87500]">
                      <FileIcon className="h-6 w-6" />
                    </div>

                    <div className="min-w-0 text-left">
                      <p
                        className="break-all text-sm font-bold text-gray-800"
                        title={file.fileName}
                      >
                        {file.fileName}
                      </p>

                      <div className="mt-1.5 flex flex-wrap items-center gap-2">
                        <span className="rounded-md bg-gray-100 px-2 py-1 text-[10px] font-bold text-gray-600">
                          {format}
                        </span>

                        <span className="text-xs text-gray-500">
                          {formatFileSize(file.fileSize)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {canDownload && downloadUrl ? (
                    <div className="flex shrink-0 justify-center sm:justify-end">
                      <DownloadButton
                        fileName={file.fileName}
                        isDownloading={isDownloading}
                        label={buttonText}
                        onClick={() =>
                          handleDownload(
                            downloadUrl,
                            file.fileName,
                            fileKey
                          )
                        }
                      />
                    </div>
                  ) : (
                    <span className="self-center rounded-lg bg-gray-100 px-3 py-2 text-xs font-medium text-gray-500">
                      Download unavailable
                    </span>
                  )}
                </div>

                {downloadErrors[fileKey] && (
                  <p
                    className="mt-3 rounded-xl border border-red-200 bg-red-50 px-3 py-2.5 text-left text-xs leading-relaxed text-red-700"
                    role="alert"
                  >
                    {downloadErrors[fileKey]}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export default ConversionResult;
