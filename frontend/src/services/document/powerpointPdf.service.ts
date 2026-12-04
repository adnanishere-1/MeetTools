
import {
  submitPowerPointPdfConversion,
  getPowerPointPdfConversionStatus,
} from "./document.api";

import type {
  DocumentConversionResponse,
  DocumentStatusResponse,
  PowerPointPdfConversionOptions,
  PowerPointConversionMode,
} from "./document.api";

// =====================================
// POWERPOINT <-> PDF SERVICE
// =====================================

class PowerPointPdfService {
  private readonly MAX_FILE_SIZE =
    100 * 1024 * 1024;

  // =====================================
  // COMMON FILE VALIDATION
  // =====================================

  private validateFile(
    file: File,
    allowedExtensions: string[],
    errorMessage: string
  ): void {
    if (
      typeof File === "undefined" ||
      !(file instanceof File)
    ) {
      throw new Error("Please select a valid file.");
    }

    if (file.size <= 0) {
      throw new Error("The selected file is empty.");
    }

    if (file.size > this.MAX_FILE_SIZE) {
      throw new Error(
        "File size must not exceed 100 MB."
      );
    }

    const fileName = file.name.toLowerCase();

    const isValid = allowedExtensions.some(
      (extension) => fileName.endsWith(extension)
    );

    if (!isValid) {
      throw new Error(errorMessage);
    }
  }

  // =====================================
  // VALIDATE API RESPONSE
  // =====================================

  private validateConversionResponse(
    response: DocumentConversionResponse
  ): DocumentConversionResponse {
    if (
      !response ||
      typeof response.documentId !== "string" ||
      !response.documentId.trim()
    ) {
      throw new Error(
        "The server did not return a valid conversion document ID."
      );
    }

    return response;
  }

  // =====================================
  // POWERPOINT -> PDF
  // =====================================

  async convertPowerPointToPdf(
    file: File,
    options: PowerPointPdfConversionOptions = {}
  ): Promise<DocumentConversionResponse> {
    this.validateFile(
      file,
      [".ppt", ".pptx"],
      "Only PPT and PPTX files are supported."
    );

    try {
      const response =
        await submitPowerPointPdfConversion(
          file,
          "powerpoint-to-pdf",
          options
        );

      return this.validateConversionResponse(
        response
      );
    } catch (error: unknown) {
      throw new Error(
        error instanceof Error
          ? error.message
          : "Unable to convert PowerPoint to PDF."
      );
    }
  }

  // =====================================
  // PDF -> POWERPOINT
  // =====================================

  async convertPdfToPowerPoint(
    file: File,
    options: PowerPointPdfConversionOptions = {}
  ): Promise<DocumentConversionResponse> {
    this.validateFile(
      file,
      [".pdf"],
      "Only PDF files are supported."
    );

    const conversionMode: PowerPointConversionMode =
      options.conversionMode ?? "editable";

    try {
      const response =
        await submitPowerPointPdfConversion(
          file,
          "pdf-to-powerpoint",
          {
            preserveFormatting: true,
            ...options,
            conversionMode,
          }
        );

      return this.validateConversionResponse(
        response
      );
    } catch (error: unknown) {
      throw new Error(
        error instanceof Error
          ? error.message
          : "Unable to convert PDF to PowerPoint."
      );
    }
  }

  // =====================================
  // GET CONVERSION STATUS
  // =====================================

  async getConversionStatus(
    documentId: string
  ): Promise<DocumentStatusResponse> {
    if (
      typeof documentId !== "string" ||
      !documentId.trim()
    ) {
      throw new Error(
        "A valid conversion document ID is required."
      );
    }

    try {
      return await getPowerPointPdfConversionStatus(
        documentId
      );
    } catch (error: unknown) {
      throw new Error(
        error instanceof Error
          ? error.message
          : "Unable to retrieve PowerPoint conversion status."
      );
    }
  }
}

// =====================================
// SERVICE INSTANCE
// =====================================

const powerpointPdfService =
  new PowerPointPdfService();

export default powerpointPdfService;

// =====================================
// NAMED EXPORTS
// =====================================

export const convertPowerPointToPdf =
  powerpointPdfService.convertPowerPointToPdf.bind(
    powerpointPdfService
  );

export const convertPdfToPowerPoint =
  powerpointPdfService.convertPdfToPowerPoint.bind(
    powerpointPdfService
  );

export const getPowerPointPdfStatus =
  powerpointPdfService.getConversionStatus.bind(
    powerpointPdfService
  );
