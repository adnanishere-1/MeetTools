import { randomUUID } from "node:crypto";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import {
  access,
  mkdir,
  mkdtemp,
  readFile,
  rm,
  writeFile,
} from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

import {
  DocumentModel,
  PDF_TO_WORD_MODES,
  type PdfToWordMode,
} from "../models/Document.model.js";

import { uploadToImageKit } from "../config/imagekit.js";

import { convertPdfToWordBlocks } from "../converters/pdfToWord.converter.js";
import { buildDocxFromBlocks } from "../converters/docxBuilder.js";
import { downloadFileToBuffer } from "../utils/downloadFile.js";

import {
  getConversionCache,
  setConversionCache,
  type ConversionCacheInput,
} from "./conversionCache.service.js";

// ============================================================
// CONSTANTS
// ============================================================

const CONVERSION_TIMEOUT_MS =
  Number(process.env.PDF_CONVERSION_TIMEOUT_MS) ||
  10 * 60 * 1000;

const DOCUMENT_TTL_MS = 24 * 60 * 60 * 1000;

const execFileAsync = promisify(execFile);

// ============================================================
// LIBREOFFICE PERFORMANCE
// ============================================================

const LIBREOFFICE_PROFILE_DIR = path.join(
  os.tmpdir(),
  `meettools-lo-profile-${process.pid}`
);

let libreOfficeExecutablePromise: Promise<string> | null = null;

let wordToPdfQueue: Promise<void> = Promise.resolve();

function runWordToPdfExclusive<T>(
  task: () => Promise<T>
): Promise<T> {
  const currentTask = wordToPdfQueue.then(task, task);

  wordToPdfQueue = currentTask.then(
    () => undefined,
    () => undefined
  );

  return currentTask;
}

// ============================================================
// TYPES
// ============================================================

interface Owner {
  userId?: string;
  guestId?: string;
}

interface InputFile {
  url?: string;
  fileName?: string;
  fileSize?: number;
  mimeType?: string;
  format?: string;
  fileId?: string;
  storageProvider?: "local" | "imagekit";
  storageKey?: string;
  [key: string]: unknown;
}

interface ConversionOptions {
  preserveFormatting?: boolean;
  pdfToWordMode?: PdfToWordMode;
}

interface SubmitConversionParams {
  owner: Owner;
  conversionType: string;
  inputFile: InputFile;
  inputBuffer?: Buffer;
  options?: ConversionOptions;
}

interface UploadedFile {
  fileId: string;
  filePath: string;
  url: string;
}

interface ConversionResult {
  documentId: string;
  status: string;
  statusUrl: string;
  cached: boolean;
  pdfToWordMode?: PdfToWordMode;
  downloadUrl?: string | null;
}

// ============================================================
// OWNER HELPERS
// ============================================================

function getOwnerQuery(owner: Owner) {
  if (owner?.userId) {
    return { userId: owner.userId };
  }

  if (owner?.guestId) {
    return { guestId: owner.guestId };
  }

  throw new Error(
    "Authentication or valid guest identity is required."
  );
}

function getOwnerId(owner: Owner): string {
  if (owner.userId) {
    return `user:${owner.userId}`;
  }

  if (owner.guestId) {
    return `guest:${owner.guestId}`;
  }

  throw new Error(
    "Authentication or valid guest identity is required."
  );
}

// ============================================================
// TIMEOUT
// ============================================================

function withTimeout<T>(
  promise: Promise<T>,
  ms: number,
  message: string
): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;

  const timeoutPromise = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      reject(new Error(message));
    }, ms);
  });

  return Promise.race([
    promise,
    timeoutPromise,
  ]).finally(() => {
    clearTimeout(timer);
  });
}

// ============================================================
// PDF TO WORD MODE
// ============================================================

function normalizePdfToWordMode(
  mode?: string
): PdfToWordMode {
  const normalizedMode = mode ?? "editable";

  if (
    !PDF_TO_WORD_MODES.includes(
      normalizedMode as PdfToWordMode
    )
  ) {
    throw new Error(
      "Invalid PDF-to-Word mode. Supported modes are visual and editable."
    );
  }

  return normalizedMode as PdfToWordMode;
}

function getInputExtension(inputFile: InputFile): string {
  return path.extname(inputFile.fileName ?? "").toLowerCase();
}

// ============================================================
// LIBREOFFICE EXECUTABLE
// ============================================================

async function getLibreOfficeExecutable(): Promise<string> {
  if (!libreOfficeExecutablePromise) {
    libreOfficeExecutablePromise = (async () => {
      const configuredPath =
        process.env.LIBREOFFICE_PATH?.trim();

      if (configuredPath) {
        return configuredPath;
      }

      if (process.platform === "win32") {
        const windowsPaths = [
          "C:\\Program Files\\LibreOffice\\program\\soffice.exe",
          "C:\\Program Files (x86)\\LibreOffice\\program\\soffice.exe",
        ];

        for (const executable of windowsPaths) {
          try {
            await access(executable);
            return executable;
          } catch {
            // Try next path.
          }
        }

        return "soffice.exe";
      }

      return "soffice";
    })();
  }

  try {
    return await libreOfficeExecutablePromise;
  } catch (error) {
    libreOfficeExecutablePromise = null;
    throw error;
  }
}

// ============================================================
// WORD → PDF USING LIBREOFFICE
// ============================================================

async function convertWordToPdf(
  inputBuffer: Buffer,
  inputExtension: string
): Promise<Buffer> {
  return runWordToPdfExclusive(async () => {
    const totalStart = performance.now();

    if (!inputBuffer || inputBuffer.length === 0) {
      throw new Error("Word input file is empty.");
    }

    const extension =
      inputExtension === ".doc" ? ".doc" : ".docx";

    const tempDirectory = await mkdtemp(
      path.join(os.tmpdir(), "meettools-word-pdf-")
    );

    try {
      const fileId = randomUUID();

      const inputFileName = `input-${fileId}${extension}`;
      const outputFileName = `input-${fileId}.pdf`;

      const inputPath = path.join(
        tempDirectory,
        inputFileName
      );

      const outputPath = path.join(
        tempDirectory,
        outputFileName
      );

      await mkdir(LIBREOFFICE_PROFILE_DIR, {
        recursive: true,
      });

      const writeStart = performance.now();

      await writeFile(inputPath, inputBuffer);

      const writeTime =
        performance.now() - writeStart;

      const executable =
        await getLibreOfficeExecutable();

      const args = [
        "--headless",
        "--nologo",
        "--nodefault",
        "--nolockcheck",
        "--norestore",
        "--nofirststartwizard",
        `-env:UserInstallation=${pathToFileURL(
          LIBREOFFICE_PROFILE_DIR
        ).href}`,
        "--convert-to",
        "pdf:writer_pdf_Export",
        "--outdir",
        tempDirectory,
        inputPath,
      ];

      const libreOfficeStart = performance.now();

      try {
        await execFileAsync(executable, args, {
          timeout: CONVERSION_TIMEOUT_MS,
          maxBuffer: 10 * 1024 * 1024,
          windowsHide: true,
        });
      } catch (error: unknown) {
        const conversionError =
          error instanceof Error
            ? error
            : new Error("LibreOffice execution failed.");

        const details = error as {
          stderr?: string;
          code?: string | number;
        };

        if (
          details.code === "ENOENT" ||
          (conversionError as NodeJS.ErrnoException).code ===
            "ENOENT"
        ) {
          throw new Error(
            "LibreOffice was not found. Set LIBREOFFICE_PATH to the full path of soffice."
          );
        }

        if (
          details.code === "ETIMEDOUT" ||
          (conversionError as NodeJS.ErrnoException).code ===
            "ETIMEDOUT"
        ) {
          throw new Error(
            "Word to PDF conversion timed out."
          );
        }

        throw new Error(
          `LibreOffice conversion failed: ${
            details.stderr?.trim() ||
            conversionError.message
          }`
        );
      }

      const libreOfficeTime =
        performance.now() - libreOfficeStart;

      const readStart = performance.now();

      let outputBuffer: Buffer;

      try {
        outputBuffer = await readFile(outputPath);
      } catch {
        throw new Error(
          "LibreOffice did not generate the expected PDF file."
        );
      }

      const readTime =
        performance.now() - readStart;

      if (
        outputBuffer.length === 0 ||
        outputBuffer.subarray(0, 5).toString("ascii") !==
          "%PDF-"
      ) {
        throw new Error(
          "LibreOffice generated an invalid PDF file."
        );
      }

      const totalTime =
        performance.now() - totalStart;

      console.log(
        `[performance]: Word → PDF ${JSON.stringify({
          inputSizeMB: Number(
            (inputBuffer.length / 1024 / 1024).toFixed(2)
          ),
          outputSizeMB: Number(
            (outputBuffer.length / 1024 / 1024).toFixed(2)
          ),
          inputWriteMs: Math.round(writeTime),
          libreOfficeMs: Math.round(libreOfficeTime),
          outputReadMs: Math.round(readTime),
          totalMs: Math.round(totalTime),
        })}`
      );

      return outputBuffer;
    } finally {
      await rm(tempDirectory, {
        recursive: true,
        force: true,
      }).catch((error: unknown) => {
        console.warn(
          "[warn]: Could not clean temporary conversion files:",
          error
        );
      });
    }
  });
}

// ============================================================
// PREPARE DOCUMENT INPUT METADATA
// ============================================================

function prepareDocumentInputFile(
  inputFile: InputFile,
  conversionType: string
) {
  // PDF → Word already has an ImageKit source file.
  if (inputFile.url) {
    return inputFile;
  }

  // Word → PDF uses the uploaded in-memory buffer.
  // Save valid metadata so Document.model validation passes.
  if (conversionType === "word-to-pdf") {
    const fileName = inputFile.fileName ?? "";
    const fileSize = Number(inputFile.fileSize);
    const mimeType = inputFile.mimeType ?? "";
    const format = inputFile.format;

    if (!fileName || !Number.isFinite(fileSize) || fileSize <= 0) {
      throw new Error(
        "Valid Word file metadata is required."
      );
    }

    if (!mimeType || !["doc", "docx"].includes(String(format))) {
      throw new Error(
        "Invalid Word file metadata."
      );
    }

    return {
      fileName,
      fileSize,
      mimeType,
      format,
      storageProvider: "local" as const,
      storageKey: `memory://word-to-pdf/${randomUUID()}`,
    };
  }

  throw new Error(
    "Input file URL is required for PDF to Word conversion."
  );
}

// ============================================================
// SUBMIT CONVERSION
// ============================================================

export async function submitPdfWordConversion({
  owner,
  conversionType,
  inputFile,
  inputBuffer: providedBuffer,
  options = {},
}: SubmitConversionParams): Promise<ConversionResult> {
  const ownerQuery = getOwnerQuery(owner);

  if (!inputFile?.fileName) {
    throw new Error("Input file name is required.");
  }

  if (
    conversionType !== "pdf-to-word" &&
    conversionType !== "word-to-pdf"
  ) {
    throw new Error("Unsupported conversion type.");
  }

  // URL is optional only when a buffer is supplied.
  if (
    (!providedBuffer || providedBuffer.length === 0) &&
    !inputFile.url
  ) {
    throw new Error(
      "Input file URL or input buffer is required."
    );
  }

  const inputExtension = getInputExtension(inputFile);

  if (
    conversionType === "pdf-to-word" &&
    inputExtension !== ".pdf"
  ) {
    throw new Error("PDF to Word requires a PDF input file.");
  }

  if (
    conversionType === "word-to-pdf" &&
    ![".doc", ".docx"].includes(inputExtension)
  ) {
    throw new Error(
      "Word to PDF requires a DOC or DOCX input file."
    );
  }

  const inputFormat =
    conversionType === "pdf-to-word"
      ? "pdf"
      : inputExtension === ".doc"
        ? "doc"
        : "docx";

  const outputFormat =
    conversionType === "pdf-to-word" ? "docx" : "pdf";

  // ----------------------------------------------------------
  // Normalize options
  // ----------------------------------------------------------

  const normalizedOptions: ConversionOptions = {
    preserveFormatting:
      options.preserveFormatting !== false,
  };

  if (conversionType === "pdf-to-word") {
    normalizedOptions.pdfToWordMode =
      normalizePdfToWordMode(options.pdfToWordMode);
  }

  // ----------------------------------------------------------
  // Get source buffer
  // ----------------------------------------------------------

  let inputBuffer: Buffer;

  if (providedBuffer && providedBuffer.length > 0) {
    inputBuffer = providedBuffer;
  } else if (inputFile.url) {
    inputBuffer = await withTimeout(
      downloadFileToBuffer(inputFile.url),
      CONVERSION_TIMEOUT_MS,
      "File download timed out."
    );
  } else {
    throw new Error(
      "Input file URL or input buffer is required."
    );
  }

  if (!inputBuffer || inputBuffer.length === 0) {
    throw new Error("Input file buffer is empty.");
  }

  // ----------------------------------------------------------
  // Conversion cache
  // ----------------------------------------------------------

  const cacheInput: ConversionCacheInput = {
    ownerId: getOwnerId(owner),
    fileBuffer: inputBuffer,
    conversionType,
    options: { ...normalizedOptions },
  };

  const cachedDocumentId = await getConversionCache(
    cacheInput
  );

  if (cachedDocumentId) {
    const cachedDocument = await DocumentModel.findOne({
      _id: cachedDocumentId,
      ...ownerQuery,
    }).lean();

    if (cachedDocument?.status === "completed") {
      const downloadUrl =
        cachedDocument.outputFiles?.[0]?.url ?? null;

      if (downloadUrl) {
        return {
          documentId: cachedDocumentId,
          status: "completed",
          statusUrl: `/api/v1/documents/pdf-word/${cachedDocumentId}/status`,
          cached: true,
          downloadUrl,
          ...(conversionType === "pdf-to-word"
            ? {
                pdfToWordMode:
                  normalizedOptions.pdfToWordMode,
              }
            : {}),
        };
      }
    }

    if (cachedDocument?.status === "processing") {
      return {
        documentId: cachedDocumentId,
        status: "processing",
        statusUrl: `/api/v1/documents/pdf-word/${cachedDocumentId}/status`,
        cached: true,
        ...(conversionType === "pdf-to-word"
          ? {
              pdfToWordMode:
                normalizedOptions.pdfToWordMode,
            }
          : {}),
      };
    }
  }

  // ----------------------------------------------------------
  // Prepare valid input file metadata
  // ----------------------------------------------------------

  const documentInputFile = prepareDocumentInputFile(
    inputFile,
    conversionType
  );

  // ----------------------------------------------------------
  // Create document record
  // ----------------------------------------------------------

  const document = await DocumentModel.create({
    ...ownerQuery,
    conversionType,
    inputFormat,
    outputFormat,
    status: "processing",
    progress: 0,
    inputFiles: [documentInputFile],
    outputFiles: [],
    options: normalizedOptions,
    expiresAt: new Date(Date.now() + DOCUMENT_TTL_MS),
  });

  const documentId = document._id.toString();

  // ----------------------------------------------------------
  // Start background conversion
  // ----------------------------------------------------------

  runConversion(
    documentId,
    inputBuffer,
    cacheInput,
    inputFormat
  ).catch((error: unknown) => {
    console.error(
      `[error]: Conversion crashed for document ${documentId}:`,
      error
    );

    DocumentModel.findByIdAndUpdate(documentId, {
      status: "failed",
      progress: 0,
      error: {
        message:
          error instanceof Error
            ? error.message
            : "Conversion crashed on the server.",
        code: "CONVERSION_CRASHED",
      },
    }).catch(() => undefined);
  });

  return {
    documentId,
    status: "processing",
    statusUrl: `/api/v1/documents/pdf-word/${documentId}/status`,
    cached: false,
    ...(conversionType === "pdf-to-word"
      ? {
          pdfToWordMode:
            normalizedOptions.pdfToWordMode,
        }
      : {}),
  };
}

// ============================================================
// BACKGROUND CONVERSION
// ============================================================

async function runConversion(
  documentId: string,
  inputBuffer: Buffer,
  cacheInput: ConversionCacheInput,
  inputFormat: string
): Promise<void> {
  const document = await DocumentModel.findById(documentId);

  if (!document) {
    console.warn(
      `[warn]: Document ${documentId} not found for conversion.`
    );
    return;
  }

  try {
    let outputBuffer: Buffer;
    let outputFormat: string;
    let mimeType: string;

    // --------------------------------------------------------
    // PDF → WORD
    // --------------------------------------------------------

    if (document.conversionType === "pdf-to-word") {
      const pdfToWordMode = normalizePdfToWordMode(
        document.options?.pdfToWordMode
      );

      const preserveFormatting =
        document.options?.preserveFormatting !== false;

      console.log(
        `[info]: Converting PDF → Word: ${documentId} (mode: ${pdfToWordMode})`
      );

      await DocumentModel.findByIdAndUpdate(documentId, {
        progress: 10,
      });

      const convertedDocument = await withTimeout(
        convertPdfToWordBlocks(inputBuffer),
        CONVERSION_TIMEOUT_MS,
        "PDF conversion timed out."
      );

      await DocumentModel.findByIdAndUpdate(documentId, {
        progress: 65,
      });

      outputBuffer = await withTimeout(
        buildDocxFromBlocks(convertedDocument, {
          mode: pdfToWordMode,
          preserveFormatting,
        }),
        CONVERSION_TIMEOUT_MS,
        "Word document generation timed out."
      );

      outputFormat = "docx";

      mimeType =
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
    }

    // --------------------------------------------------------
    // WORD → PDF
    // --------------------------------------------------------

    else if (document.conversionType === "word-to-pdf") {
      console.log(
        `[info]: Converting Word → PDF using LibreOffice: ${documentId}`
      );

      await DocumentModel.findByIdAndUpdate(documentId, {
        progress: 20,
      });

      const extension =
        inputFormat === "doc" ? ".doc" : ".docx";

      outputBuffer = await withTimeout(
        convertWordToPdf(inputBuffer, extension),
        CONVERSION_TIMEOUT_MS,
        "Word to PDF conversion timed out."
      );

      outputFormat = "pdf";
      mimeType = "application/pdf";
    } else {
      throw new Error(
        `Unsupported conversion type: ${document.conversionType}`
      );
    }

    if (!outputBuffer || outputBuffer.length === 0) {
      throw new Error(
        "Conversion produced an empty output file."
      );
    }

    // --------------------------------------------------------
    // Upload converted output to ImageKit
    // --------------------------------------------------------

    await DocumentModel.findByIdAndUpdate(documentId, {
      progress: 85,
    });

    const outputFileName =
      `converted-${randomUUID()}.${outputFormat}`;

    const uploaded = (await uploadToImageKit(
      outputBuffer,
      outputFileName,
      "/meetools/documents/converted"
    )) as UploadedFile;

    if (!uploaded?.url) {
      throw new Error(
        "Converted file upload failed."
      );
    }

    // --------------------------------------------------------
    // Update document
    // --------------------------------------------------------

    const updateResult = await DocumentModel.findByIdAndUpdate(
      documentId,
      {
        status: "completed",
        progress: 100,
        completedAt: new Date(),
        outputFiles: [
          {
            fileId: uploaded.fileId,
            fileName: outputFileName,
            fileSize: outputBuffer.length,
            mimeType,
            format: outputFormat,
            storageProvider: "imagekit",
            storageKey: uploaded.filePath,
            url: uploaded.url,
          },
        ],
      },
      { returnDocument: "after" }
    );

    if (!updateResult) {
      throw new Error(
        "Conversion completed but document record could not be updated."
      );
    }

    await setConversionCache(
      cacheInput,
      documentId
    );

    console.log(
      `[info]: Document conversion completed ${documentId}`
    );
  } catch (error: unknown) {
    console.error(
      `[error]: Document conversion failed ${documentId}:`,
      error
    );

    const conversionError =
      error instanceof Error
        ? error
        : new Error("Document conversion failed.");

    await DocumentModel.findByIdAndUpdate(documentId, {
      status: "failed",
      progress: 0,
      error: {
        message:
          conversionError.message ||
          "Document conversion failed.",
        code: "CONVERSION_FAILED",
      },
    });
  }
}

// ============================================================
// CONVERSION STATUS
// ============================================================

export async function getPdfWordConversionStatus(
  documentId: string,
  owner: Owner
) {
  const ownerQuery = getOwnerQuery(owner);

  const document = await DocumentModel.findOne({
    _id: documentId,
    ...ownerQuery,
  }).lean();

  if (!document) {
    return null;
  }

  const isCompleted =
    document.status === "completed";

  return {
    documentId: document._id.toString(),

    conversionType: document.conversionType,

    status: document.status,

    pdfToWordMode:
      document.conversionType === "pdf-to-word"
        ? document.options?.pdfToWordMode ?? "visual"
        : undefined,

    progress:
      document.status === "completed"
        ? 100
        : document.status === "failed"
          ? 0
          : (document.progress ?? 0),

    error: document.error ?? null,

    inputFiles: document.inputFiles ?? [],

    outputFiles: isCompleted
      ? (document.outputFiles ?? [])
      : [],

    downloadUrl: isCompleted
      ? (document.outputFiles?.[0]?.url ?? null)
      : null,

    createdAt: document.createdAt,
    updatedAt: document.updatedAt,
    completedAt: document.completedAt ?? null,
  };
}