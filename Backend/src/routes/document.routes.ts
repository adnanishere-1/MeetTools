
import { Router } from "express";

// Controllers
import {
  createPdfWordConversion,
  getPdfWordConversionStatusController,
} from "../controllers/pdfWord.controller.js";

import {
  createJpgPdfConversion,
  getJpgPdfConversionStatusController,
} from "../controllers/jpgPdf.controller.js";

import {
  createPowerPointPdfConversion,
  getPowerPointPdfConversionStatusController,
} from "../controllers/powerpointPdf.controller.ts.js";

import {
  createExcelPdfConversion,
  getExcelPdfConversionStatusController,
} from "../controllers/excelPdf.controller.js";

import {
  createHtmlPdfConversion,
  getHtmlPdfConversionStatusController,
} from "../controllers/htmlPdf.controller.js";

import {
  getDocuments,
  getDocumentById,
  getDocumentStatus,
  deleteDocument,
} from "../controllers/document.controller.js";

// Middlewares
import { optionalAuthenticate } from "../middlewares/optionalAuth.middleware.js";
import { upload } from "../middlewares/multer.middleware.js";

import {
  toolLimiter,
  identityToolHourlyLimiter,
  identityToolDailyLimiter,
} from "../middlewares/rate-limit.middleware.js";

import { validate } from "../middlewares/validate.middleware.js";

// Validators
import {
  pdfWordConversionSchema,
  pdfImageConversionSchema,
  powerPointPdfConversionSchema,
  excelPdfConversionSchema,
  htmlPdfConversionSchema,
  pdfAConversionSchema,
  documentIdSchema,
  documentHistorySchema,
} from "../validators/document.validator.js";

const router = Router();

// =====================================
// Shared Conversion Rate Limiters
// =====================================

const conversionRateLimiters = [
  optionalAuthenticate,
  toolLimiter,
  identityToolHourlyLimiter,
  identityToolDailyLimiter,
];

// =====================================
// PDF <-> WORD
// =====================================

router.post(
  "/pdf-word/convert",
  ...conversionRateLimiters,
  upload.single("file"),
  validate(pdfWordConversionSchema),
  createPdfWordConversion
);

router.get(
  "/pdf-word/:documentId/status",
  optionalAuthenticate,
  validate(documentIdSchema),
  getPdfWordConversionStatusController
);

// =====================================
// JPG / PNG <-> PDF
// =====================================

router.post(
  "/jpg-pdf/convert",
  ...conversionRateLimiters,
  upload.single("file"),
  validate(pdfImageConversionSchema),
  createJpgPdfConversion
);

router.get(
  "/jpg-pdf/:documentId/status",
  optionalAuthenticate,
  validate(documentIdSchema),
  getJpgPdfConversionStatusController
);

// =====================================
// POWERPOINT <-> PDF
// =====================================

router.post(
  "/powerpoint-pdf/convert",
  ...conversionRateLimiters,
  upload.single("file"),
  validate(powerPointPdfConversionSchema),
  createPowerPointPdfConversion
);

router.get(
  "/powerpoint-pdf/:documentId/status",
  optionalAuthenticate,
  validate(documentIdSchema),
  getPowerPointPdfConversionStatusController
);

// =====================================
// EXCEL <-> PDF
// =====================================

router.post(
  "/excel-pdf/convert",
  ...conversionRateLimiters,
  upload.single("file"),
  validate(excelPdfConversionSchema),
  createExcelPdfConversion
);

router.get(
  "/excel-pdf/:documentId/status",
  optionalAuthenticate,
  validate(documentIdSchema),
  getExcelPdfConversionStatusController
);

// =====================================
// HTML -> PDF
// =====================================

router.post(
  "/html-pdf/convert",
  ...conversionRateLimiters,
  upload.single("file"),
  validate(htmlPdfConversionSchema),
  createHtmlPdfConversion
);

router.get(
  "/html-pdf/:documentId/status",
  optionalAuthenticate,
  validate(documentIdSchema),
  getHtmlPdfConversionStatusController
);

// =====================================
// COMMON DOCUMENT APIs
// =====================================

router.get(
  "/",
  optionalAuthenticate,
  validate(documentHistorySchema),
  getDocuments
);

router.get(
  "/:documentId/status",
  optionalAuthenticate,
  validate(documentIdSchema),
  getDocumentStatus
);

router.get(
  "/:documentId",
  optionalAuthenticate,
  validate(documentIdSchema),
  getDocumentById
);

router.delete(
  "/:documentId",
  optionalAuthenticate,
  toolLimiter,
  validate(documentIdSchema),
  deleteDocument
);

export default router;
