
"use client";

import { useState } from "react";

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

export default function PdfToPng() {
  const [file, setFile] = useState<File | null>(null);

  const {
    convertPdfToPng,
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

  // CONVERT PDF TO PNG
  const handleConvert = async () => {
    if (!file || isBusy) return;

    try {
      await convertPdfToPng(file);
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
            PDF to <span className="text-[#fb8500]">PNG</span> Converter
          </h1>

          <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-[#777777] sm:text-base">
            Convert your PDF pages into high-quality PNG images while
            maintaining the original page appearance and quality.
          </p>
        </header>

        {/* UPLOAD AND SETTINGS */}

        {!documentId && (
          <section className="rounded-3xl border border-[#e9e3df] bg-white p-5 shadow-xl shadow-[#fb8500]/5 sm:p-8">

            <div className="mb-6 flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#fb8500]/10 text-[#fb8500]">
                <ImageIcon className="h-5 w-5" />
              </div>

              <div>
                <h2 className="text-lg font-extrabold text-[#202020]">
                  Upload PDF Document
                </h2>

                <p className="mt-0.5 text-xs text-[#888888]">
                  Select or drag and drop your PDF document.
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
                  Your PDF pages will be converted into PNG images while
                  preserving their original appearance and quality.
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
                    Convert every PDF page into a separate PNG image while
                    preserving its original layout, colors, and proportions
                    as closely as possible.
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
                  Uploading PDF...
                </>
              ) : (
                <>
                  <ImageIcon className="h-5 w-5" />
                  Convert PDF to PNG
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
                  <ImageIcon />
                </div>
              </div>

              <div className="mb-3 rounded-full bg-[#fb8500]/10 px-3 py-1.5 text-[10px] font-extrabold tracking-widest text-[#e87500]">
                CONVERSION IN PROGRESS
              </div>

              <h2 className="text-xl font-black text-[#202020]">
                Converting Your PDF
              </h2>

              <p className="mt-2 max-w-md text-sm leading-relaxed text-[#777777]">
                Your PNG images are being generated. Please wait while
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
              Please keep this page open while your PDF is processing.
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
              description="Your PDF pages have been successfully converted into PNG images."
              status="completed"
              onConvertAnother={handleNewConversion}
              downloadLabel="Download PNG Images"
            />
          </div>
        )}

        {/* COMPLETED WITHOUT OUTPUT */}

        {isCompleted && outputFiles.length === 0 && (
          <div className="mt-6">
            <ConversionResult
              outputFiles={[]}
              title="Conversion Completed"
              description="The conversion completed, but the output files are not available."
              status="completed"
              onConvertAnother={handleNewConversion}
            />
          </div>
        )}

        {/* FAILED */}

        {isFailed && (
          <div className="mt-6 space-y-4">
            <ConversionError
              error={error || "PDF to PNG conversion failed."}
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

        {/* SEO CONTENT */}

        {!documentId && (
          <>
            {/* INSTRUCTIONS */}

            <section className="mt-8 rounded-3xl border border-[#e9e3df] bg-white p-6 shadow-sm sm:p-7">
              <h2 className="text-lg font-black text-[#202020]">
                How to Convert PDF to PNG
              </h2>

              <p className="mt-2 text-sm leading-relaxed text-[#777777]">
                Convert your PDF document into PNG images with the
                MeetTools online PDF to PNG converter. Follow these
                simple steps to get your images.
              </p>

              <div className="mt-5 space-y-4">
                {[
                  "Select or drag and drop your PDF document.",
                  "Review your selected PDF file.",
                  "Click Convert PDF to PNG.",
                  "Wait for processing and download your PNG images.",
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
                  Each page of your PDF will be converted into a separate PNG
                  image. Make sure your PDF is clear and within the 25MB
                  file size limit.
                </p>
              </div>
            </section>

            {/* INTRODUCTION */}

            <section className="mt-6 rounded-3xl border border-[#e9e3df] bg-white p-6 shadow-sm sm:p-7">
              <h2 className="text-xl font-black text-[#202020]">
                Convert PDF to PNG Online for Free
              </h2>

              <div className="mt-4 space-y-3 text-sm leading-7 text-[#666666]">
                <p>
                  Looking for an easy way to convert PDF pages into PNG
                  images? MeetTools provides a simple online PDF to PNG
                  converter that turns your PDF document pages into
                  individual image files without requiring desktop software.
                </p>

                <p>
                  PNG is a widely supported image format that is useful
                  for document previews, presentations, digital designs,
                  screenshots, and sharing individual pages. Converting
                  your PDF into PNG images makes it easier to use document
                  pages in applications that support image files.
                </p>

                <p>
                  Simply upload your PDF document, start the conversion,
                  and wait for processing to finish. Your converted PNG
                  images will be available to download when the conversion
                  is complete.
                </p>
              </div>
            </section>

            {/* FEATURES */}

            <section className="mt-6 rounded-3xl border border-[#e9e3df] bg-white p-6 shadow-sm sm:p-7">
              <h2 className="text-xl font-black text-[#202020]">
                Features of Our PDF to PNG Converter
              </h2>

              <p className="mt-2 text-sm leading-relaxed text-[#777777]">
                Convert your PDF pages into PNG images through a
                straightforward online process.
              </p>

              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                {[
                  {
                    title: "PDF Page Conversion",
                    description:
                      "Convert the pages of your PDF document into separate PNG image files.",
                  },
                  {
                    title: "PNG Image Format",
                    description:
                      "Get your converted PDF pages in the widely supported PNG image format.",
                  },
                  {
                    title: "Original Page Appearance",
                    description:
                      "The conversion aims to retain the original page layout, colors, and proportions.",
                  },
                  {
                    title: "Online PDF Converter",
                    description:
                      "Convert PDF documents directly through your browser without installing desktop software.",
                  },
                  {
                    title: "25 MB File Size Limit",
                    description:
                      "Upload PDF documents up to the supported 25 MB file size limit.",
                  },
                  {
                    title: "Easy Image Download",
                    description:
                      "Access your generated PNG images after the conversion process is completed.",
                  },
                ].map((feature) => (
                  <div
                    key={feature.title}
                    className="rounded-2xl border border-[#fb8500]/10 bg-[#fffaf6] p-4"
                  >
                    <div className="flex items-start gap-3">
                      <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#fb8500]/10 text-[#e87500]">
                        <CheckIcon className="h-4 w-4" />
                      </span>

                      <div>
                        <h3 className="text-sm font-extrabold text-[#202020]">
                          {feature.title}
                        </h3>

                        <p className="mt-1 text-xs leading-relaxed text-[#777777]">
                          {feature.description}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* WHY PNG */}

            <section className="mt-6 rounded-3xl border border-[#e9e3df] bg-white p-6 shadow-sm sm:p-7">
              <h2 className="text-xl font-black text-[#202020]">
                Why Convert PDF Pages to PNG?
              </h2>

              <div className="mt-4 space-y-3 text-sm leading-7 text-[#666666]">
                <p>
                  PDF files are designed to display complete documents,
                  while PNG images are convenient when you need to use
                  individual pages as image files. Converting a PDF to PNG
                  can make document pages easier to include in presentations,
                  graphics, websites, and other digital projects.
                </p>

                <p>
                  PNG supports lossless image compression and is commonly
                  used for graphics, diagrams, screenshots, and images
                  containing text. It is a practical format when you need
                  a separate image version of a PDF page.
                </p>
              </div>
            </section>

            {/* FAQ */}

            <section className="mt-6 rounded-3xl border border-[#e9e3df] bg-white p-6 shadow-sm sm:p-7">
              <h2 className="text-xl font-black text-[#202020]">
                Frequently Asked Questions
              </h2>

              <div className="mt-5 space-y-5">
                {[
                  {
                    question: "How can I convert PDF to PNG online?",
                    answer:
                      "Upload your PDF document to the MeetTools PDF to PNG converter, click Convert PDF to PNG, and wait for processing to finish. You can download the generated PNG images when the conversion is complete.",
                  },
                  {
                    question: "Is the PDF to PNG converter free?",
                    answer:
                      "Yes, you can use the MeetTools PDF to PNG converter online for free.",
                  },
                  {
                    question: "Does each PDF page become a separate PNG image?",
                    answer:
                      "Yes. Each page of your uploaded PDF is converted into an individual PNG image.",
                  },
                  {
                    question: "What is the maximum PDF file size?",
                    answer:
                      "The PDF uploader supports files up to 25 MB.",
                  },
                  {
                    question: "Why should I choose PNG instead of JPG?",
                    answer:
                      "PNG is a lossless image format that is commonly useful for graphics, diagrams, screenshots, and pages containing text. JPG is often used for photographic images and smaller image files.",
                  },
                  {
                    question: "Will the original PDF layout be preserved?",
                    answer:
                      "The converter aims to maintain the original page appearance, including layout, colors, and proportions, as closely as possible.",
                  },
                  {
                    question: "Do I need to install any software?",
                    answer:
                      "No. You can use the PDF to PNG converter directly in your web browser.",
                  },
                  {
                    question: "Can I convert a PDF with multiple pages?",
                    answer:
                      "Yes. The converter processes the pages in your PDF document and generates separate PNG images for the pages.",
                  },
                  {
                    question: "What happens if my conversion fails?",
                    answer:
                      "If the conversion fails, the tool displays an error message. You can start a new conversion and upload your PDF document again.",
                  },
                ].map((faq) => (
                  <div
                    key={faq.question}
                    className="border-b border-[#eee7e2] pb-5 last:border-0 last:pb-0"
                  >
                    <h3 className="text-sm font-extrabold text-[#202020]">
                      {faq.question}
                    </h3>

                    <p className="mt-2 text-sm leading-relaxed text-[#777777]">
                      {faq.answer}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            {/* RELATED TOOLS */}

            <section className="mt-6 rounded-3xl border border-[#e9e3df] bg-white p-6 shadow-sm sm:p-7">
              <h2 className="text-xl font-black text-[#202020]">
                Explore More Free MeetTools
              </h2>

              <p className="mt-2 text-sm leading-relaxed text-[#777777]">
                Explore more online tools to convert documents
                and manage your images.
              </p>

              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                {[
                  {
                    title: "PDF to JPG",
                    description:
                      "Convert PDF pages into individual JPG images.",
                    href: "/tools/pdf-jpg",
                  },
                  {
                    title: "JPG to PDF",
                    description:
                      "Convert JPG images into a PDF document.",
                    href: "/tools/jpg-pdf",
                  },
                  {
                    title: "PDF to Word",
                    description:
                      "Convert PDF documents into editable Word files.",
                    href: "/tools/pdf-word",
                  },
                  {
                    title: "Image Resizer",
                    description:
                      "Resize images to your required dimensions or file size.",
                    href: "/tools/resize",
                  },
                ].map((tool) => (
                  <a
                    key={tool.title}
                    href={tool.href}
                    className="group rounded-2xl border border-[#fb8500]/15 bg-[#fffaf6] p-4 transition-all hover:-translate-y-0.5 hover:border-[#fb8500]/40 hover:shadow-md"
                  >
                    <h3 className="text-sm font-extrabold text-[#202020] transition-colors group-hover:text-[#e87500]">
                      {tool.title}
                    </h3>

                    <p className="mt-1 text-xs leading-relaxed text-[#777777]">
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
