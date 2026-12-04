
"use client";

import { useState } from "react";

import FileUploader from "@/components/document/FileUploader";
import ConversionResult from "@/components/document/ConversionResult";
import ConversionError from "@/components/document/ConversionError";

import usePowerpointPdf from "@/hooks/document/usePowerpointPdf";

type PowerPointConversionMode = "editable" | "visual";

// =====================================
// ICONS
// =====================================

function DocumentIcon({
  className = "h-8 w-8",
}: {
  className?: string;
}) {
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

function CheckIcon({
  className = "h-8 w-8",
}: {
  className?: string;
}) {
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

function EditableIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-7 w-7"
      aria-hidden="true"
    >
      <path d="M12 20h9" />
      <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L8 18l-4 1 1-4Z" />
    </svg>
  );
}

function VisualIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-7 w-7"
      aria-hidden="true"
    >
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <circle cx="8.5" cy="8.5" r="1.5" />
      <path d="m21 15-5-5L5 21" />
    </svg>
  );
}

// =====================================
// PAGE
// =====================================

export default function PdfToPowerpoint() {
  const [file, setFile] = useState<File | null>(null);

  const [conversionMode, setConversionMode] =
    useState<PowerPointConversionMode>("editable");

  const {
    convertPdfToPowerPoint,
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
    (status === "pending" || status === "processing");

  const showResult = isCompleted && outputFiles.length > 0;

  // =====================================
  // FILE SELECTION
  // =====================================

  const handleFileSelect = (selectedFile: File) => {
    reset();
    setFile(selectedFile);
  };

  // =====================================
  // REMOVE FILE
  // =====================================

  const handleRemoveFile = () => {
    reset();
    setFile(null);
  };

  // =====================================
  // CONVERT PDF TO POWERPOINT
  // =====================================

  const handleConvert = async () => {
    if (!file || isBusy) return;

    try {
      await convertPdfToPowerPoint(file, {
        preserveFormatting: true,
        conversionMode,
      });
    } catch (err) {
      console.error("PDF to PowerPoint conversion error:", err);
    }
  };

  // =====================================
  // CHECK STATUS
  // =====================================

  const handleCheckStatus = async () => {
    if (!documentId || isBusy) return;

    try {
      await checkStatus();
    } catch (err) {
      console.error("Document status check error:", err);
    }
  };

  // =====================================
  // NEW CONVERSION
  // =====================================

  const handleNewConversion = () => {
    reset();
    setFile(null);
    setConversionMode("editable");
  };

  // =====================================
  // PROGRESS
  // =====================================

  const progressValue =
    typeof progress === "number"
      ? Math.min(100, Math.max(0, progress))
      : 0;

  // =====================================
  // RENDER
  // =====================================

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
            PDF to{" "}
            <span className="text-[#fb8500]">PowerPoint</span>{" "}
            Converter
          </h1>

          <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-[#777777] sm:text-base">
            Convert your PDF into a PowerPoint presentation.
            Choose editable text slides or image-based slides
            that preserve the original appearance.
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
                  Upload PDF Document
                </h2>

                <p className="mt-0.5 text-xs text-[#888888]">
                  Select or drag and drop your PDF file.
                </p>
              </div>
            </div>

            <div className="rounded-2xl border border-[#fb8500]/15 bg-[#fffaf6] p-2 sm:p-4">
              <FileUploader
                accept={[".pdf"]}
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
                  Choose Conversion Mode
                </h3>

                <p className="mt-1 text-xs leading-relaxed text-[#888888]">
                  Select how you want your PDF pages to appear in
                  the PowerPoint presentation.
                </p>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">

                {/* EDITABLE MODE */}

                <button
                  type="button"
                  onClick={() => setConversionMode("editable")}
                  disabled={isBusy}
                  aria-pressed={conversionMode === "editable"}
                  className={`relative flex h-full flex-col rounded-2xl border p-5 text-left transition-all duration-200 ${
                    conversionMode === "editable"
                      ? "border-[#fb8500] bg-[#fff7f2] shadow-md shadow-[#fb8500]/10"
                      : "border-[#e9e3df] bg-white hover:border-[#fb8500]/50 hover:bg-[#fffaf6]"
                  }`}
                >
                  {conversionMode === "editable" && (
                    <span className="absolute right-4 top-4 flex h-6 w-6 items-center justify-center rounded-full bg-[#fb8500] text-white">
                      <CheckIcon className="h-4 w-4" />
                    </span>
                  )}

                  <div
                    className={`mb-4 flex h-12 w-12 items-center justify-center rounded-xl ${
                      conversionMode === "editable"
                        ? "bg-[#fb8500] text-white"
                        : "bg-[#fb8500]/10 text-[#fb8500]"
                    }`}
                  >
                    <EditableIcon />
                  </div>

                  <h4 className="text-sm font-extrabold text-[#202020]">
                    Editable PowerPoint
                  </h4>

                  <span className="mt-2 inline-flex w-fit rounded-full bg-[#fb8500]/10 px-2.5 py-1 text-[9px] font-extrabold tracking-wide text-[#e87500]">
                    EDIT TEXT
                  </span>

                  <p className="mt-3 text-xs leading-relaxed text-[#777777]">
                    Extract PDF text into individual PowerPoint
                    text boxes. You can edit the extracted text
                    after conversion.
                  </p>

                  <p className="mt-4 text-[11px] font-bold text-[#e87500]">
                    Best for editing text and content
                  </p>
                </button>

                {/* VISUAL MODE */}

                <button
                  type="button"
                  onClick={() => setConversionMode("visual")}
                  disabled={isBusy}
                  aria-pressed={conversionMode === "visual"}
                  className={`relative flex h-full flex-col rounded-2xl border p-5 text-left transition-all duration-200 ${
                    conversionMode === "visual"
                      ? "border-[#fb8500] bg-[#fff7f2] shadow-md shadow-[#fb8500]/10"
                      : "border-[#e9e3df] bg-white hover:border-[#fb8500]/50 hover:bg-[#fffaf6]"
                  }`}
                >
                  {conversionMode === "visual" && (
                    <span className="absolute right-4 top-4 flex h-6 w-6 items-center justify-center rounded-full bg-[#fb8500] text-white">
                      <CheckIcon className="h-4 w-4" />
                    </span>
                  )}

                  <div
                    className={`mb-4 flex h-12 w-12 items-center justify-center rounded-xl ${
                      conversionMode === "visual"
                        ? "bg-[#fb8500] text-white"
                        : "bg-[#fb8500]/10 text-[#fb8500]"
                    }`}
                  >
                    <VisualIcon />
                  </div>

                  <h4 className="text-sm font-extrabold text-[#202020]">
                    Visual PowerPoint
                  </h4>

                  <span className="mt-2 inline-flex w-fit rounded-full bg-[#fb8500]/10 px-2.5 py-1 text-[9px] font-extrabold tracking-wide text-[#e87500]">
                    PRESERVE APPEARANCE
                  </span>

                  <p className="mt-3 text-xs leading-relaxed text-[#777777]">
                    Convert each PDF page into a full-slide image.
                    Preserves the original page appearance more
                    accurately.
                  </p>

                  <p className="mt-4 text-[11px] font-bold text-[#e87500]">
                    Best for layout, images and design
                  </p>
                </button>
              </div>

              {/* MODE INFORMATION */}

              <div className="mt-4 rounded-xl border border-[#fb8500]/15 bg-[#fffaf6] p-4">
                {conversionMode === "editable" ? (
                  <p className="text-xs leading-relaxed text-[#777777]">
                    <span className="font-extrabold text-[#e87500]">
                      Editable mode:
                    </span>{" "}
                    Text is extracted into editable PowerPoint text
                    boxes. Original fonts, images, tables and exact
                    page layout may not be fully preserved.
                  </p>
                ) : (
                  <p className="text-xs leading-relaxed text-[#777777]">
                    <span className="font-extrabold text-[#e87500]">
                      Visual mode:
                    </span>{" "}
                    Every PDF page becomes an image on its own
                    PowerPoint slide. The page appearance is
                    preserved, but text and individual objects
                    cannot be edited separately.
                  </p>
                )}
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
              ) : isPolling ? (
                <>
                  <span className="h-5 w-5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  Converting Document...
                </>
              ) : (
                <>
                  <DocumentIcon className="h-5 w-5" />
                  Convert PDF to PowerPoint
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
                Converting Your PDF Document
              </h2>

              <p className="mt-2 max-w-md text-sm leading-relaxed text-[#777777]">
                Your PowerPoint presentation is being generated.
                Please wait while the conversion is completed.
              </p>

              <p className="mt-2 text-xs font-semibold text-[#e87500]">
                Selected mode:{" "}
                {conversionMode === "editable"
                  ? "Editable PowerPoint"
                  : "Visual PowerPoint"}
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

              <div
                className="h-2.5 overflow-hidden rounded-full bg-[#fb8500]/10"
                role="progressbar"
                aria-label="Conversion progress"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={progressValue}
              >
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
              Please keep this page open while your document is processing.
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
              Convert Another PDF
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
              error={error || "PDF to PowerPoint conversion failed."}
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
              Upload Another PDF
            </button>
          </div>
        )}

        {/* INSTRUCTIONS */}

        {!documentId && (
          <section className="mt-8 rounded-3xl border border-[#e9e3df] bg-white p-6 shadow-sm sm:p-7">
            <h2 className="text-lg font-black text-[#202020]">
              How to Convert PDF to PowerPoint
            </h2>

            <div className="mt-5 space-y-4">
              {[
                "Select or drag and drop your PDF document.",
                "Choose Editable PowerPoint or Visual PowerPoint mode.",
                "Click Convert PDF to PowerPoint.",
                "Wait for processing and download your PPTX presentation.",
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
                Choose Editable mode when you want to modify text.
                Choose Visual mode when preserving the original
                page appearance is more important.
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
