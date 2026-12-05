
"use client";

import { useState } from "react";
import Link from "next/link";

import FileUploader from "@/components/document/FileUploader";
import ConversionResult from "@/components/document/ConversionResult";
import ConversionError from "@/components/document/ConversionError";
import useExcelPdf from "@/hooks/document/useExcelPdf";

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

export default function PdfToExcel() {
  const [file, setFile] = useState<File | null>(null);

  const {
    convertPdfToExcel,
    checkStatus,
    reset,
    isLoading,
    isPolling,
    error,
    documentId,
    status,
    progress,
    outputFiles,
    downloadUrl,
  } = useExcelPdf();

  const isBusy = isLoading || isPolling;
  const isCompleted = status === "completed";
  const isFailed = status === "failed";
  const isExpired = status === "expired";

  const isProcessing =
    Boolean(documentId) &&
    !isCompleted &&
    !isFailed &&
    !isExpired;

  const firstOutputFile = outputFiles[0];

  const finalDownloadUrl =
    downloadUrl ||
    firstOutputFile?.downloadUrl ||
    firstOutputFile?.url ||
    null;

  const showDownload = isCompleted && Boolean(finalDownloadUrl);

  const handleFileSelect = (selectedFile: File) => {
    reset();
    setFile(selectedFile);
  };

  const handleRemoveFile = () => {
    reset();
    setFile(null);
  };

  const handleConvert = async () => {
    if (!file || isBusy) return;

    try {
      await convertPdfToExcel(file, {
        preserveFormatting: true,
      });
    } catch {
      // Conversion errors are managed by useExcelPdf.
    }
  };

  const handleBackToTool = () => {
    reset();
    setFile(null);
  };

  const handleCheckStatus = async () => {
    if (!documentId || isBusy) return;

    await checkStatus();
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
            PDF to <span className="text-[#fb8500]">Excel</span> Converter
          </h1>

          <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-[#777777] sm:text-base">
            Convert PDF documents into editable Excel spreadsheets while
            preserving the original layout, tables, data, and formatting.
          </p>
        </header>

        {/* UPLOAD SECTION */}

        {!documentId && (
          <section
            id="pdf-to-excel-upload"
            className="rounded-3xl border border-[#e9e3df] bg-white p-5 shadow-xl shadow-[#fb8500]/5 sm:p-8"
          >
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
                  Conversion Settings
                </h3>

                <p className="mt-1 text-xs text-[#888888]">
                  Your PDF will be converted into Excel while preserving
                  its original formatting as much as possible.
                </p>
              </div>

              <div className="flex items-start gap-4 rounded-2xl border border-[#fb8500] bg-[#fff7f2] p-5 shadow-md shadow-[#fb8500]/10">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#fb8500] text-white">
                  <DocumentIcon className="h-7 w-7" />
                </div>

                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h4 className="text-sm font-extrabold text-[#202020]">
                      Same Format
                    </h4>

                    <span className="rounded-full border border-[#fb8500]/20 bg-[#fb8500]/10 px-3 py-1.5 text-[9px] font-extrabold tracking-wide text-[#e87500]">
                      RECOMMENDED
                    </span>
                  </div>

                  <p className="mt-2 text-xs leading-relaxed text-[#777777]">
                    Convert PDF documents into editable Excel spreadsheets
                    while preserving tables, rows, columns, layout, and
                    formatting as closely as possible.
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
                  Convert PDF to Excel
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
                Your Excel spreadsheet is being generated. Please wait
                while the conversion is completed.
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

        {/* SUCCESS */}

        {showDownload && (
          <div className="mt-6">
            <ConversionResult
              outputFiles={outputFiles}
              status="completed"
              title="Conversion Completed!"
              description="Your PDF document has been successfully converted into an editable Excel spreadsheet and is ready to download."
              downloadLabel="Download Excel"
              onConvertAnother={handleBackToTool}
            />
          </div>
        )}

        {/* COMPLETED WITHOUT DOWNLOAD URL */}

        {isCompleted && !finalDownloadUrl && (
          <div className="mt-6">
            <ConversionResult
              outputFiles={[]}
              status="completed"
              title="Conversion Completed"
              description="The conversion has completed, but the Excel output file is not available yet. Please check the status again or return to the tool."
              onConvertAnother={handleBackToTool}
            />

            <div className="mt-4 text-center">
              <button
                type="button"
                onClick={handleCheckStatus}
                disabled={isBusy}
                className="text-sm font-bold text-[#e87500] underline disabled:opacity-50"
              >
                {isBusy ? "Checking..." : "Check status again"}
              </button>
            </div>
          </div>
        )}

        {/* FAILED */}

        {isFailed && (
          <div className="mt-6 space-y-4">
            <ConversionError
              error={error || "PDF to Excel conversion failed."}
              type="conversion"
              onRetry={handleBackToTool}
            />

            <p className="text-center text-xs text-[#888888]">
              Starting again creates a new conversion request.
            </p>
          </div>
        )}

        {/* EXPIRED */}

        {isExpired && (
          <div className="mt-6">
            <ConversionResult
              outputFiles={[]}
              status="expired"
              title="Conversion Expired"
              error={error || "This conversion has expired."}
              onConvertAnother={handleBackToTool}
            />
          </div>
        )}

        {/* INSTRUCTIONS */}

        {!documentId && (
          <>
            <section className="mt-8 rounded-3xl border border-[#e9e3df] bg-white p-6 shadow-sm sm:p-7">
              <h2 className="text-lg font-black text-[#202020]">
                How to Convert PDF to Excel
              </h2>

              <div className="mt-5 space-y-4">
                {[
                  "Select or drag and drop a PDF document.",
                  "Click Convert PDF to Excel.",
                  "Wait for processing and download your Excel spreadsheet.",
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
                  PDF files containing tables and structured data are
                  generally better suited for Excel conversion. Results
                  depend on the original PDF layout and conversion service.
                </p>
              </div>
            </section>

            {/* SEO INTRODUCTION */}

            <section className="mt-6 rounded-3xl border border-[#e9e3df] bg-white p-6 shadow-sm sm:p-7">
              <h2 className="text-lg font-black text-[#202020]">
                Convert PDF to Excel Online for Free
              </h2>

              <div className="mt-4 space-y-3 text-sm leading-7 text-[#666666]">
                <p>
                  Convert PDF to Excel online with MeetTools. This PDF
                  to Excel converter helps you turn PDF documents
                  containing tables and structured information into
                  editable Excel spreadsheets. You can use the converted
                  spreadsheet to organize, review, and work with your data.
                </p>

                <p>
                  Upload your PDF document and start the conversion.
                  The tool processes the document and generates an Excel
                  file while aiming to retain the original table structure,
                  rows, columns, and formatting as closely as possible.
                </p>

                <p>
                  PDF to Excel conversion is useful when you need to
                  work with information from reports, invoices, financial
                  documents, statements, or other PDFs containing tabular
                  data. The quality of the result depends on the structure
                  and readability of the original PDF.
                </p>
              </div>
            </section>

            {/* USEFUL CONTENT / FEATURES */}

            <section className="mt-6 rounded-3xl border border-[#e9e3df] bg-white p-6 shadow-sm sm:p-7">
              <h2 className="text-lg font-black text-[#202020]">
                PDF to Excel Converter Features
              </h2>

              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <div className="rounded-2xl border border-[#eee5df] bg-[#fffaf6] p-4">
                  <h3 className="font-extrabold text-[#333333]">
                    Convert PDF Tables
                  </h3>

                  <p className="mt-2 text-sm leading-6 text-[#777777]">
                    Extract structured table information from PDF
                    documents and convert it into an Excel spreadsheet.
                  </p>
                </div>

                <div className="rounded-2xl border border-[#eee5df] bg-[#fffaf6] p-4">
                  <h3 className="font-extrabold text-[#333333]">
                    Editable Excel Output
                  </h3>

                  <p className="mt-2 text-sm leading-6 text-[#777777]">
                    Work with converted spreadsheet data in an
                    editable Excel file instead of a static PDF.
                  </p>
                </div>

                <div className="rounded-2xl border border-[#eee5df] bg-[#fffaf6] p-4">
                  <h3 className="font-extrabold text-[#333333]">
                    Preserve Formatting
                  </h3>

                  <p className="mt-2 text-sm leading-6 text-[#777777]">
                    The conversion process aims to retain the
                    original document&apos;s table layout and formatting
                    where possible.
                  </p>
                </div>

                <div className="rounded-2xl border border-[#eee5df] bg-[#fffaf6] p-4">
                  <h3 className="font-extrabold text-[#333333]">
                    25MB PDF Upload Limit
                  </h3>

                  <p className="mt-2 text-sm leading-6 text-[#777777]">
                    Upload a PDF document within the 25MB file
                    size limit supported by this page.
                  </p>
                </div>

                <div className="rounded-2xl border border-[#eee5df] bg-[#fffaf6] p-4 sm:col-span-2">
                  <h3 className="font-extrabold text-[#333333]">
                    Simple Online Conversion
                  </h3>

                  <p className="mt-2 text-sm leading-6 text-[#777777]">
                    Upload your PDF, start the conversion, monitor
                    its progress, and download the generated Excel
                    spreadsheet when processing is complete.
                  </p>
                </div>
              </div>
            </section>

            {/* FAQ SECTION */}

            <section className="mt-6 rounded-3xl border border-[#e9e3df] bg-white p-6 shadow-sm sm:p-7">
              <h2 className="text-lg font-black text-[#202020]">
                Frequently Asked Questions
              </h2>

              <div className="mt-5 space-y-3">
                <details className="group rounded-xl border border-[#eee5df] bg-[#fffaf6] p-4">
                  <summary className="cursor-pointer font-bold text-[#333333]">
                    How can I convert PDF to Excel online?
                  </summary>

                  <p className="mt-3 text-sm leading-7 text-[#666666]">
                    Upload your PDF document using the file uploader
                    and click Convert PDF to Excel. Wait for the
                    conversion to finish, then download the generated
                    Excel spreadsheet.
                  </p>
                </details>

                <details className="group rounded-xl border border-[#eee5df] bg-[#fffaf6] p-4">
                  <summary className="cursor-pointer font-bold text-[#333333]">
                    Is this PDF to Excel converter free?
                  </summary>

                  <p className="mt-3 text-sm leading-7 text-[#666666]">
                    MeetTools provides an online PDF to Excel conversion
                    tool that you can use without installing additional
                    desktop conversion software.
                  </p>
                </details>

                <details className="group rounded-xl border border-[#eee5df] bg-[#fffaf6] p-4">
                  <summary className="cursor-pointer font-bold text-[#333333]">
                    Can I convert PDF tables into Excel?
                  </summary>

                  <p className="mt-3 text-sm leading-7 text-[#666666]">
                    Yes. The tool is designed to convert PDF documents
                    containing structured tables into Excel spreadsheets.
                    The result depends on how clearly the tables are
                    represented in the source PDF.
                  </p>
                </details>

                <details className="group rounded-xl border border-[#eee5df] bg-[#fffaf6] p-4">
                  <summary className="cursor-pointer font-bold text-[#333333]">
                    Will the converted Excel file be editable?
                  </summary>

                  <p className="mt-3 text-sm leading-7 text-[#666666]">
                    The converter generates an Excel spreadsheet so
                    you can work with the converted data in a spreadsheet
                    application. The exact structure depends on the
                    original PDF content.
                  </p>
                </details>

                <details className="group rounded-xl border border-[#eee5df] bg-[#fffaf6] p-4">
                  <summary className="cursor-pointer font-bold text-[#333333]">
                    Does PDF to Excel conversion preserve formatting?
                  </summary>

                  <p className="mt-3 text-sm leading-7 text-[#666666]">
                    The conversion process aims to preserve the original
                    layout, tables, rows, columns, and formatting.
                    Complex layouts may not convert exactly as they
                    appear in the original PDF.
                  </p>
                </details>

                <details className="group rounded-xl border border-[#eee5df] bg-[#fffaf6] p-4">
                  <summary className="cursor-pointer font-bold text-[#333333]">
                    What is the maximum PDF file size?
                  </summary>

                  <p className="mt-3 text-sm leading-7 text-[#666666]">
                    This page accepts PDF documents up to 25MB per file.
                  </p>
                </details>

                <details className="group rounded-xl border border-[#eee5df] bg-[#fffaf6] p-4">
                  <summary className="cursor-pointer font-bold text-[#333333]">
                    Can scanned PDFs be converted into Excel?
                  </summary>

                  <p className="mt-3 text-sm leading-7 text-[#666666]">
                    Scanned PDFs contain image-based content rather than
                    directly selectable text. Conversion results depend
                    on the document and the capabilities of the
                    conversion process. Text recognition may be needed
                    for scanned documents.
                  </p>
                </details>
              </div>
            </section>

            {/* RELATED TOOLS / INTERNAL LINKS */}

            <section className="mt-6 rounded-3xl border border-[#e9e3df] bg-white p-6 shadow-sm sm:p-7">
              <h2 className="text-lg font-black text-[#202020]">
                Explore More Free MeetTools
              </h2>

              <p className="mt-3 text-sm leading-7 text-[#666666]">
                Explore other MeetTools document converters and
                image utilities for your everyday file tasks.
              </p>

              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                <a
                  href="/tools/excel-pdf"
                  className="rounded-xl border border-[#eee5df] bg-[#fffaf6] p-4 transition hover:border-[#fb8500]/50 hover:bg-[#fff3e8]"
                >
                  <span className="font-extrabold text-[#333333]">
                    Excel to PDF
                  </span>

                  <span className="mt-1 block text-sm text-[#777777]">
                    Convert Excel spreadsheets into PDF documents.
                  </span>
                </a>

                <a
                  href="/tools/pdf-word"
                  className="rounded-xl border border-[#eee5df] bg-[#fffaf6] p-4 transition hover:border-[#fb8500]/50 hover:bg-[#fff3e8]"
                >
                  <span className="font-extrabold text-[#333333]">
                    PDF to Word
                  </span>

                  <span className="mt-1 block text-sm text-[#777777]">
                    Convert PDF documents into editable Word files.
                  </span>
                </a>

                <a
                  href="/tools/word-pdf"
                  className="rounded-xl border border-[#eee5df] bg-[#fffaf6] p-4 transition hover:border-[#fb8500]/50 hover:bg-[#fff3e8]"
                >
                  <span className="font-extrabold text-[#333333]">
                    Word to PDF
                  </span>

                  <span className="mt-1 block text-sm text-[#777777]">
                    Convert Word documents into PDF files.
                  </span>
                </a>

                <Link
                  href="/tools/resize"
                  className="rounded-xl border border-[#eee5df] bg-[#fffaf6] p-4 transition hover:border-[#fb8500]/50 hover:bg-[#fff3e8]"
                >
                  <span className="font-extrabold text-[#333333]">
                    Image Resizer
                  </span>

                  <span className="mt-1 block text-sm text-[#777777]">
                    Resize images online for different uses.
                  </span>
                </Link>
              </div>
            </section>
          </>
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
