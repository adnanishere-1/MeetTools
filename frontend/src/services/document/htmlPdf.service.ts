
import {
  submitHtmlPdfConversion,
  getHtmlPdfConversionStatus,
} from "./document.api";

import type {
  DocumentConversionResponse,
  DocumentStatusResponse,
  HtmlPdfConversionInput,
} from "./document.types";

// =====================================
// HTML -> PDF SERVICE
// =====================================

class HtmlPdfService {
  // =====================================
  // HTML -> PDF
  // =====================================

  async convertHtmlToPdf(
    file: File,
    options: HtmlPdfConversionInput["options"] = {}
  ): Promise<DocumentConversionResponse> {
    this.validateFile(file);
    this.validateOptions(options);

    return submitHtmlPdfConversion(file, options);
  }

  // =====================================
  // GET CONVERSION STATUS
  // =====================================

  async getConversionStatus(
    documentId: string
  ): Promise<DocumentStatusResponse> {
    this.validateDocumentId(documentId);

    return getHtmlPdfConversionStatus(documentId);
  }

  // =====================================
  // FILE VALIDATION
  // =====================================

  private validateFile(file: File): void {
    if (
      typeof File === "undefined" ||
      !(file instanceof File)
    ) {
      throw new Error("Please select a valid HTML file.");
    }

    if (file.size <= 0) {
      throw new Error("Empty files are not allowed.");
    }

    const extension = file.name
      .split(".")
      .pop()
      ?.toLowerCase();

    if (!extension || extension !== "html") {
      throw new Error("Only .html files are supported.");
    }
  }

  // =====================================
  // OPTIONS VALIDATION
  // =====================================

  private validateOptions(
    options: HtmlPdfConversionInput["options"]
  ): void {
    if (!options) return;

    const allowedPageSizes = [
      "A4",
      "A3",
      "A5",
      "Letter",
      "Legal",
    ];

    const allowedOrientations = [
      "portrait",
      "landscape",
    ];

    const allowedMargins = [
      "default",
      "none",
      "small",
      "large",
    ];

    if (
      options.pageSize &&
      !allowedPageSizes.includes(options.pageSize)
    ) {
      throw new Error("Invalid PDF page size.");
    }

    if (
      options.orientation &&
      !allowedOrientations.includes(options.orientation)
    ) {
      throw new Error("Invalid PDF orientation.");
    }

    if (
      options.margin &&
      !allowedMargins.includes(options.margin)
    ) {
      throw new Error("Invalid PDF margin.");
    }

    if (
      options.printBackground !== undefined &&
      typeof options.printBackground !== "boolean"
    ) {
      throw new Error(
        "Print background must be true or false."
      );
    }
  }

  // =====================================
  // DOCUMENT ID VALIDATION
  // =====================================

  private validateDocumentId(documentId: string): void {
    if (!/^[0-9a-fA-F]{24}$/.test(documentId)) {
      throw new Error("Invalid document ID.");
    }
  }
}

// =====================================
// EXPORT SERVICE INSTANCE
// =====================================

const htmlPdfService = new HtmlPdfService();

export default htmlPdfService;

// =====================================
// NAMED EXPORTS
// =====================================

export const convertHtmlToPdf =
  htmlPdfService.convertHtmlToPdf.bind(htmlPdfService);

export const getHtmlPdfStatus =
  htmlPdfService.getConversionStatus.bind(htmlPdfService);
