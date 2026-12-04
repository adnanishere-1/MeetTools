"use client";
import { useState } from "react";

import FileUploader from "@/components/document/FileUploader";
import ConversionProgress from "@/components/document/ConversionProgress";
import ConversionResult from "@/components/document/ConversionResult";
import ConversionError from "@/components/document/ConversionError";

import useHtmlPdf from "@/hooks/document/useHtmlPdf";

import type {
  HtmlPdfConversionInput,
} from "@/services/document/document.types";

function HtmlToPdf() {
  const [file, setFile] = useState<File | null>(null);

  // Backend-supported HTML to PDF options
  const [pageSize, setPageSize] =
    useState<NonNullable<HtmlPdfConversionInput["options"]>["pageSize"]>("A4");

  const [orientation, setOrientation] =
    useState<NonNullable<HtmlPdfConversionInput["options"]>["orientation"]>(
      "portrait"
    );

  const [printBackground, setPrintBackground] = useState(true);

  const [margin, setMargin] =
    useState<NonNullable<HtmlPdfConversionInput["options"]>["margin"]>(
      "default"
    );

  const {
    convertHtmlToPdf,
    checkStatus,
    reset,
    isLoading,
    isPolling,
    error,
    documentId,
    status,
    progress,
    outputFiles,
  } = useHtmlPdf();

  const isBusy = isLoading || isPolling;

  const isCompleted = status === "completed";
  const isFailed = status === "failed";
  const isExpired = status === "expired";

  const showResult =
    isCompleted && outputFiles.length > 0;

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
  // CONVERT HTML TO PDF
  // =====================================

  const handleConvert = async () => {
    if (!file || isBusy) return;

    try {
      await convertHtmlToPdf(file, {
        pageSize,
        orientation,
        printBackground,
        margin,
      });
    } catch {
      // Error state is managed by useHtmlPdf.
    }
  };

  // =====================================
  // CHECK STATUS
  // =====================================

  const handleCheckStatus = async () => {
    if (!documentId || isBusy) return;

    await checkStatus();
  };

  // =====================================
  // NEW CONVERSION
  // =====================================

  const handleNewConversion = () => {
    reset();
    setFile(null);
    setPageSize("A4");
    setOrientation("portrait");
    setPrintBackground(true);
    setMargin("default");
  };

  // =====================================
  // RENDER
  // =====================================

  return (
    <main className="min-h-screen bg-gray-50 px-4 py-10">
      <div className="mx-auto max-w-3xl">

        {/* HEADER */}
        <header className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-purple-100 text-purple-700">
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
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <path d="M14 2v6h6" />
              <path d="M8 13h8M8 17h8" />
              <path d="M8 10h2" />
            </svg>
          </div>

          <h1 className="text-3xl font-bold text-gray-900">
            HTML to PDF Converter
          </h1>

          <p className="mx-auto mt-3 max-w-xl text-gray-600">
            Convert your HTML files into PDF documents with
            customizable page settings.
          </p>
        </header>

        {/* UPLOAD SECTION */}
        {!documentId && (
          <section className="rounded-2xl border border-gray-200 bg-white p-6 shadow-sm">

            <div className="mb-5">
              <h2 className="text-lg font-semibold text-gray-900">
                Upload HTML File
              </h2>

              <p className="mt-1 text-sm text-gray-500">
                Select an HTML file to convert into PDF.
              </p>
            </div>

            <FileUploader
              accept={[".html"]}
              maxSizeMB={25}
              selectedFile={file}
              onFileSelect={handleFileSelect}
              onRemove={handleRemoveFile}
              disabled={isBusy}
            />

            {/* PDF OPTIONS */}
            <div className="mt-7 space-y-6">

              {/* PAGE SIZE */}
              <div>
                <label
                  htmlFor="page-size"
                  className="mb-2 block text-sm font-semibold text-gray-800"
                >
                  Page Size
                </label>

                <select
                  id="page-size"
                  value={pageSize}
                  onChange={(event) =>
                    setPageSize(
                      event.target.value as typeof pageSize
                    )
                  }
                  disabled={isBusy}
                  className="w-full rounded-xl border border-gray-300 bg-white px-4 py-3 text-sm text-gray-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:opacity-50"
                >
                  <option value="A4">A4</option>
                  <option value="A3">A3</option>
                  <option value="A5">A5</option>
                  <option value="Letter">Letter</option>
                  <option value="Legal">Legal</option>
                </select>
              </div>

              {/* ORIENTATION */}
              <div>
                <label
                  htmlFor="orientation"
                  className="mb-2 block text-sm font-semibold text-gray-800"
                >
                  Page Orientation
                </label>

                <select
                  id="orientation"
                  value={orientation}
                  onChange={(event) =>
                    setOrientation(
                      event.target.value as typeof orientation
                    )
                  }
                  disabled={isBusy}
                  className="w-full rounded-xl border border-gray-300 bg-white px-4 py-3 text-sm text-gray-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:opacity-50"
                >
                  <option value="portrait">Portrait</option>
                  <option value="landscape">Landscape</option>
                </select>
              </div>

              {/* MARGIN */}
              <div>
                <label
                  htmlFor="margin"
                  className="mb-2 block text-sm font-semibold text-gray-800"
                >
                  Page Margins
                </label>

                <select
                  id="margin"
                  value={margin}
                  onChange={(event) =>
                    setMargin(
                      event.target.value as typeof margin
                    )
                  }
                  disabled={isBusy}
                  className="w-full rounded-xl border border-gray-300 bg-white px-4 py-3 text-sm text-gray-700 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:opacity-50"
                >
                  <option value="default">Default</option>
                  <option value="none">No Margin</option>
                  <option value="small">Small</option>
                  <option value="large">Large</option>
                </select>
              </div>

              {/* PRINT BACKGROUND */}
              <div className="rounded-xl border border-gray-200 bg-gray-50 p-4">
                <label className="flex cursor-pointer items-start gap-3">
                  <input
                    type="checkbox"
                    checked={printBackground}
                    onChange={(event) =>
                      setPrintBackground(event.target.checked)
                    }
                    disabled={isBusy}
                    className="mt-1 h-4 w-4 rounded border-gray-300 accent-blue-600"
                  />

                  <span>
                    <span className="block text-sm font-semibold text-gray-800">
                      Print Background
                    </span>

                    <span className="mt-1 block text-xs text-gray-500">
                      Include background colors and images in the generated PDF.
                    </span>
                  </span>
                </label>
              </div>

            </div>

            {/* CONVERT BUTTON */}
            <button
              type="button"
              onClick={handleConvert}
              disabled={!file || isBusy}
              className="mt-8 flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3.5 font-semibold text-white transition-colors hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isLoading ? (
                <>
                  <span className="h-5 w-5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                  Uploading...
                </>
              ) : (
                "Convert HTML to PDF"
              )}
            </button>

            <p className="mt-3 text-center text-xs text-gray-400">
              Your HTML file will be uploaded to the conversion service.
            </p>
          </section>
        )}

        {/* CONVERSION PROGRESS */}
        {documentId && status && (
          <div className="mt-6">
            <ConversionProgress
              status={status}
              progress={progress}
              fileName={file?.name}
              error={error}
            />
          </div>
        )}

        {/* MANUAL STATUS CHECK */}
        {documentId &&
          (status === "pending" || status === "processing") && (
            <button
              type="button"
              onClick={handleCheckStatus}
              disabled={isBusy}
              className="mt-4 text-sm font-medium text-blue-600 hover:text-blue-700 disabled:opacity-50"
            >
              Check conversion status
            </button>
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
              className="w-full rounded-xl border border-gray-300 bg-white px-5 py-3 font-medium text-gray-700 transition-colors hover:bg-gray-50"
            >
              Convert Another HTML File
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
              className="mt-4 w-full rounded-xl border border-gray-300 bg-white px-5 py-3 font-medium text-gray-700 hover:bg-gray-50"
            >
              Start New Conversion
            </button>
          </div>
        )}

        {/* FAILED */}
        {isFailed && (
          <div className="mt-6 space-y-4">
            <ConversionError
              error={error || "HTML to PDF conversion failed."}
              type="conversion"
              onRetry={handleNewConversion}
            />

            <p className="text-center text-xs text-gray-500">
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
              className="w-full rounded-xl bg-blue-600 px-5 py-3 font-medium text-white hover:bg-blue-700"
            >
              Upload Another HTML File
            </button>
          </div>
        )}

        {/* INSTRUCTIONS */}
        {!documentId && (
          <section className="mt-8 rounded-xl border border-gray-200 bg-white p-5">
            <h2 className="font-semibold text-gray-900">
              How to convert HTML to PDF
            </h2>

            <ol className="mt-4 space-y-3 text-sm text-gray-600">
              <li className="flex gap-3">
                <span className="font-semibold text-blue-600">1.</span>
                Upload your HTML file.
              </li>

              <li className="flex gap-3">
                <span className="font-semibold text-blue-600">2.</span>
                Select page size, orientation and margins.
              </li>

              <li className="flex gap-3">
                <span className="font-semibold text-blue-600">3.</span>
                Choose whether to print background colors and images.
              </li>

              <li className="flex gap-3">
                <span className="font-semibold text-blue-600">4.</span>
                Click Convert HTML to PDF and download the result.
              </li>
            </ol>
          </section>
        )}

      </div>
    </main>
  );
}

export default HtmlToPdf;
