"use client";

import { useState } from "react";
import ExcelJS from "exceljs";
import Link from "next/link";
import FileUploader from "@/components/document/FileUploader";
import ConversionResult from "@/components/document/ConversionResult";
import ConversionError from "@/components/document/ConversionError";
import useExcelPdf from "@/hooks/document/useExcelPdf";

type Orientation = "auto" | "portrait" | "landscape";
type FitMode = "normal" | "fit-width" | "fit-one-page";
type PageMode = "all" | "custom";

function DocumentIcon({ className = "h-6 w-6" }: { className?: string }) {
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
      <path d="M14 2v6h6M8 13h8M8 17h8M8 9h2" />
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

function PagePreview({ mode }: { mode: Orientation }) {
  return (
    <div className="flex h-12 items-center justify-center">
      <div
        className={`rounded-[3px] border-2 border-current bg-white/80 shadow-sm ${mode === "landscape"
            ? "h-7 w-11"
            : mode === "portrait"
              ? "h-11 w-7"
              : "h-9 w-8"
          }`}
      >
        <div className="space-y-1 p-1">
          <div className="h-0.5 rounded bg-current/40" />
          <div className="h-0.5 rounded bg-current/30" />
          <div className="h-0.5 w-2/3 rounded bg-current/30" />
        </div>
      </div>
    </div>
  );
}

export default function ExcelToPdf() {
  const [file, setFile] = useState<File | null>(null);
  const [orientation, setOrientation] = useState<Orientation>("auto");
  const [fitMode, setFitMode] = useState<FitMode>("normal");
  const [pageMode, setPageMode] = useState<PageMode>("all");
  const [pageSelection, setPageSelection] = useState("");
  const [sheetNames, setSheetNames] = useState<string[]>([]);
  const [selectedSheets, setSelectedSheets] = useState<string[]>([]);
  const [sheetLoading, setSheetLoading] = useState(false);
  const [sheetError, setSheetError] = useState("");

  const {
    convertExcelToPdf,
    checkStatus,
    reset,
    isLoading,
    isPolling,
    error,
    documentId,
    status,
    progress,
    outputFiles,
  } = useExcelPdf();

  const isBusy = isLoading || isPolling;
  const isCompleted = status === "completed";
  const isFailed = status === "failed";
  const isExpired = status === "expired";
  const isCsv = file?.name.toLowerCase().endsWith(".csv") ?? false;
  const isXlsx = file?.name.toLowerCase().endsWith(".xlsx") ?? false;

  const isProcessing =
    Boolean(documentId) &&
    !isCompleted &&
    !isFailed &&
    !isExpired;

  const progressValue =
    typeof progress === "number"
      ? Math.min(100, Math.max(0, progress))
      : 0;

  const isValidPageSelection = (value: string) => {
    if (!value.trim()) return false;

    return value.split(",").every((part) => {
      const item = part.trim();

      if (/^\d+$/.test(item)) {
        return Number(item) >= 1;
      }

      const match = item.match(/^(\d+)-(\d+)$/);

      if (!match) return false;

      return (
        Number(match[1]) >= 1 &&
        Number(match[2]) >= Number(match[1])
      );
    });
  };

  const handleFileSelect = async (selectedFile: File) => {
    reset();
    setFile(selectedFile);
    setOrientation("auto");
    setFitMode("normal");
    setPageMode("all");
    setPageSelection("");
    setSheetNames([]);
    setSelectedSheets([]);
    setSheetError("");

    if (!selectedFile.name.toLowerCase().endsWith(".xlsx")) return;

    setSheetLoading(true);

    try {
      const workbook = new ExcelJS.Workbook();

      await workbook.xlsx.load(await selectedFile.arrayBuffer());

      const names = workbook.worksheets.map(
        (worksheet) => worksheet.name
      );

      setSheetNames(names);
      setSelectedSheets(names);

      if (!names.length) {
        setSheetError("No worksheets found in this workbook.");
      }
    } catch {
      setSheetError(
        "Could not read worksheet names. Please check that this is a valid XLSX file."
      );
    } finally {
      setSheetLoading(false);
    }
  };

  const clearFile = () => {
    reset();
    setFile(null);
    setSheetNames([]);
    setSelectedSheets([]);
    setSheetError("");
    setOrientation("auto");
    setFitMode("normal");
    setPageMode("all");
    setPageSelection("");
  };

  const toggleSheet = (name: string) => {
    setSelectedSheets((current) =>
      current.includes(name)
        ? current.filter((item) => item !== name)
        : [...current, name]
    );
  };

  const handleConvert = async () => {
    if (!file || isBusy || sheetLoading) return;

    if (isXlsx && selectedSheets.length === 0) {
      setSheetError("Select at least one worksheet to continue.");
      return;
    }

    if (
      pageMode === "custom" &&
      !isValidPageSelection(pageSelection)
    ) {
      setSheetError(
        "Enter pages like 1,3,5 or a range like 2-5 or 1,3-5,8."
      );
      return;
    }

    setSheetError("");

    try {
      await convertExcelToPdf(file, {
        preserveFormatting: true,
        ocrEnabled: false,
        orientation,
        fitMode,
        pageSelection:
          pageMode === "all" ? "all" : pageSelection.trim(),
        ...(isXlsx ? { selectedSheets } : {}),
      });
    } catch {
      // The hook displays conversion errors.
    }
  };

  const handleNewConversion = () => {
    clearFile();
  };

  const handleCheckStatus = async () => {
    if (documentId && !isBusy) {
      await checkStatus();
    }
  };

  const choiceBase =
    "group flex w-full flex-col items-center justify-center rounded-xl border p-3 text-center transition";

  const activeChoice =
    "border-[#fb8500] bg-[#fff3e8] text-[#e87500] ring-2 ring-[#fb8500]/10";

  const inactiveChoice =
    "border-[#eee5df] bg-white text-[#555] hover:border-[#fb8500]/50 hover:bg-[#fffaf6]";

  const sectionTitle = "text-sm font-extrabold text-[#242424]";
  const sectionHint = "mt-1 text-xs leading-relaxed text-[#888]";

  const faqs = [
    {
      question: "How can I convert Excel to PDF online?",
      answer:
        "Upload your XLS or XLSX spreadsheet, select your preferred page orientation and fitting options, then click Convert to PDF. Once processing is complete, download your PDF file.",
    },
    {
      question: "Can I convert an Excel spreadsheet to PDF for free?",
      answer:
        "MeetTools provides an online Excel to PDF conversion tool. Upload a supported spreadsheet, choose your settings and generate a PDF document.",
    },
    {
      question: "Can I select specific worksheets for conversion?",
      answer:
        "Yes. For XLSX files, you can select individual worksheets or include all worksheets. All worksheets are selected automatically when you upload a workbook.",
    },
    {
      question: "Can I choose which pages to convert?",
      answer:
        "Yes. You can convert all pages or enter specific page numbers and ranges, such as 1,3,5 or 2-5.",
    },
    {
      question: "What spreadsheet formats are supported?",
      answer:
        "The tool accepts XLS, XLSX and CSV spreadsheet files. Worksheet selection is available for XLSX files, while CSV files contain a single table.",
    },
  ];

  return (
    <main className="min-h-screen bg-[#fff7f2] px-4 py-8 text-[#171717] sm:py-12">
      <div className="mx-auto max-w-6xl">
        <header className="mb-8 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#fb8500]/10 text-[#fb8500]">
            <DocumentIcon className="h-7 w-7" />
          </div>

          <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-[#fb8500]/20 bg-[#fb8500]/10 px-4 py-2 text-[10px] font-extrabold tracking-wider text-[#e87500]">
            <span className="h-2 w-2 rounded-full bg-[#fb8500]" />
            MEETTOOLS DOCUMENT CONVERTER
          </div>

          <h1 className="text-3xl font-black tracking-tight sm:text-4xl">
            Excel / CSV to{" "}
            <span className="text-[#fb8500]">PDF</span> Converter
          </h1>

          <p className="mx-auto mt-3 max-w-2xl text-sm leading-relaxed text-[#777] sm:text-base">
            Convert Excel and CSV files to PDF online. Upload your
            spreadsheet, choose the page layout and download your
            converted PDF document.
          </p>
        </header>

        {!documentId && (
          <div className="grid items-start gap-6 lg:grid-cols-[330px_minmax(0,1fr)]">
            {/* LEFT: VISUAL SETTINGS PANEL */}
            <aside className="order-2 rounded-3xl border border-[#e9e3df] bg-white p-5 shadow-lg shadow-[#fb8500]/5 lg:order-1 lg:sticky lg:top-6">
              <div className="mb-5 flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#fb8500]/10 text-[#fb8500]">
                  <svg
                    viewBox="0 0 24 24"
                    className="h-5 w-5"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.8"
                  >
                    <path d="M4 21v-7m0-4V3m8 18v-9m0-4V3m8 18v-5m0-4V3M2 14h4m4-6h4m4 8h4" />
                  </svg>
                </div>

                <div>
                  <h2 className="text-base font-black">PDF Settings</h2>
                  <p className="text-xs text-[#888]">
                    Choose your page layout
                  </p>
                </div>
              </div>

              <div className="border-t border-[#f0ebe7] pt-5">
                <h3 className={sectionTitle}>Page orientation</h3>
                <p className={sectionHint}>
                  Auto is selected by default.
                </p>

                <div className="mt-3 grid grid-cols-3 gap-2">
                  {(
                    [
                      ["auto", "Auto"],
                      ["portrait", "Portrait"],
                      ["landscape", "Landscape"],
                    ] as [Orientation, string][]
                  ).map(([value, label]) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setOrientation(value)}
                      aria-pressed={orientation === value}
                      className={`${choiceBase} ${orientation === value
                          ? activeChoice
                          : inactiveChoice
                        }`}
                    >
                      <PagePreview mode={value} />
                      <span className="mt-1 text-xs font-bold">
                        {label}
                      </span>
                      {orientation === value && (
                        <CheckIcon className="mt-1 h-4 w-4" />
                      )}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-5 border-t border-[#f0ebe7] pt-5">
                <h3 className={sectionTitle}>Page fitting</h3>
                <p className={sectionHint}>
                  How spreadsheet content fits on PDF pages.
                </p>

                <div className="mt-3 space-y-2">
                  {(
                    [
                      [
                        "normal",
                        "Normal",
                        "Keep the original page layout",
                      ],
                      [
                        "fit-width",
                        "Fit to page width",
                        "Fit all columns to the page width",
                      ],
                      [
                        "fit-one-page",
                        "Fit entire content",
                        "Scale the sheet onto one page",
                      ],
                    ] as [FitMode, string, string][]
                  ).map(([value, label, description]) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setFitMode(value)}
                      aria-pressed={fitMode === value}
                      className={`flex w-full items-center gap-3 rounded-xl border p-3 text-left transition ${fitMode === value
                          ? activeChoice
                          : inactiveChoice
                        }`}
                    >
                      <span
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${fitMode === value
                            ? "border-[#fb8500] bg-[#fb8500] text-white"
                            : "border-[#cfc7c1]"
                          }`}
                      >
                        {fitMode === value && (
                          <CheckIcon className="h-3 w-3" />
                        )}
                      </span>

                      <span>
                        <span className="block text-xs font-extrabold">
                          {label}
                        </span>
                        <span className="mt-0.5 block text-[10px] leading-relaxed opacity-70">
                          {description}
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-5 border-t border-[#f0ebe7] pt-5">
                <h3 className={sectionTitle}>PDF pages</h3>
                <p className={sectionHint}>
                  Convert every page or choose specific pages.
                </p>

                <div className="mt-3 grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setPageMode("all");
                      setSheetError("");
                    }}
                    className={`rounded-xl border p-3 text-xs font-extrabold transition ${pageMode === "all"
                        ? activeChoice
                        : inactiveChoice
                      }`}
                  >
                    <span className="mb-1 block text-lg">▤</span>
                    All pages
                  </button>

                  <button
                    type="button"
                    onClick={() => setPageMode("custom")}
                    className={`rounded-xl border p-3 text-xs font-extrabold transition ${pageMode === "custom"
                        ? activeChoice
                        : inactiveChoice
                      }`}
                  >
                    <span className="mb-1 block text-lg">☷</span>
                    Custom pages
                  </button>
                </div>

                {pageMode === "custom" && (
                  <div className="mt-3">
                    <label
                      htmlFor="pageSelection"
                      className="text-xs font-bold text-[#444]"
                    >
                      Enter page numbers
                    </label>

                    <input
                      id="pageSelection"
                      type="text"
                      value={pageSelection}
                      onChange={(event) =>
                        setPageSelection(event.target.value)
                      }
                      placeholder="e.g. 1,3-5,8"
                      className="mt-2 w-full rounded-xl border border-[#e9e3df] bg-white px-3 py-3 text-sm outline-none focus:border-[#fb8500] focus:ring-2 focus:ring-[#fb8500]/10"
                    />

                    <p className="mt-2 text-[10px] leading-relaxed text-[#888]">
                      Use commas and ranges, for example 1,3,5 or
                      2-5 or 1,3-5,8.
                    </p>

                    {pageSelection &&
                      !isValidPageSelection(pageSelection) && (
                        <p className="mt-2 text-[11px] font-semibold text-red-600">
                          Please enter a valid page selection.
                        </p>
                      )}
                  </div>
                )}
              </div>

              {isXlsx && (
                <div className="mt-5 border-t border-[#f0ebe7] pt-5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className={sectionTitle}>Worksheets</h3>

                    {sheetNames.length > 0 && (
                      <span className="rounded-full bg-[#fb8500]/10 px-2.5 py-1 text-[10px] font-bold text-[#e87500]">
                        {selectedSheets.length}/{sheetNames.length}
                      </span>
                    )}
                  </div>

                  <p className={sectionHint}>
                    All sheets are selected automatically.
                  </p>

                  {sheetLoading ? (
                    <p className="mt-3 text-xs text-[#888]">
                      Reading worksheets...
                    </p>
                  ) : sheetNames.length > 0 ? (
                    <>
                      <div className="mt-3 flex gap-3 text-[11px] font-bold">
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedSheets([...sheetNames])
                          }
                          className="text-[#e87500] hover:underline"
                        >
                          Select all
                        </button>

                        <button
                          type="button"
                          onClick={() => setSelectedSheets([])}
                          className="text-[#777] hover:underline"
                        >
                          Clear
                        </button>
                      </div>

                      <div className="mt-3 max-h-56 space-y-2 overflow-y-auto pr-1">
                        {sheetNames.map((name) => (
                          <label
                            key={name}
                            className="flex cursor-pointer items-center gap-2.5 rounded-lg border border-[#eee8e3] px-3 py-2.5 hover:border-[#fb8500]/50"
                          >
                            <input
                              type="checkbox"
                              checked={selectedSheets.includes(name)}
                              onChange={() => toggleSheet(name)}
                              className="h-4 w-4 accent-[#fb8500]"
                            />
                            <span className="min-w-0 break-all text-xs font-semibold text-[#555]">
                              {name}
                            </span>
                          </label>
                        ))}
                      </div>
                    </>
                  ) : (
                    <p className="mt-3 text-xs text-[#999]">
                      No worksheets found.
                    </p>
                  )}
                </div>
              )}

              {file?.name.toLowerCase().endsWith(".xls") && (
                <div className="mt-5 rounded-xl border border-amber-100 bg-amber-50 p-3 text-[11px] leading-relaxed text-amber-800">
                  Worksheet selection is not available for legacy XLS
                  files. All worksheets will be included.
                </div>
              )}

              {isCsv && (
                <div className="mt-5 rounded-xl border border-blue-100 bg-blue-50 p-3 text-[11px] leading-relaxed text-blue-800">
                  CSV contains one table, so worksheet selection is
                  not required.
                </div>
              )}

              <div className="mt-5 flex items-start gap-3 rounded-xl border border-[#fb8500]/20 bg-[#fff7f2] p-3">
                <span className="mt-0.5 text-[#fb8500]">
                  <CheckIcon />
                </span>

                <div>
                  <p className="text-xs font-extrabold text-[#333]">
                    Preserve formatting
                  </p>
                  <p className="mt-1 text-[10px] leading-relaxed text-[#888]">
                    Enabled automatically to retain tables and
                    layout as closely as possible.
                  </p>
                </div>
              </div>

              {sheetError && (
                <p className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-xs font-semibold text-red-700">
                  {sheetError}
                </p>
              )}
            </aside>

            {/* RIGHT: ORIGINAL UPLOAD AND CONVERSION AREA */}
            <section className="order-1 rounded-3xl border border-[#e9e3df] bg-white p-5 shadow-xl shadow-[#fb8500]/5 sm:p-7 lg:order-2">
              <div className="mb-6 flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#fb8500]/10 text-[#fb8500]">
                  <DocumentIcon className="h-5 w-5" />
                </div>

                <div>
                  <h2 className="text-lg font-extrabold text-[#202020]">
                    Upload Spreadsheet
                  </h2>
                  <p className="mt-0.5 text-xs text-[#888]">
                    Select or drag and drop your XLS, XLSX, or CSV
                    file.
                  </p>
                </div>
              </div>

              <div className="rounded-2xl border border-[#fb8500]/15 bg-[#fffaf6] p-2 sm:p-4">
                <FileUploader
                  accept={[".xls", ".xlsx", ".csv"]}
                  maxSizeMB={25}
                  selectedFile={file}
                  onFileSelect={handleFileSelect}
                  onRemove={clearFile}
                  disabled={isBusy}
                />
              </div>

              {file && (
                <div className="mt-5 rounded-2xl border border-[#eee5df] bg-[#fffdfb] p-4">
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#fb8500]/10 text-[#fb8500]">
                      <DocumentIcon />
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-extrabold text-[#333]">
                        {file.name}
                      </p>
                      <p className="mt-1 text-xs text-[#888]">
                        {(file.size / (1024 * 1024)).toFixed(2)} MB ·{" "}
                        {isCsv
                          ? "CSV spreadsheet"
                          : "Excel spreadsheet"}
                      </p>
                    </div>

                    <span className="rounded-full bg-green-50 px-2.5 py-1 text-[10px] font-bold text-green-700">
                      Ready
                    </span>
                  </div>
                </div>
              )}

              <div className="mt-7 rounded-2xl border border-[#fb8500]/15 bg-[#fffaf6] p-4 sm:p-5">
                <h3 className="text-sm font-extrabold text-[#333]">
                  Your conversion summary
                </h3>

                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <div className="rounded-xl bg-white p-3">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-[#999]">
                      Orientation
                    </p>
                    <p className="mt-1 text-sm font-extrabold capitalize text-[#444]">
                      {orientation}
                    </p>
                  </div>

                  <div className="rounded-xl bg-white p-3">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-[#999]">
                      Page fitting
                    </p>
                    <p className="mt-1 text-sm font-extrabold text-[#444]">
                      {fitMode === "normal"
                        ? "Normal"
                        : fitMode === "fit-width"
                          ? "Fit to page width"
                          : "Fit entire content"}
                    </p>
                  </div>

                  <div className="rounded-xl bg-white p-3">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-[#999]">
                      PDF pages
                    </p>
                    <p className="mt-1 text-sm font-extrabold text-[#444]">
                      {pageMode === "all"
                        ? "All pages"
                        : `Custom: ${pageSelection || "Not entered"}`}
                    </p>
                  </div>

                  <div className="rounded-xl bg-white p-3">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-[#999]">
                      Worksheets
                    </p>
                    <p className="mt-1 text-sm font-extrabold text-[#444]">
                      {isXlsx
                        ? `${selectedSheets.length} selected`
                        : isCsv
                          ? "Single CSV table"
                          : file
                            ? "All sheets"
                            : "Auto"}
                    </p>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={handleConvert}
                disabled={
                  !file ||
                  isBusy ||
                  sheetLoading ||
                  (isXlsx && selectedSheets.length === 0) ||
                  (pageMode === "custom" &&
                    !isValidPageSelection(pageSelection))
                }
                className="mt-7 flex w-full items-center justify-center gap-2 rounded-2xl bg-[#fb8500] px-5 py-4 font-extrabold text-white shadow-lg shadow-[#fb8500]/20 transition hover:-translate-y-0.5 hover:bg-[#e87500] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:translate-y-0"
              >
                {isLoading ? (
                  <>
                    <span className="h-5 w-5 animate-spin rounded-full border-2 border-white border-t-transparent" />
                    Uploading Document...
                  </>
                ) : (
                  <>
                    <DocumentIcon className="h-5 w-5" />
                    Convert to PDF
                  </>
                )}
              </button>

              <div className="mt-4 flex items-center justify-center gap-2 text-center text-xs text-[#888]">
                <CheckIcon className="h-4 w-4 text-[#fb8500]" />
                Secure server-side conversion
              </div>
            </section>
          </div>
        )}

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
                Converting Your Spreadsheet
              </h2>

              <p className="mt-2 max-w-md text-sm leading-relaxed text-[#777]">
                Your PDF is being generated. Please wait while
                conversion completes.
              </p>
            </div>

            <div className="mt-8">
              <div className="mb-3 flex items-center justify-between text-xs">
                <span className="font-semibold text-[#555]">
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
              {["Upload", "Convert", "Download"].map(
                (step, index) => (
                  <div
                    key={step}
                    className="rounded-2xl border border-[#fb8500]/10 bg-[#fffaf6] p-3"
                  >
                    <span className="mx-auto flex h-9 w-9 items-center justify-center rounded-full bg-[#fb8500]/10 text-xs font-black text-[#e87500]">
                      0{index + 1}
                    </span>
                    <p className="mt-2 text-[11px] font-bold text-[#666]">
                      {step}
                    </p>
                  </div>
                )
              )}
            </div>

            <p className="mt-6 text-center text-xs text-[#999]">
              Please keep this page open while your document is
              processing.
            </p>
          </section>
        )}

        {documentId &&
          (status === "pending" || status === "processing") && (
            <div className="mt-4 text-center">
              <button
                type="button"
                onClick={handleCheckStatus}
                disabled={isBusy}
                className="text-sm font-bold text-[#e87500] hover:text-[#fb8500] disabled:opacity-50"
              >
                {isBusy
                  ? "Checking..."
                  : "Refresh conversion status"}
              </button>
            </div>
          )}

        {/* SUCCESS */}
        {isCompleted && outputFiles.length > 0 && (
          <div className="mt-6">
            <ConversionResult
              outputFiles={outputFiles}
              status="completed"
              title="Conversion Completed!"
              description="Your spreadsheet has been successfully converted into PDF and is ready to download."
              onConvertAnother={handleNewConversion}
            />
          </div>
        )}

        {/* COMPLETED BUT OUTPUT NOT AVAILABLE */}
        {isCompleted && outputFiles.length === 0 && (
          <div className="mt-6">
            <ConversionResult
              outputFiles={[]}
              status="completed"
              title="Conversion Completed"
              description="The conversion has completed, but the output file is not available yet. You can check the status again or return to the tool."
              onConvertAnother={handleNewConversion}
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
              error={
                error || "Spreadsheet to PDF conversion failed."
              }
              type="conversion"
              onRetry={handleNewConversion}
            />

            <p className="text-center text-xs text-[#888]">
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
              onConvertAnother={handleNewConversion}
            />
          </div>
        )}

        {!documentId && (
          <>
            {/* HOW TO USE */}
            <section className="mt-8 rounded-3xl border border-[#e9e3df] bg-white p-6 shadow-sm sm:p-7">
              <h2 className="text-lg font-black text-[#202020]">
                How to Convert Excel / CSV to PDF
              </h2>

              <div className="mt-5 space-y-4">
                {[
                  "Select or drag and drop an XLS, XLSX, or CSV spreadsheet.",
                  "Choose orientation, page fitting, and all pages or custom pages from the left settings panel.",
                  "For XLSX files, choose which worksheets to include. All worksheets are selected automatically.",
                  "Click Convert to PDF and download your generated document.",
                ].map((step, index) => (
                  <div key={step} className="flex items-start gap-3">
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#fb8500]/10 text-xs font-black text-[#e87500]">
                      {index + 1}
                    </span>

                    <p className="pt-1 text-sm leading-relaxed text-[#666]">
                      {step}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            {/* SEO INTRODUCTION */}
            <section className="mt-6 rounded-3xl border border-[#e9e3df] bg-white p-6 shadow-sm sm:p-7">
              <h2 className="text-lg font-black text-[#202020]">
                Convert Excel to PDF Online
              </h2>

              <div className="mt-4 space-y-3 text-sm leading-7 text-[#666]">
                <p>
                  Use MeetTools to convert Excel and CSV spreadsheets
                  into PDF documents online. A PDF is useful when you
                  want to share spreadsheet information in a consistent
                  document format that is easy to view and distribute.
                </p>

                <p>
                  Upload an XLS, XLSX, or CSV file and choose how your
                  spreadsheet should appear in the generated PDF.
                  Select portrait or landscape orientation, adjust page
                  fitting, and decide whether to convert all pages or
                  only selected pages.
                </p>

                <p>
                  When working with XLSX workbooks, you can select the
                  worksheets you want to include. This gives you more
                  control over which spreadsheet content is converted
                  into your PDF document.
                </p>
              </div>
            </section>

            {/* USEFUL CONTENT */}
            <section className="mt-6 rounded-3xl border border-[#e9e3df] bg-white p-6 shadow-sm sm:p-7">
              <h2 className="text-lg font-black text-[#202020]">
                Excel to PDF Conversion Options
              </h2>

              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <div className="rounded-2xl border border-[#eee5df] bg-[#fffaf6] p-4">
                  <h3 className="font-extrabold text-[#333]">
                    Page Orientation
                  </h3>
                  <p className="mt-2 text-sm leading-6 text-[#777]">
                    Choose automatic, portrait, or landscape
                    orientation to suit your spreadsheet layout.
                  </p>
                </div>

                <div className="rounded-2xl border border-[#eee5df] bg-[#fffaf6] p-4">
                  <h3 className="font-extrabold text-[#333]">
                    Page Fitting
                  </h3>
                  <p className="mt-2 text-sm leading-6 text-[#777]">
                    Keep the normal layout, fit spreadsheet columns
                    to the page width, or fit the entire content onto
                    one page.
                  </p>
                </div>

                <div className="rounded-2xl border border-[#eee5df] bg-[#fffaf6] p-4">
                  <h3 className="font-extrabold text-[#333]">
                    Worksheet Selection
                  </h3>
                  <p className="mt-2 text-sm leading-6 text-[#777]">
                    Select individual worksheets or include all
                    available worksheets from an XLSX workbook.
                  </p>
                </div>

                <div className="rounded-2xl border border-[#eee5df] bg-[#fffaf6] p-4">
                  <h3 className="font-extrabold text-[#333]">
                    Custom Page Selection
                  </h3>
                  <p className="mt-2 text-sm leading-6 text-[#777]">
                    Convert every page or specify individual pages
                    and page ranges for your PDF output.
                  </p>
                </div>
              </div>
            </section>

            {/* FAQs */}
            <section className="mt-6 rounded-3xl border border-[#e9e3df] bg-white p-6 shadow-sm sm:p-7">
              <h2 className="text-lg font-black text-[#202020]">
                Frequently Asked Questions
              </h2>

              <div className="mt-5 space-y-3">
                {faqs.map((faq) => (
                  <details
                    key={faq.question}
                    className="group rounded-xl border border-[#eee5df] bg-[#fffaf6] p-4"
                  >
                    <summary className="cursor-pointer list-none pr-6 font-bold text-[#333] marker:hidden">
                      <span className="flex items-center justify-between gap-3">
                        {faq.question}
                        <span className="shrink-0 text-lg text-[#fb8500] transition-transform group-open:rotate-45">
                          +
                        </span>
                      </span>
                    </summary>

                    <p className="mt-3 text-sm leading-7 text-[#666]">
                      {faq.answer}
                    </p>
                  </details>
                ))}
              </div>
            </section>

            {/* INTERNAL LINKS */}
            <section className="mt-6 rounded-3xl border border-[#e9e3df] bg-white p-6 shadow-sm sm:p-7">
              <h2 className="text-lg font-black text-[#202020]">
                Explore Related Tools
              </h2>

              <p className="mt-3 text-sm leading-7 text-[#666]">
                Explore other MeetTools utilities for working with
                documents and images.
              </p>

              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                <a
                  href="/tools/pdf-excel"
                  className="rounded-xl border border-[#eee5df] bg-[#fffaf6] p-4 transition hover:border-[#fb8500]/50 hover:bg-[#fff3e8]"
                >
                  <span className="font-extrabold text-[#333]">
                    PDF to Excel
                  </span>
                  <span className="mt-1 block text-sm text-[#777]">
                    Convert PDF documents into Excel spreadsheets.
                  </span>
                </a>

                <a
                  href="/tools/pdf-word"
                  className="rounded-xl border border-[#eee5df] bg-[#fffaf6] p-4 transition hover:border-[#fb8500]/50 hover:bg-[#fff3e8]"
                >
                  <span className="font-extrabold text-[#333]">
                    PDF to Word
                  </span>
                  <span className="mt-1 block text-sm text-[#777]">
                    Convert PDF documents into editable Word files.
                  </span>
                </a>

                <a
                  href="/tools/word-pdf"
                  className="rounded-xl border border-[#eee5df] bg-[#fffaf6] p-4 transition hover:border-[#fb8500]/50 hover:bg-[#fff3e8]"
                >
                  <span className="font-extrabold text-[#333]">
                    Word to PDF
                  </span>
                  <span className="mt-1 block text-sm text-[#777]">
                    Convert Word documents into PDF files.
                  </span>
                </a>

                <Link
                  href="/tools/resize"
                  className="rounded-xl border border-[#eee5df] bg-[#fffaf6] p-4 transition hover:border-[#fb8500]/50 hover:bg-[#fff3e8]"
                >
                  <span className="font-extrabold text-[#333]">
                    Image Resizer
                  </span>
                  <span className="mt-1 block text-sm text-[#777]">
                    Resize images online with MeetTools.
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