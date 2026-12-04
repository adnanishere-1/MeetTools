
import fs from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

import puppeteer from "puppeteer";

import type { Page, Browser } from "puppeteer";

import type {
  HtmlPdfOptions,
} from "../../service/htmlPdf.service.js";

// =====================================
// Types
// =====================================

interface HtmlPdfProcessorInput {
  inputPath: string;
  outputDir: string;
  options?: HtmlPdfOptions;
}

interface HtmlPdfProcessorResult {
  outputFiles: string[];
}

// =====================================
// Constants
// =====================================

const MAX_HTML_FILE_SIZE = 10 * 1024 * 1024;

const PDF_CONVERSION_TIMEOUT_MS = Math.max(
  30_000,
  Number(process.env.PDF_CONVERSION_TIMEOUT_MS) ||
    10 * 60 * 1000
);

const PAGE_LOAD_TIMEOUT_MS = Math.min(
  PDF_CONVERSION_TIMEOUT_MS,
  60_000
);

// =====================================
// Margin Configuration
// =====================================

function getPdfMargins(
  margin: HtmlPdfOptions["margin"]
) {
  switch (margin) {
    case "none":
      return {
        top: "0mm",
        right: "0mm",
        bottom: "0mm",
        left: "0mm",
      };

    case "small":
      return {
        top: "5mm",
        right: "5mm",
        bottom: "5mm",
        left: "5mm",
      };

    case "large":
      return {
        top: "25mm",
        right: "25mm",
        bottom: "25mm",
        left: "25mm",
      };

    case "default":
    default:
      return {
        top: "10mm",
        right: "10mm",
        bottom: "10mm",
        left: "10mm",
      };
  }
}

// =====================================
// Page Size
// =====================================

function getPageSize(
  pageSize: HtmlPdfOptions["pageSize"]
): "A4" | "A3" | "A5" | "Letter" | "Legal" {
  switch (pageSize) {
    case "A3":
    case "A5":
    case "Letter":
    case "Legal":
      return pageSize;

    case "A4":
    default:
      return "A4";
  }
}

// =====================================
// Normalize Options
// =====================================

function normalizeOptions(
  options?: HtmlPdfOptions
) {
  return {
    pageSize: getPageSize(options?.pageSize),

    orientation:
      options?.orientation === "landscape"
        ? "landscape" as const
        : "portrait" as const,

    printBackground:
      options?.printBackground !== false,

    margin: getPdfMargins(options?.margin),
  };
}

// =====================================
// Wait For Fonts And Images
// =====================================

async function waitForPageAssets(
  page: Page
): Promise<void> {
  await page.evaluate(async () => {
    const browserDocument = (
      globalThis as unknown as {
        document: {
          fonts?: {
            ready: Promise<unknown>;
          };

          images: ArrayLike<{
            complete: boolean;
            decode?: () => Promise<void>;

            addEventListener: (
              event: string,
              callback: () => void,
              options?: { once?: boolean }
            ) => void;
          }>;
        };
      }
    ).document;

    // Wait for web fonts.

    if (browserDocument.fonts) {
      await browserDocument.fonts.ready;
    }

    // Wait for all images.

    const images = Array.from(
      browserDocument.images
    );

    await Promise.all(
      images.map(async (image) => {
        if (!image.complete) {
          await new Promise<void>((resolve) => {
            let settled = false;

            const finish = () => {
              if (settled) return;

              settled = true;
              resolve();
            };

            image.addEventListener(
              "load",
              finish,
              { once: true }
            );

            image.addEventListener(
              "error",
              finish,
              { once: true }
            );
          });
        }

        // Decode images when supported.

        if (
          typeof image.decode === "function"
        ) {
          try {
            await image.decode();
          } catch {
            // Continue if image decoding fails.
          }
        }
      })
    );
  });
}

// =====================================
// Validate Input
// =====================================

async function validateInputFile(
  inputPath: string
): Promise<string> {
  if (
    typeof inputPath !== "string" ||
    !inputPath.trim()
  ) {
    throw new Error(
      "HTML input path is required."
    );
  }

  const resolvedPath = path.resolve(
    inputPath
  );

  const stat = await fs.stat(
    resolvedPath
  );

  if (!stat.isFile()) {
    throw new Error(
      "HTML input path is not a file."
    );
  }

  if (stat.size === 0) {
    throw new Error(
      "Uploaded HTML file is empty."
    );
  }

  if (stat.size > MAX_HTML_FILE_SIZE) {
    throw new Error(
      "HTML file must not exceed 10 MB."
    );
  }

  const extension = path.extname(
    resolvedPath
  ).toLowerCase();

  if (
    extension !== ".html" &&
    extension !== ".htm"
  ) {
    throw new Error(
      "Only HTML and HTM files are supported."
    );
  }

  return resolvedPath;
}

// =====================================
// Launch Browser
// =====================================

async function launchBrowser(): Promise<Browser> {
  return puppeteer.launch({
    headless: true,

    args: [
      "--no-sandbox",
      "--disable-setuid-sandbox",
      "--disable-dev-shm-usage",
      "--disable-gpu",
      "--font-render-hinting=medium",
    ],

    timeout: 30_000,
  });
}

// =====================================
// Main HTML To PDF Processor
// =====================================

export const createHtmlPdfConversion = async ({
  inputPath,
  outputDir,
  options,
}: HtmlPdfProcessorInput): Promise<HtmlPdfProcessorResult> => {
  let browser: Browser | null = null;

  let outputPath: string | undefined;

  try {
    // ---------------------------------
    // Validate Required Arguments
    // ---------------------------------

    if (
      typeof outputDir !== "string" ||
      !outputDir.trim()
    ) {
      throw new Error(
        "Output directory is required."
      );
    }

    // ---------------------------------
    // Validate HTML Input
    // ---------------------------------

    const resolvedInputPath =
      await validateInputFile(inputPath);

    // ---------------------------------
    // Prepare Output Directory
    // ---------------------------------

    const resolvedOutputDir = path.resolve(
      outputDir
    );

    await fs.mkdir(
      resolvedOutputDir,
      { recursive: true }
    );

    outputPath = path.join(
      resolvedOutputDir,
      "converted.pdf"
    );

    // ---------------------------------
    // Normalize PDF Options
    // ---------------------------------

    const pdfOptions = normalizeOptions(
      options
    );

    // ---------------------------------
    // Launch Puppeteer
    // ---------------------------------

    browser = await launchBrowser();

    // ---------------------------------
    // Create Browser Page
    // ---------------------------------

    const page = await browser.newPage();

    page.setDefaultNavigationTimeout(
      PAGE_LOAD_TIMEOUT_MS
    );

    page.setDefaultTimeout(
      PAGE_LOAD_TIMEOUT_MS
    );

    await page.setViewport({
      width: 1440,
      height: 1000,
      deviceScaleFactor: 1,
    });

    // ---------------------------------
    // Load HTML
    // ---------------------------------

    const fileUrl = pathToFileURL(
      resolvedInputPath
    ).href;

    await page.goto(fileUrl, {
      waitUntil: "networkidle0",
      timeout: PAGE_LOAD_TIMEOUT_MS,
    });

    // ---------------------------------
    // Wait For Fonts And Images
    // ---------------------------------

    await waitForPageAssets(page);

    // ---------------------------------
    // Generate PDF
    // ---------------------------------

    const pdfBuffer = await page.pdf({
      path: outputPath,

      format: pdfOptions.pageSize,

      landscape:
        pdfOptions.orientation === "landscape",

      printBackground:
        pdfOptions.printBackground,

      preferCSSPageSize: false,

      displayHeaderFooter: false,

      margin: pdfOptions.margin,

      timeout: PDF_CONVERSION_TIMEOUT_MS,

      tagged: true,
    });

    // ---------------------------------
    // Validate Generated PDF
    // ---------------------------------

    const outputStat = await fs.stat(
      outputPath
    );

    if (
      !outputStat.isFile() ||
      outputStat.size === 0 ||
      pdfBuffer.length === 0
    ) {
      throw new Error(
        "HTML to PDF conversion produced an empty PDF."
      );
    }

    const pdfSignature = Buffer
      .from(pdfBuffer)
      .subarray(0, 5)
      .toString("ascii");

    if (pdfSignature !== "%PDF-") {
      throw new Error(
        "Generated output is not a valid PDF file."
      );
    }

    // ---------------------------------
    // Return Output
    // ---------------------------------

    return {
      outputFiles: [
        outputPath,
      ],
    };
  } catch (error) {
    // ---------------------------------
    // Remove Incomplete PDF
    // ---------------------------------

    if (outputPath) {
      try {
        await fs.rm(
          outputPath,
          { force: true }
        );
      } catch (cleanupError) {
        console.error(
          "[HtmlPdfProcessor] Output cleanup failed:",
          cleanupError
        );
      }
    }

    console.error(
      "[HtmlPdfProcessor] Conversion failed:",
      error
    );

    throw error;
  } finally {
    // ---------------------------------
    // Close Browser
    // ---------------------------------

    if (browser) {
      try {
        await browser.close();
      } catch (error) {
        console.error(
          "[HtmlPdfProcessor] Browser cleanup failed:",
          error
        );
      }
    }
  }
};
