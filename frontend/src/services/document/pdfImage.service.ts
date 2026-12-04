
import {
  submitPdfImageConversion,
  getPdfImageConversionStatus,
} from "./document.api";

import type {
  DocumentConversionResponse,
  DocumentStatusResponse,
} from "./document.types";

class PdfImageService {
  async convertJpgToPdf(
    file: File
  ): Promise<DocumentConversionResponse> {
    this.validateFile(file, ["jpg", "jpeg"]);

    return submitPdfImageConversion(file, "jpg-to-pdf");
  }

  async convertPdfToJpg(
    file: File,
    options: {
      imageDpi?: number;
      quality?: number;
    } = {}
  ): Promise<DocumentConversionResponse> {
    this.validateFile(file, ["pdf"]);
    this.validateDpi(options.imageDpi);
    this.validateQuality(options.quality);

    return submitPdfImageConversion(file, "pdf-to-jpg", {
      ...options,
      imageFormat: "jpg",
    });
  }

  async convertPdfToPng(
    file: File,
    options: {
      imageDpi?: number;
    } = {}
  ): Promise<DocumentConversionResponse> {
    this.validateFile(file, ["pdf"]);
    this.validateDpi(options.imageDpi);

    return submitPdfImageConversion(file, "pdf-to-png", {
      ...options,
      imageFormat: "png",
    });
  }

  async getConversionStatus(
    documentId: string
  ): Promise<DocumentStatusResponse> {
    this.validateDocumentId(documentId);

    return getPdfImageConversionStatus(documentId);
  }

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

    const extension = file.name.split(".").pop()?.toLowerCase();

    if (!extension || !allowedExtensions.includes(extension)) {
      throw new Error(
        `Only ${allowedExtensions.join(", ")} files are supported.`
      );
    }
  }

  private validateDpi(dpi?: number): void {
    if (dpi === undefined) return;

    if (!Number.isInteger(dpi) || dpi < 72 || dpi > 600) {
      throw new Error("Image DPI must be between 72 and 600.");
    }
  }

  private validateQuality(quality?: number): void {
    if (quality === undefined) return;

    if (
      !Number.isInteger(quality) ||
      quality < 1 ||
      quality > 100
    ) {
      throw new Error("Image quality must be between 1 and 100.");
    }
  }

  private validateDocumentId(documentId: string): void {
    if (!/^[0-9a-fA-F]{24}$/.test(documentId)) {
      throw new Error("Invalid document ID.");
    }
  }
}

const pdfImageService = new PdfImageService();

export default pdfImageService;

export const convertJpgToPdf =
  pdfImageService.convertJpgToPdf.bind(pdfImageService);

export const convertPdfToJpg =
  pdfImageService.convertPdfToJpg.bind(pdfImageService);

export const convertPdfToPng =
  pdfImageService.convertPdfToPng.bind(pdfImageService);

export const getPdfImageStatus =
  pdfImageService.getConversionStatus.bind(pdfImageService);
