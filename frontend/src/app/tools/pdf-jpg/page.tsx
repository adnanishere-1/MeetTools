
"use client";

import { useState } from "react";

import FileUploader from "@/components/document/FileUploader";
import ConversionResult from "@/components/document/ConversionResult";
import ConversionError from "@/components/document/ConversionError";

import usePdfImage from "@/hooks/document/usePdfImage";

function PdfIcon({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <svg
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
      <path d="M8 13h8M8 17h5" />
    </svg>
  );
}

function ImageIcon({ className = "h-8 w-8" }: { className?: string }) {
  return (
    <svg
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

function CheckIcon({ className = "h-5 w-5" }: { className?: string }) {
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

export default function PdfToJpg() {
  const [file, setFile] = useState<File | null>(null);

  const {
    convertPdfToJpg,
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

  // CONVERT PDF TO JPG
  const handleConvert = async () => {
    if (!file || isBusy) return;

    try {
      await convertPdfToJpg(file);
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
            PDF to <span className="text-[#fb8500]">JPG</span> Converter
          </h1>

          <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-[#777777] sm:text-base">
            Convert PDF pages into high-quality JPG images.
            Each PDF page will be converted into a separate image.
          </p>
        </header>

        {/* UPLOAD */}

        {!documentId && (
          <section className="rounded-3xl border border-[#e9e3df] bg-white p-5 shadow-xl shadow-[#fb8500]/5 sm:p-8">

            <div className="mb-6 flex items-center gap-3">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#fb8500]/10 text-[#fb8500]">
                <PdfIcon className="h-5 w-5" />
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
                accept={[".pdf", "application/pdf"]}
                maxSizeMB={100}
                selectedFile={file}
                onFileSelect={handleFileSelect}
                onRemove={handleRemoveFile}
                disabled={isBusy}
                title="Upload your PDF"
                description="Drag and drop your PDF here, or browse files."
              />
            </div>

            {/* SELECTED FILE */}

            {file && (
              <div className="mt-5 flex items-center gap-4 rounded-2xl border border-[#fb8500]/15 bg-[#fffaf6] p-4">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#fb8500]/10 text-[#fb8500]">
                  <PdfIcon className="h-7 w-7" />
                </div>

                <div className="min-w-0 flex-1">
                  <h3 className="text-sm font-extrabold text-[#202020]">
                    PDF Selected
                  </h3>

                  <p className="mt-1 truncate text-xs text-[#777777]">
                    {file.name}
                  </p>

                  <p className="mt-1 text-xs text-[#888888]">
                    {(file.size / (1024 * 1024)).toFixed(2)} MB
                  </p>
                </div>

                <span className="rounded-full border border-green-200 bg-green-50 px-3 py-1.5 text-[10px] font-bold text-green-600">
                  READY
                </span>
              </div>
            )}

            {/* OUTPUT FORMAT */}

            <div className="mt-6 flex items-start gap-4 rounded-2xl border border-[#fb8500] bg-[#fff7f2] p-5 shadow-md shadow-[#fb8500]/10">
              <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#fb8500] text-white">
                <ImageIcon className="h-7 w-7" />
              </div>

              <div className="flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h4 className="text-sm font-extrabold text-[#202020]">
                    JPG Image Output
                  </h4>

                  <span className="rounded-full border border-[#fb8500]/20 bg-[#fb8500]/10 px-3 py-1.5 text-[9px] font-extrabold tracking-wide text-[#e87500]">
                    SELECTED
                  </span>
                </div>

                <p className="mt-2 text-xs leading-relaxed text-[#777777]">
                  Every page of your PDF will be converted into
                  an individual JPG image.
                </p>

                <div className="mt-4 flex items-center gap-2 text-[11px] font-bold text-[#e87500]">
                  <CheckIcon />
                  <span>JPG format</span>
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
                  Convert PDF to JPG
                </>
              )}
            </button>

            <div className="mt-4 flex items-center justify-center gap-2 text-center text-xs text-[#888888]">
              <CheckIcon className="h-4 w-4 text-[#fb8500]" />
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
                Your PDF pages are being converted into JPG images.
                Please wait while processing is completed.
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
              description="Your PDF pages have been successfully converted into JPG images."
              status="completed"
              onConvertAnother={handleNewConversion}
              downloadLabel="Download JPG Images"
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
              error={error || "PDF to JPG conversion failed."}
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
            {/* HOW TO USE */}

            <section className="mt-8 rounded-3xl border border-[#e9e3df] bg-white p-6 shadow-sm sm:p-7">
              <h2 className="text-lg font-black text-[#202020]">
                How to Convert PDF to JPG
              </h2>

              <p className="mt-2 text-sm leading-relaxed text-[#777777]">
                Convert your PDF document into JPG images in a few
                simple steps using the free MeetTools PDF to JPG
                converter.
              </p>

              <div className="mt-5 space-y-4">
                {[
                  "Select or drag and drop your PDF document.",
                  "Click Convert PDF to JPG.",
                  "Wait for processing to complete.",
                  "Download your converted JPG images.",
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
                  Upload your PDF and MeetTools will automatically
                  convert each page into a separate JPG image.
                </p>
              </div>
            </section>

            {/* INTRODUCTION */}

            <section className="mt-6 rounded-3xl border border-[#e9e3df] bg-white p-6 shadow-sm sm:p-7">
              <h2 className="text-xl font-black text-[#202020]">
                Convert PDF to JPG Online for Free
              </h2>

              <div className="mt-4 space-y-3 text-sm leading-7 text-[#666666]">
                <p>
                  Need to turn PDF pages into image files? MeetTools
                  makes it easy to convert PDF to JPG online without
                  installing additional software. Upload your PDF
                  document and the converter processes its pages into
                  individual JPG images.
                </p>

                <p>
                  A JPG version of a PDF page can be useful when you
                  want to share a document page as an image, add it to
                  a presentation, include it in a design, or use it
                  where image files are more convenient than PDFs.
                </p>

                <p>
                  The conversion runs through the MeetTools document
                  conversion service. Once processing is complete,
                  you can download the generated JPG image files.
                </p>
              </div>
            </section>

            {/* FEATURES */}

            <section className="mt-6 rounded-3xl border border-[#e9e3df] bg-white p-6 shadow-sm sm:p-7">
              <h2 className="text-xl font-black text-[#202020]">
                Features of Our PDF to JPG Converter
              </h2>

              <p className="mt-2 text-sm leading-relaxed text-[#777777]">
                Convert PDF pages into JPG images with a simple
                online workflow.
              </p>

              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                {[
                  {
                    title: "PDF Page Conversion",
                    description:
                      "Convert the pages of your PDF document into separate JPG image files.",
                  },
                  {
                    title: "Individual JPG Images",
                    description:
                      "Get each converted PDF page as an individual image instead of one combined file.",
                  },
                  {
                    title: "Online Conversion",
                    description:
                      "Use the converter directly in your browser without installing desktop software.",
                  },
                  {
                    title: "Large File Support",
                    description:
                      "Upload PDF documents up to the supported 100 MB file size limit.",
                  },
                  {
                    title: "Simple Download",
                    description:
                      "Download your generated JPG images after the conversion is completed.",
                  },
                  {
                    title: "Easy Workflow",
                    description:
                      "Select a PDF, start conversion, monitor progress, and access the output files.",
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

            {/* WHY CONVERT PDF TO JPG */}

            <section className="mt-6 rounded-3xl border border-[#e9e3df] bg-white p-6 shadow-sm sm:p-7">
              <h2 className="text-xl font-black text-[#202020]">
                Why Convert PDF Pages into JPG Images?
              </h2>

              <div className="mt-4 space-y-3 text-sm leading-7 text-[#666666]">
                <p>
                  PDF files are useful for sharing complete documents,
                  but sometimes you may need a page in image format.
                  JPG images are widely supported across websites,
                  messaging platforms, presentations, and design tools.
                </p>

                <p>
                  Converting PDF pages to JPG can make it easier to
                  share individual pages, insert document previews
                  into other projects, or use page images in places
                  that accept common image formats.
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
                    question: "How can I convert PDF to JPG online?",
                    answer:
                      "Upload your PDF document to the MeetTools PDF to JPG converter, click the conversion button, and wait for processing to finish. You can then download the generated JPG images.",
                  },
                  {
                    question: "Is the PDF to JPG converter free?",
                    answer:
                      "Yes, you can use the MeetTools PDF to JPG converter online for free.",
                  },
                  {
                    question: "Does each PDF page become a separate JPG?",
                    answer:
                      "Yes. Each page of your uploaded PDF is converted into an individual JPG image.",
                  },
                  {
                    question: "What is the maximum PDF file size?",
                    answer:
                      "The uploader supports PDF files up to 100 MB.",
                  },
                  {
                    question: "Do I need to install any software?",
                    answer:
                      "No. You can use the PDF to JPG converter directly through your web browser.",
                  },
                  {
                    question: "Can I convert multiple PDF pages?",
                    answer:
                      "Yes. The converter processes the pages of your uploaded PDF document and generates separate JPG images for the pages.",
                  },
                  {
                    question: "Can I use the JPG images in presentations?",
                    answer:
                      "Yes. JPG images can be inserted into presentations, documents, websites, and other applications that support image files.",
                  },
                  {
                    question: "What happens if my conversion fails?",
                    answer:
                      "If a conversion fails, the tool displays an error message. You can start a new conversion and upload your PDF again.",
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
                Explore other online tools to convert and manage
                your documents and images.
              </p>

              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                {[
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
                    title: "Word to PDF",
                    description:
                      "Convert Word documents into PDF files.",
                    href: "/tools/word-pdf",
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
