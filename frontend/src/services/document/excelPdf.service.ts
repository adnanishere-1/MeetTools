
import {
  submitExcelPdfConversion,
  getExcelPdfConversionStatus,
} from "./document.api";

import type {
  DocumentConversionResponse,
  DocumentStatusResponse,
  ExcelToPdfOptions,
  PdfToExcelOptions,
} from "./document.api";

// =====================================
// EXCEL <-> PDF SERVICE
// =====================================

class ExcelPdfService {
  // =====================================
  // EXCEL / XLS / XLSX / CSV -> PDF
  // =====================================

  async convertExcelToPdf(
    file: File,
    options: ExcelToPdfOptions = {}
  ): Promise<DocumentConversionResponse> {
    this.validateFile(file, ["xls", "xlsx", "csv"]);

    return submitExcelPdfConversion(
      file,
      "excel-to-pdf",
      options
    );
  }

  // =====================================
  // PDF -> EXCEL / XLSX
  // =====================================

  async convertPdfToExcel(
    file: File,
    options: PdfToExcelOptions = {}
  ): Promise<DocumentConversionResponse> {
    this.validateFile(file, ["pdf"]);

    return submitExcelPdfConversion(
      file,
      "pdf-to-excel",
      options
    );
  }

  // =====================================
  // GET CONVERSION STATUS
  // =====================================

  async getConversionStatus(
    documentId: string
  ): Promise<DocumentStatusResponse> {
    this.validateDocumentId(documentId);

    return getExcelPdfConversionStatus(documentId);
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
        `Allowed formats: ${allowedExtensions
          .map((ext) => `.${ext}`)
          .join(", ")}`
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

const excelPdfService = new ExcelPdfService();

export default excelPdfService;

// =====================================
// NAMED EXPORTS
// =====================================

export const convertExcelToPdf =
  excelPdfService.convertExcelToPdf.bind(excelPdfService);

export const convertPdfToExcel =
  excelPdfService.convertPdfToExcel.bind(excelPdfService);

export const getExcelPdfStatus =
  excelPdfService.getConversionStatus.bind(excelPdfService);
