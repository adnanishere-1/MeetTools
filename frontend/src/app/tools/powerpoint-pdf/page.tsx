
"use client";

import { useState } from "react";

import FileUploader from "@/components/document/FileUploader";
import ConversionResult from "@/components/document/ConversionResult";
import ConversionError from "@/components/document/ConversionError";

import usePowerpointPdf from "@/hooks/document/usePowerpointPdf";

function DocumentIcon({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
      <path d="M14 2v6h6" />
      <path d="M8 13h8" />
      <path d="M8 17h8" />
      <path d="M8 9h2" />
    </svg>
  );
}

function CheckIcon({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="m5 12 4 4L19 6" />
    </svg>
  );
}

export default function PowerpointToPdf() {
  const [file, setFile] = useState<File | null>(null);
  const preserveFormatting = true;

  const {
    convertPowerPointToPdf,
    checkStatus,
    reset,
    isLoading,
    isPolling,
    error,
    documentId,
    status,
    progress,
    outputFiles,
  } = usePowerpointPdf();

  const isBusy = isLoading || isPolling;

  const isCompleted = status === "completed";
  const isFailed = status === "failed";
  const isExpired = status === "expired";

  const isProcessing =
    Boolean(documentId) &&
    !isCompleted &&
    !isFailed &&
    !isExpired;

  const showResult = isCompleted && outputFiles.length > 0;

  // FILE SELECTION
  const handleFileSelect = (selectedFile: File) => {
    reset();
    setFile(selectedFile);
  };

  // REMOVE FILE
  const handleRemoveFile = () => {
    reset();
    setFile(null);
  };

  // CONVERT POWERPOINT TO PDF
  const handleConvert = async () => {
    if (!file || isBusy) return;

    try {
      await convertPowerPointToPdf(file, {
        preserveFormatting,
      });
    } catch {
      // Error state is managed by usePowerpointPdf.
    }
  };

  // CHECK STATUS
  const handleCheckStatus = async () => {
    if (!documentId || isBusy) return;

    await checkStatus();
  };

  // NEW CONVERSION
  const handleNewConversion = () => {
    reset();
    setFile(null);
  };

  const progressValue =
    typeof progress === "number"
      ? Math.min(100, Math.max(0, progress))
      : 0;

  return (
    <main className="min-h-screen bg-[#fff7f2] px-4 py-10 text-[#171717] sm:py-14">
      <div className="mx-auto max-w-3xl">

        {/* HEADER */}

        <header className="mb-9 text-center">
          <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-[#fb8500]/10 text-[#fb8500] shadow-sm">
            <DocumentIcon />
          </div>

          <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-[#fb8500]/20 bg-[#fb8500]/10 px-4 py-2 text-xs font-bold tracking-wide text-[#e87500]">
            <span className="h-2 w-2 rounded-full bg-[#fb8500]" />
            MEETTOOLS DOCUMENT CONVERTER
          </div>

          <h1 className="text-3xl font-black tracking-tight text-[#171717] sm:text-4xl">
            PowerPoint to{" "}
            <span className="text-[#fb8500]">PDF</span> Converter
          </h1>

          <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-[#777777] sm:text-base">
            Convert PowerPoint presentations into PDF documents while
            preserving the original layout, fonts, colors, and formatting
            as much as possible.
          </p>
        </header>

        {/* UPLOAD AND SETTINGS */}

        {!documentId && (
          <section className="rounded-3xl border border-[#e9e3df] bg-white p-5 shadow-xl shadow-[#fb8500]/5 sm:p-8">

            <div className="mb-6 flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#fb8500]/10 text-[#fb8500]">
                <DocumentIcon className="h-5 w-5" />
              </div>

              <div>
                <h2 className="text-lg font-extrabold text-[#202020]">
                  Upload PowerPoint Document
                </h2>

                <p className="mt-0.5 text-xs text-[#888888]">
                  Select or drag and drop your PPT or PPTX file.
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-[#fb8500]/15 bg-[#fffaf6] p-2 sm:p-4">
              <FileUploader
                accept={[".ppt", ".pptx"]}
                maxSizeMB={25}
                selectedFile={file}
                onFileSelect={handleFileSelect}
                onRemove={handleRemoveFile}
                disabled={isBusy}
              />
            </div>

            {/* CONVERSION SETTINGS */}

            <div className="mt-8">
              <div className="mb-5">
                <h3 className="text-base font-extrabold text-[#202020]">
                  Conversion Settings
                </h3>

                <p className="mt-1 text-xs text-[#888888]">
                  Your presentation will be converted while preserving
                  its original formatting as much as possible.
                </p>
              </div>

              <div className="flex items-start gap-4 rounded-2xl border border-[#fb8500] bg-[#fff7f2] p-5 shadow-md shadow-[#fb8500]/10">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#fb8500] text-white">
                  <DocumentIcon className="h-7 w-7" />
                </div>

                <div className="flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="text-sm font-extrabold text-[#202020]">
                      Same Format
                    </h4>

                    <span className="rounded-full border border-[#fb8500]/20 bg-[#fb8500]/10 px-3 py-1.5 text-[9px] font-extrabold tracking-wide text-[#e87500]">
                      RECOMMENDED
                    </span>
                  </div>

                  <p className="mt-2 text-xs leading-relaxed text-[#777777]">
                    Convert your PowerPoint presentation into PDF while
                    preserving the original slides, layout, fonts, colors,
                    spacing, and formatting as closely as possible.
                  </p>

                  <div className="mt-4 flex items-center gap-2 text-[11px] font-bold text-[#e87500]">
                    <CheckIcon className="h-5 w-5" />
                    <span>Selected</span>
                  </div>
                </div>
              </div>
            </div>

            {/* CONVERT BUTTON */}

            <button
              type="button"
              onClick={handleConvert}
              disabled={!file || isBusy}
              className="mt-8 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#fb8500] px-5 py-4 font-extrabold text-white shadow-lg shadow-[#fb8500]/20 transition-all duration-300 hover:-translate-y-0.5 hover:bg-[#e87500] hover:shadow-xl disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0"
            >
              {isLoading ? (
                <>
                  <span className="h-5 w-5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  Uploading Document...
                </>
              ) : (
                <>
                  <DocumentIcon className="h-5 w-5" />
                  Convert PowerPoint to PDF
                </>
              )}
            </button>

            <div className="mt-4 flex items-center justify-center gap-2 text-center text-xs text-[#888888]">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                className="h-4 w-4 text-[#fb8500]"
                aria-hidden="true"
              >
                <path d="M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11z" />
                <path d="m9 12 2 2 4-4" />
              </svg>
              Secure server-side conversion
            </div>
          </section>
        )}

        {/* PROCESSING */}

        {isProcessing && (
          <section className="mt-6 overflow-hidden rounded-3xl border border-[#fb8500]/20 bg-white p-6 shadow-xl shadow-[#fb8500]/5 sm:p-8">
            <div className="flex flex-col items-center text-center">
              <div className="relative mb-6 flex h-24 w-24 items-center justify-center">
                <div className="absolute inset-0 animate-ping rounded-full bg-[#fb8500]/10" />

                <div className="absolute inset-1 animate-spin rounded-full border-4 border-[#fb8500]/15 border-t-[#fb8500]" />

                <div className="relative flex h-16 w-16 items-center justify-center rounded-2xl bg-[#fb8500]/10 text-[#fb8500]">
                  <DocumentIcon />
                </div>
              </div>

              <div className="mb-3 rounded-full bg-[#fb8500]/10 px-3 py-1.5 text-[10px] font-extrabold tracking-widest text-[#e87500]">
                CONVERSION IN PROGRESS
              </div>

              <h2 className="text-xl font-black text-[#202020]">
                Converting Your PowerPoint Presentation
              </h2>

              <p className="mt-2 max-w-md text-sm leading-relaxed text-[#777777]">
                Your PDF document is being generated. Please wait while
                the conversion is completed.
              </p>
            </div>

            <div className="mt-8">
              <div className="mb-3 flex items-center justify-between text-xs">
                <span className="font-semibold text-[#555555]">
                  Conversion progress
                </span>

                <span className="font-bold text-[#e87500]">
                  {progressValue > 0
                    ? `${Math.round(progressValue)}%`
                    : "Please wait..."}
                </span>
              </div>

              <div className="h-2.5 overflow-hidden rounded-full bg-[#fb8500]/10">
                {progressValue > 0 ? (
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#fb8500] to-[#e87500] transition-all duration-500"
                    style={{ width: `${progressValue}%` }}
                  />
                ) : (
                  <div className="h-full w-1/3 animate-[progress_1.5s_ease-in-out_infinite] rounded-full bg-gradient-to-r from-[#fb8500] to-[#e87500]" />
                )}
              </div>
            </div>

            <div className="mt-8 grid grid-cols-3 gap-2 text-center">
              {[
                { label: "Upload", number: "01" },
                { label: "Convert", number: "02" },
                { label: "Download", number: "03" },
              ].map((step) => (
                <div
                  key={step.number}
                  className="rounded-2xl border border-[#fb8500]/10 bg-[#fffaf6] p-3"
                >
                  <span className="mx-auto flex h-9 w-9 items-center justify-center rounded-full bg-[#fb8500]/10 text-xs font-black text-[#e87500]">
                    {step.number}
                  </span>

                  <p className="mt-2 text-[11px] font-bold text-[#666666]">
                    {step.label}
                  </p>
                </div>
              ))}
            </div>

            <p className="mt-6 text-center text-xs text-[#999999]">
              Please keep this page open while your presentation is processing.
            </p>
          </section>
        )}

        {/* STATUS REFRESH */}

        {documentId &&
          (status === "pending" || status === "processing") && (
            <div className="mt-4 text-center">
              <button
                type="button"
                onClick={handleCheckStatus}
                disabled={isBusy}
                className="text-sm font-bold text-[#e87500] transition-colors hover:text-[#fb8500] disabled:opacity-50"
              >
                {isBusy ? "Checking..." : "Refresh conversion status"}
              </button>
            </div>
          )}

        {/* SUCCESS RESULT */}

        {showResult && (
          <div className="mt-6 space-y-4">
            <ConversionResult
              outputFiles={outputFiles}
              status="completed"
            />

            <button
              type="button"
              onClick={handleNewConversion}
              className="w-full rounded-2xl border border-[#e9e3df] bg-white px-5 py-3.5 font-bold text-[#555555] transition-all hover:border-[#fb8500]/50 hover:bg-[#fff7f2] hover:text-[#e87500]"
            >
              Convert Another Presentation
            </button>
          </div>
        )}

        {/* COMPLETED WITHOUT OUTPUT */}

        {isCompleted && outputFiles.length === 0 && (
          <div className="mt-6">
            <ConversionResult
              outputFiles={[]}
              status="completed"
            />

            <button
              type="button"
              onClick={handleNewConversion}
              className="mt-4 w-full rounded-2xl border border-[#e9e3df] bg-white px-5 py-3.5 font-bold text-[#555555] transition-all hover:border-[#fb8500]/50 hover:bg-[#fff7f2] hover:text-[#e87500]"
            >
              Start New Conversion
            </button>
          </div>
        )}

        {/* FAILED */}

        {isFailed && (
          <div className="mt-6 space-y-4">
            <ConversionError
              error={error || "PowerPoint to PDF conversion failed."}
              type="conversion"
              onRetry={handleNewConversion}
            />

            <p className="text-center text-xs text-[#888888]">
              Starting again creates a new conversion request.
            </p>
          </div>
        )}

        {/* EXPIRED */}

        {isExpired && (
          <div className="mt-6 space-y-4">
            <ConversionError
              error={error || "This conversion has expired."}
              type="expired"
            />

            <button
              type="button"
              onClick={handleNewConversion}
              className="w-full rounded-2xl bg-[#fb8500] px-5 py-3.5 font-bold text-white transition-colors hover:bg-[#e87500]"
            >
              Upload Another Presentation
            </button>
          </div>
        )}

        {/* INSTRUCTIONS */}

        {!documentId && (
          <section className="mt-8 rounded-3xl border border-[#e9e3df] bg-white p-6 shadow-sm sm:p-7">
            <h2 className="text-lg font-black text-[#202020]">
              How to Convert PowerPoint to PDF
            </h2>

            <div className="mt-5 space-y-4">
              {[
                "Select or drag and drop your PPT or PPTX presentation.",
                "Use the recommended Same Format conversion setting.",
                "Click Convert PowerPoint to PDF.",
                "Wait for processing and download your PDF document.",
              ].map((step, index) => (
                <div key={step} className="flex items-start gap-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#fb8500]/10 text-xs font-black text-[#e87500]">
                    {index + 1}
                  </span>

                  <p className="pt-1 text-sm leading-relaxed text-[#666666]">
                    {step}
                  </p>
                </div>
              ))}
            </div>

            <div className="mt-6 rounded-2xl border border-[#fb8500]/15 bg-[#fff7f2] p-4">
              <p className="text-xs leading-relaxed text-[#777777]">
                <span className="font-extrabold text-[#e87500]">
                  Tip:{" "}
                </span>
                Check your presentation slides before conversion to ensure
                fonts, images, slide sizes, and layouts appear as expected
                in the generated PDF.
              </p>
            </div>
          </section>
        )}
      </div>

      <style jsx>{`
        @keyframes progress {
          0% {
            transform: translateX(-110%);
          }
          100% {
            transform: translateX(330%);
          }
        }
      `}</style>
    </main>
  );
}
