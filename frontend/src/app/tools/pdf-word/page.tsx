
"use client";

import { useState } from "react";

import FileUploader from "@/components/document/FileUploader";
import ConversionError from "@/components/document/ConversionError";

import usePdfWord from "@/hooks/document/usePdfWord";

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
      strokeWidth="1.7"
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

function CheckIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-8 w-8"
      aria-hidden="true"
    >
      <path d="m5 12 4 4L19 6" />
    </svg>
  );
}

function DownloadIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="h-5 w-5"
      aria-hidden="true"
    >
      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
      <path d="m7 10 5 5 5-5" />
      <path d="M12 15V3" />
    </svg>
  );
}

// =====================================
// PROCESSING MESSAGES
// =====================================

function getProcessingMessage(status: string) {
  if (status === "pending") {
    return {
      title: "Your conversion is in the queue",
      description:
        "Your document is waiting for processing. Please wait.",
    };
  }

  if (status === "processing") {
    return {
      title: "Converting your PDF...",
      description:
        "Your document layout and formatting are being converted into a Word file.",
    };
  }

  return {
    title: "Preparing your document...",
    description:
      "Your Word document is being processed. Please wait.",
  };
}

// =====================================
// COMPONENT
// =====================================

function PdfToWord() {
  const [file, setFile] = useState<File | null>(null);

  const [isDownloading, setIsDownloading] =
    useState(false);

  const [downloadError, setDownloadError] =
    useState<string | null>(null);

  const {
    convertPdfToWord,
    checkStatus,
    reset,
    isLoading,
    isPolling,
    error,
    documentId,
    status,
    outputFiles,
    downloadUrl,
  } = usePdfWord();

  // =====================================
  // FILE HANDLERS
  // =====================================

  const handleFileSelect = (selectedFile: File) => {
    reset();
    setDownloadError(null);
    setFile(selectedFile);
  };

  const handleRemoveFile = () => {
    reset();
    setDownloadError(null);
    setFile(null);
  };

  // =====================================
  // CONVERSION
  // =====================================

  const handleConvert = async () => {
    if (!file || isLoading || isPolling) return;

    setDownloadError(null);

    try {
      await convertPdfToWord(file, {
        preserveFormatting: true,
      });
    } catch {
      // Errors are handled by the conversion hook.
    }
  };

  const handleNewConversion = () => {
    reset();
    setFile(null);
    setDownloadError(null);
  };

  const handleRetryStatus = async () => {
    if (!documentId || isLoading || isPolling) return;

    await checkStatus();
  };

  // =====================================
  // STATUS
  // =====================================

  const isBusy = isLoading || isPolling;

  const isCompleted = status === "completed";
  const isFailed = status === "failed";
  const isExpired = status === "expired";

  const isProcessing =
    Boolean(documentId) &&
    !isCompleted &&
    !isFailed &&
    !isExpired;

  // =====================================
  // DOWNLOAD DATA
  // =====================================

  const firstOutputFile = outputFiles[0];

  const finalDownloadUrl =
    downloadUrl ||
    firstOutputFile?.downloadUrl ||
    firstOutputFile?.url ||
    null;

  const downloadFileName =
    firstOutputFile?.fileName ||
    "converted-document.docx";

  const showDownload =
    isCompleted && Boolean(finalDownloadUrl);

  // =====================================
  // DIRECT DOWNLOAD
  // =====================================

  const handleDownload = async () => {
    if (!finalDownloadUrl || isDownloading) return;

    setIsDownloading(true);
    setDownloadError(null);

    try {
      const response = await fetch(finalDownloadUrl, {
        method: "GET",
      });

      if (!response.ok) {
        throw new Error(
          `Download failed. Server returned ${response.status}.`
        );
      }

      const blob = await response.blob();

      if (!blob.size) {
        throw new Error("The downloaded file is empty.");
      }

      const objectUrl =
        window.URL.createObjectURL(blob);

      const anchor = document.createElement("a");

      anchor.href = objectUrl;
      anchor.download = downloadFileName;
      anchor.style.display = "none";

      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();

      window.setTimeout(() => {
        window.URL.revokeObjectURL(objectUrl);
      }, 1000);
    } catch (downloadException) {
      console.error(
        "Direct download error:",
        downloadException
      );

      setDownloadError(
        "Unable to download the file directly. The download server may need CORS or backend download configuration."
      );
    } finally {
      setIsDownloading(false);
    }
  };

  const processingMessage = getProcessingMessage(
    status || "pending"
  );

  return (
    <main className="min-h-screen bg-[#fff7f2] px-4 py-10 text-[#171717] sm:py-14">
      <div className="mx-auto max-w-3xl">

        {/* PAGE HEADER */}

        <header className="mb-9 text-center">
          <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-[#fb8500]/10 text-[#fb8500] shadow-sm">
            <DocumentIcon />
          </div>

          <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-[#fb8500]/20 bg-[#fb8500]/10 px-4 py-2 text-xs font-bold tracking-wide text-[#e87500]">
            <span className="h-2 w-2 rounded-full bg-[#fb8500]" />
            MEETTOOLS DOCUMENT CONVERTER
          </div>

          <h1 className="text-3xl font-black tracking-tight text-[#171717] sm:text-4xl">
            PDF to <span className="text-[#fb8500]">Word</span> Converter
          </h1>

          <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-[#777777] sm:text-base">
            Convert PDF documents into Word files while
            preserving the original layout and formatting.
          </p>
        </header>

        {/* UPLOAD CARD */}

        {!documentId && (
          <section className="rounded-3xl border border-[#e9e3df] bg-white p-5 shadow-xl shadow-[#fb8500]/5 sm:p-8">
            <div className="mb-6">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#fb8500]/10 text-[#fb8500]">
                  <DocumentIcon className="h-5 w-5" />
                </div>

                <div>
                  <h2 className="text-lg font-extrabold text-[#202020]">
                    Upload PDF File
                  </h2>

                  <p className="mt-0.5 text-xs text-[#888888]">
                    Select or drag and drop your PDF document
                  </p>
                </div>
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

            {/* CONVERSION MODE */}

            <div className="mt-8">
              <div className="mb-4">
                <h3 className="text-base font-extrabold text-[#202020]">
                  Choose Conversion Mode
                </h3>

                <p className="mt-1 text-xs text-[#888888]">
                  Convert your PDF while preserving its original formatting.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-4">
                <div
                  className={`group relative flex flex-col rounded-2xl border p-5 transition-all duration-300 ${
                    isBusy
                      ? "cursor-not-allowed opacity-60"
                      : "cursor-pointer"
                  } border-[#fb8500] bg-[#fff7f2] shadow-md shadow-[#fb8500]/10`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#fb8500] text-white">
                      <DocumentIcon className="h-6 w-6" />
                    </div>

                    <span className="rounded-full border border-[#fb8500]/20 bg-[#fb8500]/10 px-2.5 py-1 text-[9px] font-extrabold tracking-wide text-[#e87500]">
                      RECOMMENDED
                    </span>
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-2">
                    <h4 className="text-sm font-extrabold text-[#202020]">
                      Same Format
                    </h4>

                    <input
                      type="radio"
                      name="pdf-word-mode"
                      value="exact"
                      checked
                      readOnly
                      disabled={isBusy}
                      className="h-4 w-4 accent-[#fb8500]"
                    />
                  </div>

                  <p className="mt-2 text-xs leading-relaxed text-[#777777]">
                    Convert digital PDFs into Word documents while preserving
                    the original layout, fonts, colors, and formatting as
                    closely as possible.
                  </p>

                  <div className="mt-4 flex items-center gap-1.5 text-[11px] font-bold text-[#e87500]">
                    <CheckIcon />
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
              className="mt-8 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#fb8500] px-5 py-4 font-extrabold text-white shadow-lg shadow-[#fb8500]/20 transition-all duration-300 hover:-translate-y-0.5 hover:bg-[#e87500] hover:shadow-xl hover:shadow-[#fb8500]/25 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0"
            >
              {isLoading ? (
                <>
                  <span className="h-5 w-5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  Uploading PDF...
                </>
              ) : (
                <>
                  <DownloadIcon />
                  Convert PDF to Word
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

        {/* PROCESSING SCREEN */}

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
                {processingMessage.title}
              </h2>

              <p className="mt-2 max-w-md text-sm leading-relaxed text-[#777777]">
                {processingMessage.description}
              </p>
            </div>

            {/* ANIMATED PROGRESS */}

            <div className="mt-8">
              <div className="mb-3 flex items-center justify-between text-xs">
                <span className="font-semibold text-[#555555]">
                  {status === "pending"
                    ? "Waiting for processing"
                    : "Converting your document"}
                </span>

                <span className="font-bold text-[#e87500]">
                  Please wait...
                </span>
              </div>

              <div className="h-2.5 overflow-hidden rounded-full bg-[#fb8500]/10">
                <div className="h-full w-1/3 animate-[progress_1.5s_ease-in-out_infinite] rounded-full bg-gradient-to-r from-[#fb8500] to-[#e87500]" />
              </div>
            </div>

            {/* PROCESSING STEPS */}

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

        {/* STATUS CHECK */}

        {documentId &&
          (status === "pending" || status === "processing") && (
            <div className="mt-4 text-center">
              <button
                type="button"
                onClick={handleRetryStatus}
                disabled={isBusy}
                className="text-sm font-bold text-[#e87500] transition-colors hover:text-[#fb8500] disabled:opacity-50"
              >
                {isBusy
                  ? "Checking..."
                  : "Refresh conversion status"}
              </button>
            </div>
          )}

        {/* DOWNLOAD SUCCESS */}

        {showDownload && (
          <section className="mt-6 rounded-3xl border border-[#fb8500]/20 bg-white p-6 text-center shadow-xl shadow-[#fb8500]/5 sm:p-8">
            <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full bg-[#fb8500]/10 text-[#fb8500]">
              <CheckIcon />
            </div>

            <div className="mt-5 inline-flex rounded-full bg-[#fb8500]/10 px-3 py-1.5 text-[10px] font-extrabold tracking-widest text-[#e87500]">
              SUCCESSFULLY CONVERTED
            </div>

            <h2 className="mt-3 text-2xl font-black text-[#202020]">
              Conversion Completed!
            </h2>

            <p className="mt-2 text-sm text-[#777777]">
              Your Word document is ready. Download it below.
            </p>

            {/* SINGLE DIRECT DOWNLOAD BUTTON */}

            <button
              type="button"
              onClick={handleDownload}
              disabled={isDownloading}
              className="mt-7 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#fb8500] px-5 py-4 font-extrabold text-white shadow-lg shadow-[#fb8500]/20 transition-all duration-300 hover:-translate-y-0.5 hover:bg-[#e87500] hover:shadow-xl disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isDownloading ? (
                <>
                  <span className="h-5 w-5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  Downloading...
                </>
              ) : (
                <>
                  <DownloadIcon />
                  Download Word File
                </>
              )}
            </button>

            {downloadError && (
              <p
                role="alert"
                className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-left text-xs leading-relaxed text-red-700"
              >
                {downloadError}
              </p>
            )}

            <button
              type="button"
              onClick={handleNewConversion}
              disabled={isDownloading}
              className="mt-4 w-full rounded-2xl border border-[#e9e3df] bg-white px-5 py-3.5 font-bold text-[#555555] transition-all hover:border-[#fb8500]/50 hover:bg-[#fff7f2] hover:text-[#e87500] disabled:opacity-50"
            >
              Convert Another PDF
            </button>
          </section>
        )}

        {/* COMPLETED WITHOUT DOWNLOAD */}

        {isCompleted && !finalDownloadUrl && (
          <div className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-5">
            <p className="text-sm font-medium text-amber-800">
              Conversion completed, but the download file is not available yet.
              Please check the status again.
            </p>

            <button
              type="button"
              onClick={handleRetryStatus}
              disabled={isBusy}
              className="mt-3 text-sm font-bold text-amber-900 underline disabled:opacity-50"
            >
              Check status again
            </button>
          </div>
        )}

        {/* FAILED */}

        {isFailed && (
          <div className="mt-6 space-y-4">
            <ConversionError
              error={error || "PDF to Word conversion failed."}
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

        {/* INFORMATION */}

        {!documentId && (
          <>
            {/* HOW TO USE */}

            <section className="mt-8 rounded-3xl border border-[#e9e3df] bg-white p-6 shadow-sm sm:p-7">
              <h2 className="text-lg font-black text-[#202020]">
                How to Convert PDF to Word
              </h2>

              <div className="mt-5 space-y-4">
                {[
                  "Select or drag and drop your PDF file.",
                  "Click Convert PDF to Word.",
                  "Wait for processing and download your Word document.",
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
                  Use this mode for digital PDFs to preserve their original
                  layout and formatting.
                </p>
              </div>
            </section>

            {/* SEO INTRODUCTION */}

            <section className="mt-8 rounded-3xl border border-[#e9e3df] bg-white p-6 shadow-sm sm:p-7">
              <h2 className="text-xl font-black text-[#202020]">
                Convert PDF to Word Online for Free
              </h2>

              <p className="mt-4 text-sm leading-7 text-[#666666]">
                Need to edit a PDF document in Microsoft Word? MeetTools
                makes it easy to convert PDF to Word online. Upload your
                PDF file and transform it into an editable DOCX document
                without installing additional software.
              </p>

              <p className="mt-3 text-sm leading-7 text-[#666666]">
                Our PDF to Word converter uses a formatting-focused
                conversion mode to help maintain the original document
                layout, fonts, colors, and visual structure as closely
                as possible. It is useful for working with digital
                documents, reports, business files, and other PDF content.
              </p>
            </section>

            {/* FEATURES */}

            <section className="mt-8 rounded-3xl border border-[#e9e3df] bg-white p-6 shadow-sm sm:p-7">
              <h2 className="text-xl font-black text-[#202020]">
                Features of MeetTools PDF to Word Converter
              </h2>

              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                {[
                  {
                    title: "PDF to Editable Word",
                    description:
                      "Convert PDF documents into Word DOCX files for further editing.",
                  },
                  {
                    title: "Formatting Preservation",
                    description:
                      "Designed to retain the original layout, fonts, colors, and document structure as closely as possible.",
                  },
                  {
                    title: "Online Conversion",
                    description:
                      "Convert your PDF documents directly in your browser without installing desktop software.",
                  },
                  {
                    title: "Simple File Upload",
                    description:
                      "Select a PDF file or drag and drop it into the uploader.",
                  },
                  {
                    title: "Up to 25MB PDF Files",
                    description:
                      "Upload PDF documents with a maximum supported file size of 25MB.",
                  },
                  {
                    title: "Easy DOCX Download",
                    description:
                      "Download your converted Word document when processing is complete.",
                  },
                ].map((feature) => (
                  <div
                    key={feature.title}
                    className="rounded-2xl border border-[#fb8500]/10 bg-[#fffaf6] p-4"
                  >
                    <div className="flex items-center gap-2">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#fb8500]/10 text-[#e87500]">
                        <CheckIcon />
                      </span>

                      <h3 className="text-sm font-extrabold text-[#202020]">
                        {feature.title}
                      </h3>
                    </div>

                    <p className="mt-3 text-xs leading-6 text-[#777777]">
                      {feature.description}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            {/* WHY CONVERT */}

            <section className="mt-8 rounded-3xl border border-[#e9e3df] bg-white p-6 shadow-sm sm:p-7">
              <h2 className="text-xl font-black text-[#202020]">
                Why Convert PDF to Word?
              </h2>

              <p className="mt-4 text-sm leading-7 text-[#666666]">
                PDF files are useful for sharing documents while keeping
                their appearance consistent. However, editing their
                content can be difficult. Converting a PDF into a Word
                document makes it easier to continue working with the
                document in a word processor.
              </p>

              <ul className="mt-4 space-y-3">
                {[
                  "Edit document text and make changes in Word.",
                  "Reuse content from existing PDF documents.",
                  "Update reports, letters, and business documents.",
                  "Continue formatting your document in a word processor.",
                  "Create an editable DOCX version of your PDF.",
                ].map((item) => (
                  <li
                    key={item}
                    className="flex items-start gap-2 text-sm leading-6 text-[#666666]"
                  >
                    <span className="mt-1 font-black text-[#fb8500]">
                      ✓
                    </span>
                    {item}
                  </li>
                ))}
              </ul>
            </section>

            {/* FAQ */}

            <section className="mt-8 rounded-3xl border border-[#e9e3df] bg-white p-6 shadow-sm sm:p-7">
              <h2 className="text-xl font-black text-[#202020]">
                Frequently Asked Questions
              </h2>

              <div className="mt-5 space-y-5">
                {[
                  {
                    question: "How can I convert PDF to Word online?",
                    answer:
                      "Upload your PDF file to MeetTools, select the conversion option, and click Convert PDF to Word. Once processing is complete, download your Word document.",
                  },
                  {
                    question: "Is the PDF to Word converter free?",
                    answer:
                      "Yes, you can use the MeetTools PDF to Word converter online without purchasing conversion software.",
                  },
                  {
                    question: "Can I edit the converted Word document?",
                    answer:
                      "The converter creates a DOCX Word document that you can open and edit in compatible word-processing software. The editability of individual elements depends on the original PDF content.",
                  },
                  {
                    question: "Will my original PDF formatting be preserved?",
                    answer:
                      "The conversion mode is designed to preserve the original layout, fonts, colors, and formatting as closely as possible. Exact results can vary depending on the PDF structure and content.",
                  },
                  {
                    question: "What is the maximum PDF file size?",
                    answer:
                      "The maximum supported PDF upload size for this converter is 25MB.",
                  },
                  {
                    question: "Can I convert scanned PDF documents?",
                    answer:
                      "Scanned PDFs contain page images rather than regular selectable text. Editable text extraction from scanned documents depends on OCR support, so results may vary for image-based PDFs.",
                  },
                  {
                    question: "Do I need to install any software?",
                    answer:
                      "No. You can upload and convert your PDF document directly through the MeetTools website using a compatible web browser.",
                  },
                  {
                    question: "What file format will I receive?",
                    answer:
                      "The converter generates a Microsoft Word DOCX document that you can download after successful conversion.",
                  },
                  {
                    question: "Why does my converted Word document look different?",
                    answer:
                      "PDF and Word use different document structures. Complex layouts, fonts, tables, and other formatting elements may not always convert identically.",
                  },
                  {
                    question: "What should I do if conversion fails?",
                    answer:
                      "Try uploading your PDF again and make sure it is a valid document within the 25MB file size limit. If the problem continues, the PDF may contain unsupported content.",
                  },
                ].map((faq) => (
                  <div
                    key={faq.question}
                    className="border-b border-[#f0e9e4] pb-5 last:border-0 last:pb-0"
                  >
                    <h3 className="text-sm font-extrabold leading-6 text-[#202020]">
                      {faq.question}
                    </h3>

                    <p className="mt-2 text-sm leading-7 text-[#777777]">
                      {faq.answer}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            {/* RELATED TOOLS */}

            <section className="mt-8 rounded-3xl border border-[#e9e3df] bg-white p-6 shadow-sm sm:p-7">
              <h2 className="text-xl font-black text-[#202020]">
                Explore More Free PDF and Image Tools
              </h2>

              <p className="mt-3 text-sm leading-7 text-[#777777]">
                Explore other MeetTools utilities to convert and manage
                your documents and images online.
              </p>

              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                {[
                  {
                    title: "Word to PDF Converter",
                    description:
                      "Convert Word documents into PDF files.",
                    href: "/tools/word-pdf",
                  },
                  {
                    title: "PDF to Excel Converter",
                    description:
                      "Convert PDF documents into Excel spreadsheets.",
                    href: "/tools/pdf-excel",
                  },
                  {
                    title: "Excel to PDF Converter",
                    description:
                      "Convert Excel spreadsheets into PDF documents.",
                    href: "/tools/excel-pdf",
                  },
                  {
                    title: "PDF to JPG Converter",
                    description:
                      "Convert PDF pages into JPG images.",
                    href: "/tools/pdf-jpg",
                  },
                  {
                    title: "PDF to PNG Converter",
                    description:
                      "Convert PDF pages into PNG images.",
                    href: "/tools/pdf-png",
                  },
                  {
                    title: "Image Resizer",
                    description:
                      "Resize images to your preferred dimensions and file size.",
                    href: "/tools/resize",
                  },
                ].map((tool) => (
                  <a
                    key={tool.title}
                    href={tool.href}
                    className="group rounded-2xl border border-[#fb8500]/15 bg-[#fffaf6] p-4 transition-all hover:border-[#fb8500]/40 hover:bg-[#fff7f2]"
                  >
                    <h3 className="text-sm font-extrabold text-[#202020] transition-colors group-hover:text-[#e87500]">
                      {tool.title}
                    </h3>

                    <p className="mt-2 text-xs leading-6 text-[#777777]">
                      {tool.description}
                    </p>

                    <span className="mt-3 inline-block text-xs font-bold text-[#e87500]">
                      Explore Tool →
                    </span>
                  </a>
                ))}
              </div>
            </section>
          </>
        )}
      </div>

      {/* PROGRESS ANIMATION */}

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

export default PdfToWord;
