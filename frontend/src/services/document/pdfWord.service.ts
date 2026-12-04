
 // =====================================
 // PDF <-> WORD SERVICE
 // Backend conversion
 // =====================================

import {
  submitPdfWordConversion,
  getPdfWordConversionStatus,
} from "./document.api";

import type {
  DocumentConversionResponse,
  DocumentStatusResponse,
  PdfWordConversionInput,
} from "./document.types";

type PdfWordOptions = PdfWordConversionInput["options"];

// =====================================
// SERVICE
// =====================================

class PdfWordService {
  // =====================================
  // PDF -> WORD
  // =====================================

  async convertPdfToWord(
    file: File,
    options: PdfWordOptions = {}
  ): Promise<DocumentConversionResponse> {
    this.validateFile(file, ["pdf"]);

    return submitPdfWordConversion(file, "pdf-to-word", {
      preserveFormatting:
        options.preserveFormatting ?? true,
    });
  }

  // =====================================
  // WORD -> PDF
  // =====================================

  async convertWordToPdf(
    file: File,
    options: PdfWordOptions = {}
  ): Promise<DocumentConversionResponse> {
    this.validateFile(file, ["doc", "docx"]);

    return submitPdfWordConversion(file, "word-to-pdf", {
      preserveFormatting:
        options.preserveFormatting ?? true,
    });
  }

  // =====================================
  // GET CONVERSION STATUS
  // =====================================

  async getConversionStatus(
    documentId: string
  ): Promise<DocumentStatusResponse> {
    this.validateDocumentId(documentId);

    return getPdfWordConversionStatus(documentId);
  }

  // =====================================
  // FILE VALIDATION
  // =====================================

  private validateFile(
    file: File,
    allowedExtensions: string[]
  ): void {
    if (
      typeof File === "undefined" ||
      !(file instanceof File)
    ) {
      throw new Error("Please select a valid file.");
    }

    if (file.size <= 0) {
      throw new Error("Empty files are not allowed.");
    }

    const extension = file.name
      .split(".")
      .pop()
      ?.toLowerCase();

    if (
      !extension ||
      !allowedExtensions.includes(extension)
    ) {
      throw new Error(
        "Only " +
          allowedExtensions.join(", ") +
          " files are supported."
      );
    }
  }

  // =====================================
  // DOCUMENT ID VALIDATION
  // =====================================

  private validateDocumentId(
    documentId: string
  ): void {
    if (!/^[0-9a-fA-F]{24}$/.test(documentId)) {
      throw new Error("Invalid document ID.");
    }
  }
}

// =====================================
// EXPORT SERVICE INSTANCE
// =====================================

const pdfWordService = new PdfWordService();

export default pdfWordService;

// =====================================
// NAMED EXPORTS
// =====================================

export const convertPdfToWord =
  pdfWordService.convertPdfToWord.bind(pdfWordService);

export const convertWordToPdf =
  pdfWordService.convertWordToPdf.bind(pdfWordService);

export const getPdfWordStatus =
  pdfWordService.getConversionStatus.bind(pdfWordService);
