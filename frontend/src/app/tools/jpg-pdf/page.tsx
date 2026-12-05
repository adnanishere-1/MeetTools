
"use client";

import { useState } from "react";
import Link from "next/link";
import FileUploader from "@/components/document/FileUploader";
import ConversionResult from "@/components/document/ConversionResult";
import ConversionError from "@/components/document/ConversionError";

import usePdfImage from "@/hooks/document/usePdfImage";

function ImageIcon({ className = "h-8 w-8" }: { className?: string }) {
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
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <circle cx="8.5" cy="8.5" r="1.5" />
      <path d="m21 15-5-5L5 21" />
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

export default function JpgToPdf() {
  const [file, setFile] = useState<File | null>(null);

  const {
    convertJpgToPdf,
    checkStatus,
    reset,
    isLoading,
    isPolling,
    error,
    documentId,
    status,
    progress,
    outputFiles,
  } = usePdfImage();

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

  // CONVERT JPG TO PDF
  const handleConvert = async () => {
    if (!file || isBusy) return;

    try {
      await convertJpgToPdf(file);
    } catch {
      // Error state is managed by usePdfImage.
    }
  };

  // CHECK STATUS
  const handleCheckStatus = async () => {
    if (!documentId || isBusy) return;

    await checkStatus();
  };

  // BACK TO TOOL / NEW CONVERSION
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
            <ImageIcon />
          </div>

          <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-[#fb8500]/20 bg-[#fb8500]/10 px-4 py-2 text-xs font-bold tracking-wide text-[#e87500]">
            <span className="h-2 w-2 rounded-full bg-[#fb8500]" />
            MEETTOOLS DOCUMENT CONVERTER
          </div>

          <h1 className="text-3xl font-black tracking-tight text-[#171717] sm:text-4xl">
            JPG to <span className="text-[#fb8500]">PDF</span> Converter
          </h1>

          <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-[#777777] sm:text-base">
            Convert your JPG and JPEG images into PDF documents while
            maintaining the original image quality and appearance.
          </p>
        </header>

        {/* UPLOAD AND SETTINGS */}

        {!documentId && (
          <>
            <section className="rounded-3xl border border-[#e9e3df] bg-white p-5 shadow-xl shadow-[#fb8500]/5 sm:p-8">

              <div className="mb-6 flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#fb8500]/10 text-[#fb8500]">
                  <ImageIcon className="h-5 w-5" />
                </div>

                <div>
                  <h2 className="text-lg font-extrabold text-[#202020]">
                    Upload JPG Image
                  </h2>

                  <p className="mt-0.5 text-xs text-[#888888]">
                    Select or drag and drop your JPG or JPEG image.
                  </p>
                </div>
              </div>

              <div className="rounded-2xl border border-[#fb8500]/15 bg-[#fffaf6] p-2 sm:p-4">
                <FileUploader
                  accept={[".jpg", ".jpeg"]}
                  maxSizeMB={25}
                  selectedFile={file}
                  onFileSelect={handleFileSelect}
                  onRemove={handleRemoveFile}
                  disabled={isBusy}
                />
              </div>

              {/* IMAGE PREVIEW */}

              {file && (
                <div className="mt-5 overflow-hidden rounded-2xl border border-[#fb8500]/15 bg-[#fffaf6] p-4">
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <h3 className="text-sm font-extrabold text-[#202020]">
                      Image Preview
                    </h3>

                    <span className="rounded-full border border-[#fb8500]/20 bg-[#fb8500]/10 px-3 py-1.5 text-[9px] font-extrabold tracking-wide text-[#e87500]">
                      JPG IMAGE
                    </span>
                  </div>

                  <img
                    src={URL.createObjectURL(file)}
                    alt="Selected JPG preview"
                    className="mx-auto max-h-72 max-w-full rounded-xl object-contain"
                  />

                  <p className="mt-3 truncate text-center text-xs text-[#888888]">
                    {file.name}
                  </p>
                </div>
              )}

              {/* CONVERSION SETTINGS */}

              <div className="mt-8">
                <div className="mb-5">
                  <h3 className="text-base font-extrabold text-[#202020]">
                    Conversion Settings
                  </h3>

                  <p className="mt-1 text-xs text-[#888888]">
                    Your image will be converted into PDF while preserving
                    its original appearance and quality.
                  </p>
                </div>

                <div className="flex items-start gap-4 rounded-2xl border border-[#fb8500] bg-[#fff7f2] p-5 shadow-md shadow-[#fb8500]/10">
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#fb8500] text-white">
                    <ImageIcon className="h-7 w-7" />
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
                      Convert your JPG or JPEG image into PDF while
                      preserving its original appearance, image quality,
                      colors, and proportions as closely as possible.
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
                    Uploading Image...
                  </>
                ) : (
                  <>
                    <ImageIcon className="h-5 w-5" />
                    Convert JPG to PDF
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

            {/* HOW TO USE */}

            <section className="mt-8 rounded-3xl border border-[#e9e3df] bg-white p-6 shadow-sm sm:p-7">
              <h2 className="text-lg font-black text-[#202020]">
                How to Convert JPG to PDF
              </h2>

              <div className="mt-5 space-y-4">
                {[
                  "Select or drag and drop your JPG or JPEG image.",
                  "Preview your selected image before conversion.",
                  "Click Convert JPG to PDF.",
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
                  Make sure your JPG image is clear and within the 25MB
                  file size limit for a smooth conversion.
                </p>
              </div>
            </section>

            {/* SEO INTRODUCTION */}

            <section className="mt-6 rounded-3xl border border-[#e9e3df] bg-white p-6 shadow-sm sm:p-7">
              <h2 className="text-lg font-black text-[#202020]">
                Convert JPG to PDF Online for Free
              </h2>

              <div className="mt-4 space-y-3 text-sm leading-7 text-[#666666]">
                <p>
                  Convert JPG to PDF online with MeetTools. This free
                  JPG to PDF converter helps you turn JPG and JPEG images
                  into PDF documents that are easier to share, store,
                  and view across different devices.
                </p>

                <p>
                  Upload your JPG or JPEG image, check its preview,
                  and start the conversion. Your selected image is
                  converted into a PDF document while keeping its
                  original appearance and proportions as closely
                  as the conversion process allows.
                </p>

                <p>
                  Whether you need a PDF version of a photograph,
                  scanned image, document picture, or other JPG image,
                  MeetTools provides a straightforward online conversion
                  process without requiring you to install desktop
                  software.
                </p>
              </div>
            </section>

            {/* USEFUL CONTENT / FEATURES */}

            <section className="mt-6 rounded-3xl border border-[#e9e3df] bg-white p-6 shadow-sm sm:p-7">
              <h2 className="text-lg font-black text-[#202020]">
                JPG to PDF Converter Features
              </h2>

              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <div className="rounded-2xl border border-[#eee5df] bg-[#fffaf6] p-4">
                  <h3 className="font-extrabold text-[#333333]">
                    JPG and JPEG Support
                  </h3>

                  <p className="mt-2 text-sm leading-6 text-[#777777]">
                    Convert images in JPG and JPEG formats into
                    PDF documents using a simple upload process.
                  </p>
                </div>

                <div className="rounded-2xl border border-[#eee5df] bg-[#fffaf6] p-4">
                  <h3 className="font-extrabold text-[#333333]">
                    Image Preview
                  </h3>

                  <p className="mt-2 text-sm leading-6 text-[#777777]">
                    Preview your selected image before starting
                    the conversion to make sure you have chosen
                    the correct file.
                  </p>
                </div>

                <div className="rounded-2xl border border-[#eee5df] bg-[#fffaf6] p-4">
                  <h3 className="font-extrabold text-[#333333]">
                    Original Appearance
                  </h3>

                  <p className="mt-2 text-sm leading-6 text-[#777777]">
                    Convert your image while aiming to preserve
                    its original appearance, colors, and proportions.
                  </p>
                </div>

                <div className="rounded-2xl border border-[#eee5df] bg-[#fffaf6] p-4">
                  <h3 className="font-extrabold text-[#333333]">
                    Up to 25MB File Size
                  </h3>

                  <p className="mt-2 text-sm leading-6 text-[#777777]">
                    Upload a JPG or JPEG image within the
                    25MB file size limit supported by this tool.
                  </p>
                </div>

                <div className="rounded-2xl border border-[#eee5df] bg-[#fffaf6] p-4 sm:col-span-2">
                  <h3 className="font-extrabold text-[#333333]">
                    Simple PDF Download
                  </h3>

                  <p className="mt-2 text-sm leading-6 text-[#777777]">
                    After the conversion is completed, download
                    the generated PDF document using the result
                    section.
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
                    How can I convert JPG to PDF online?
                  </summary>

                  <p className="mt-3 text-sm leading-7 text-[#666666]">
                    Select or drag and drop your JPG or JPEG image
                    into the uploader. Preview the image, click
                    Convert JPG to PDF, and download your PDF
                    document after processing is complete.
                  </p>
                </details>

                <details className="group rounded-xl border border-[#eee5df] bg-[#fffaf6] p-4">
                  <summary className="cursor-pointer font-bold text-[#333333]">
                    Is this JPG to PDF converter free?
                  </summary>

                  <p className="mt-3 text-sm leading-7 text-[#666666]">
                    You can use the MeetTools JPG to PDF converter
                    online without installing additional desktop
                    conversion software.
                  </p>
                </details>

                <details className="group rounded-xl border border-[#eee5df] bg-[#fffaf6] p-4">
                  <summary className="cursor-pointer font-bold text-[#333333]">
                    Which image formats are supported?
                  </summary>

                  <p className="mt-3 text-sm leading-7 text-[#666666]">
                    This tool accepts JPG and JPEG image files.
                    Other image formats are not included in the
                    uploader&apos;s accepted file types.
                  </p>
                </details>

                <details className="group rounded-xl border border-[#eee5df] bg-[#fffaf6] p-4">
                  <summary className="cursor-pointer font-bold text-[#333333]">
                    What is the maximum JPG file size?
                  </summary>

                  <p className="mt-3 text-sm leading-7 text-[#666666]">
                    The uploader supports JPG and JPEG images
                    up to 25MB per file.
                  </p>
                </details>

                <details className="group rounded-xl border border-[#eee5df] bg-[#fffaf6] p-4">
                  <summary className="cursor-pointer font-bold text-[#333333]">
                    Does converting JPG to PDF reduce image quality?
                  </summary>

                  <p className="mt-3 text-sm leading-7 text-[#666666]">
                    The converter aims to preserve the image&apos;s
                    original appearance and proportions. The final
                    result can depend on the source image and
                    conversion process.
                  </p>
                </details>

                <details className="group rounded-xl border border-[#eee5df] bg-[#fffaf6] p-4">
                  <summary className="cursor-pointer font-bold text-[#333333]">
                    Can I convert multiple JPG images at once?
                  </summary>

                  <p className="mt-3 text-sm leading-7 text-[#666666]">
                    The current uploader and conversion flow accept
                    one selected image per conversion request.
                    You can start another conversion for a different
                    image afterward.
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
                Explore other MeetTools utilities to convert documents
                and prepare images for your projects.
              </p>

              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                <a
                  href="/tools/pdf-word"
                  className="rounded-xl border border-[#eee5df] bg-[#fffaf6] p-4 transition hover:border-[#fb8500]/50 hover:bg-[#fff3e8]"
                >
                  <span className="font-extrabold text-[#333333]">
                    PDF to Word
                  </span>

                  <span className="mt-1 block text-sm text-[#777777]">
                    Convert PDF documents into Word files.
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

                <a
                  href="/tools/enhance"
                  className="rounded-xl border border-[#eee5df] bg-[#fffaf6] p-4 transition hover:border-[#fb8500]/50 hover:bg-[#fff3e8]"
                >
                  <span className="font-extrabold text-[#333333]">
                    Image Enhancer
                  </span>

                  <span className="mt-1 block text-sm text-[#777777]">
                    Improve the appearance of your images online.
                  </span>
                </a>
              </div>
            </section>
          </>
        )}

        {/* PROCESSING */}

        {isProcessing && (
          <section className="mt-6 overflow-hidden rounded-3xl border border-[#fb8500]/20 bg-white p-6 shadow-xl shadow-[#fb8500]/5 sm:p-8">
            <div className="flex flex-col items-center text-center">
              <div className="relative mb-6 flex h-24 w-24 items-center justify-center">
                <div className="absolute inset-0 animate-ping rounded-full bg-[#fb8500]/10" />

                <div className="absolute inset-1 animate-spin rounded-full border-4 border-[#fb8500]/15 border-t-[#fb8500]" />

                <div className="relative flex h-16 w-16 items-center justify-center rounded-2xl bg-[#fb8500]/10 text-[#fb8500]">
                  <ImageIcon />
                </div>
              </div>

              <div className="mb-3 rounded-full bg-[#fb8500]/10 px-3 py-1.5 text-[10px] font-extrabold tracking-widest text-[#e87500]">
                CONVERSION IN PROGRESS
              </div>

              <h2 className="text-xl font-black text-[#202020]">
                Converting Your JPG Image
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
              Please keep this page open while your image is processing.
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
          <div className="mt-6">
            <ConversionResult
              outputFiles={outputFiles}
              title="Conversion Completed!"
              description="Your JPG image has been successfully converted into a PDF document."
              status="completed"
              onConvertAnother={handleNewConversion}
              downloadLabel="Download PDF File"
            />
          </div>
        )}

        {/* COMPLETED WITHOUT OUTPUT */}

        {isCompleted && outputFiles.length === 0 && (
          <div className="mt-6">
            <ConversionResult
              outputFiles={[]}
              title="Conversion Completed"
              description="The conversion completed, but the output file is not available."
              status="completed"
              onConvertAnother={handleNewConversion}
            />
          </div>
        )}

        {/* FAILED */}

        {isFailed && (
          <div className="mt-6 space-y-4">
            <ConversionError
              error={error || "JPG to PDF conversion failed."}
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
          <div className="mt-6">
            <ConversionResult
              outputFiles={outputFiles}
              title="Conversion Expired"
              description="This conversion has expired. Start a new conversion to continue."
              status="expired"
              error={error || "This conversion has expired."}
              onConvertAnother={handleNewConversion}
            />
          </div>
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
