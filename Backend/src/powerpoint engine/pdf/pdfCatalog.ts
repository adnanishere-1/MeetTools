
/**
 * MeetTools Document Engine
 * PDF Catalog Parser
 *
 * Responsibilities:
 * - Read the PDF catalog dictionary.
 * - Preserve indirect references.
 * - Validate the page tree root.
 * - Read catalog metadata and optional entries.
 * - Validate PDF version and catalog settings.
 * - Detect tagged PDFs and AcroForms.
 *
 * No third-party PDF library is used.
 */

import {
  PdfParseError,
  UnsupportedPdfFeatureError,
} from "../shared/errors.js";

import {
  MAX_PDF_NESTING_DEPTH,
} from "../shared/limits.js";

import {
  isPdfDictionary,
  isPdfName,
  isPdfReference,
} from "./pdfObjects.js";

import type {
  PdfBoolean,
  PdfDictionary,
  PdfDocument,
  PdfIndirectObject,
  PdfPrimitive,
  PdfReference,
  PdfValue,
} from "../shared/types.js";

// ======================================================
// TYPES
// ======================================================

export interface PdfCatalogInfo {
  catalog: PdfDictionary;

  catalogObject: PdfIndirectObject;

  pagesReference: PdfReference;

  metadataReference?: PdfReference;

  namesDictionary?: PdfDictionary;

  outlinesReference?: PdfReference;

  openAction?: PdfValue;

  pageLayout?: string;

  pageMode?: string;

  language?: string;

  version?: string;

  isTagged: boolean;

  hasAcroForm: boolean;

  hasOutlines: boolean;
}

export interface PdfCatalogOptions {
  maxNestingDepth?: number;

  allowUnsupportedVersion?: boolean;
}

export interface PdfCatalogResolver {
  resolve(value: PdfValue): PdfValue;

  getObject(
    reference: PdfReference,
  ): PdfIndirectObject | undefined;
}

// ======================================================
// CONSTANTS
// ======================================================

const SUPPORTED_PDF_MAJOR_VERSION = 2;

const SUPPORTED_PDF_MINOR_VERSION = 0;

// ======================================================
// BASIC DICTIONARY HELPERS
// ======================================================

function getValue(
  dictionary: PdfDictionary,
  key: string,
): PdfValue | undefined {
  return dictionary.entries.get(key);
}

function getName(
  value: PdfValue | undefined,
): string | undefined {
  return isPdfName(value)
    ? value.value
    : undefined;
}

function getReference(
  value: PdfValue | undefined,
): PdfReference | undefined {
  return isPdfReference(value)
    ? value
    : undefined;
}

// ======================================================
// PDF BOOLEAN
// ======================================================

function isPdfBoolean(
  value: PdfPrimitive | undefined,
): value is PdfBoolean {
  return (
    typeof value === "object" &&
    value !== null &&
    "type" in value &&
    value.type === "boolean" &&
    "value" in value &&
    typeof value.value === "boolean"
  );
}

// ======================================================
// PDF STRING HELPERS
// ======================================================

function getPdfString(
  value: PdfValue | undefined,
): string | undefined {
  if (
    typeof value !== "object" ||
    value === null ||
    !("type" in value) ||
    value.type !== "string" ||
    !("value" in value)
  ) {
    return undefined;
  }

  const stringValue = value.value;

  if (typeof stringValue === "string") {
    return stringValue;
  }

  if (stringValue instanceof Uint8Array) {
    return decodePdfString(stringValue);
  }

  return undefined;
}

function decodePdfString(
  data: Uint8Array,
): string {
  // UTF-16BE BOM
  if (
    data.length >= 2 &&
    data[0] === 0xfe &&
    data[1] === 0xff
  ) {
    const utf16Data = data.subarray(2);

    let result = "";

    for (
      let i = 0;
      i + 1 < utf16Data.length;
      i += 2
    ) {
      const code =
        (utf16Data[i] << 8) |
        utf16Data[i + 1];

      result += String.fromCharCode(code);
    }

    return result;
  }

  // UTF-16LE BOM
  if (
    data.length >= 2 &&
    data[0] === 0xff &&
    data[1] === 0xfe
  ) {
    return new TextDecoder("utf-16le").decode(
      data.subarray(2),
    );
  }

  // PDFDocEncoding requires a dedicated mapping.
  // This fallback preserves the existing Latin-1 behavior.
  return new TextDecoder("latin1").decode(data);
}

// ======================================================
// REFERENCE VALIDATION
// ======================================================

function validateReference(
  reference: PdfReference,
  label: string,
): void {
  if (
    !Number.isSafeInteger(reference.objectNumber) ||
    reference.objectNumber <= 0 ||
    !Number.isSafeInteger(reference.generationNumber) ||
    reference.generationNumber < 0 ||
    reference.generationNumber > 65535
  ) {
    throw new PdfParseError(
      `${label} contains an invalid indirect reference.`,
      {
        objectNumber: reference.objectNumber,
        details: {
          generationNumber: reference.generationNumber,
        },
      },
    );
  }
}

// ======================================================
// SAFE INDIRECT DICTIONARY RESOLUTION
// ======================================================

/**
 * Resolves only an outer chain of indirect references.
 *
 * Nested references inside the dictionary are preserved.
 *
 * This is important for:
 * - Catalog /Pages
 * - Catalog /Names
 * - Catalog /MarkInfo
 * - Catalog /AcroForm
 */

function getDictionaryPreservingReferences(
  value: PdfValue | undefined,
  resolver: PdfCatalogResolver,
  label: string,
  maxDepth: number,
): PdfDictionary | undefined {
  if (value === undefined) {
    return undefined;
  }

  let current: PdfValue = value;

  const visited = new Set<string>();

  let depth = 0;

  while (isPdfReference(current)) {
    if (depth >= maxDepth) {
      throw new PdfParseError(
        `${label} exceeds the maximum indirect reference depth.`,
      );
    }

    validateReference(current, label);

    const key =
      `${current.objectNumber}:${current.generationNumber}`;

    if (visited.has(key)) {
      throw new PdfParseError(
        `Circular indirect reference detected while resolving ${label}.`,
        {
          objectNumber: current.objectNumber,
          details: {
            generationNumber: current.generationNumber,
          },
        },
      );
    }

    visited.add(key);

    const object = resolver.getObject(current);

    if (!object) {
      throw new PdfParseError(
        `${label} indirect object could not be found.`,
        {
          objectNumber: current.objectNumber,
          details: {
            generationNumber: current.generationNumber,
          },
        },
      );
    }

    current = object.value;
    depth++;
  }

  if (!isPdfDictionary(current)) {
    return undefined;
  }

  return current;
}

// ======================================================
// DICTIONARY TYPE VALIDATION
// ======================================================

function validateDictionaryType(
  dictionary: PdfDictionary,
  expectedType: string,
  label: string,
): void {
  const type = getName(
    getValue(dictionary, "Type"),
  );

  if (type !== expectedType) {
    throw new PdfParseError(
      `${label} dictionary has an invalid Type entry.`,
      {
        details: {
          expected: expectedType,
          received: type ?? "missing",
        },
      },
    );
  }
}

// ======================================================
// PDF VERSION VALIDATION
// ======================================================

function validatePdfVersion(
  version: string | undefined,
  allowUnsupported: boolean,
): void {
  if (!version) {
    return;
  }

  const match = /^(\d+)\.(\d+)$/.exec(version);

  if (!match) {
    throw new PdfParseError(
      `Invalid PDF catalog version: ${version}`,
    );
  }

  const major = Number(match[1]);

  const minor = Number(match[2]);

  const supported =
    major >= 1 &&
    (
      major < SUPPORTED_PDF_MAJOR_VERSION ||
      (
        major === SUPPORTED_PDF_MAJOR_VERSION &&
        minor <= SUPPORTED_PDF_MINOR_VERSION
      )
    );

  if (!supported && !allowUnsupported) {
    throw new UnsupportedPdfFeatureError(
      `PDF version ${version} is not currently supported.`,
    );
  }
}

// ======================================================
// CATALOG PARSER
// ======================================================

export class PdfCatalogParser {
  private readonly document: PdfDocument;

  private readonly resolver: PdfCatalogResolver;

  private readonly maxNestingDepth: number;

  private readonly allowUnsupportedVersion: boolean;

  constructor(
    document: PdfDocument,
    resolver: PdfCatalogResolver,
    options: PdfCatalogOptions = {},
  ) {
    this.document = document;

    this.resolver = resolver;

    this.maxNestingDepth =
      options.maxNestingDepth ??
      MAX_PDF_NESTING_DEPTH;

    this.allowUnsupportedVersion =
      options.allowUnsupportedVersion ?? false;

    this.validateOptions();
  }

  // ====================================================
  // PUBLIC API
  // ====================================================

  parse(): PdfCatalogInfo {
    // -----------------------------------------------
    // 1. Trailer Root reference
    // -----------------------------------------------

    const rootReference =
      this.getRootReference();

    validateReference(
      rootReference,
      "PDF trailer Root",
    );

    // -----------------------------------------------
    // 2. Catalog indirect object
    // -----------------------------------------------

    const catalogObject =
      this.resolver.getObject(rootReference);

    if (!catalogObject) {
      throw new PdfParseError(
        "PDF catalog root object could not be found.",
        {
          objectNumber: rootReference.objectNumber,
        },
      );
    }

    // Do not recursively resolve the complete catalog.
    // Doing so would destroy nested indirect references.

    const catalog = catalogObject.value;

    if (!isPdfDictionary(catalog)) {
      throw new PdfParseError(
        "PDF catalog root object must contain a dictionary.",
        {
          objectNumber: rootReference.objectNumber,
        },
      );
    }

    validateDictionaryType(
      catalog,
      "Catalog",
      "PDF catalog",
    );

    // -----------------------------------------------
    // 3. Catalog version
    // -----------------------------------------------

    const version = getName(
      getValue(catalog, "Version"),
    );

    validatePdfVersion(
      version,
      this.allowUnsupportedVersion,
    );

    // -----------------------------------------------
    // 4. Pages reference
    // -----------------------------------------------

    const pagesReference =
      this.getPagesReference(catalog);

    // Validate the referenced page tree root.

    const pagesObject =
      this.resolver.getObject(pagesReference);

    if (!pagesObject) {
      throw new PdfParseError(
        "PDF page tree root object could not be found.",
        {
          objectNumber: pagesReference.objectNumber,
        },
      );
    }

    const pagesDictionary = this.getRequiredDictionary(
      pagesObject.value,
      "PDF page tree root",
    );

    validateDictionaryType(
      pagesDictionary,
      "Pages",
      "PDF page tree root",
    );

    // -----------------------------------------------
    // 5. Metadata reference
    // -----------------------------------------------

    const metadataReference =
      this.getOptionalReference(
        catalog,
        "Metadata",
      );

    if (metadataReference) {
      validateReference(
        metadataReference,
        "PDF Metadata",
      );
    }

    // -----------------------------------------------
    // 6. Outlines reference
    // -----------------------------------------------

    const outlinesReference =
      this.getOptionalReference(
        catalog,
        "Outlines",
      );

    if (outlinesReference) {
      validateReference(
        outlinesReference,
        "PDF Outlines",
      );
    }

    // -----------------------------------------------
    // 7. Names dictionary
    // -----------------------------------------------

    const namesValue = getValue(
      catalog,
      "Names",
    );

    const namesDictionary =
      getDictionaryPreservingReferences(
        namesValue,
        this.resolver,
        "PDF catalog Names",
        this.maxNestingDepth,
      );

    if (
      namesValue !== undefined &&
      !namesDictionary
    ) {
      throw new PdfParseError(
        "PDF catalog Names entry must resolve to a dictionary.",
      );
    }

    // -----------------------------------------------
    // 8. OpenAction
    // -----------------------------------------------

    // Keep the original value.
    // It may be an indirect reference or a direct array/dictionary.

    const openAction = getValue(
      catalog,
      "OpenAction",
    );

    // -----------------------------------------------
    // 9. PageLayout
    // -----------------------------------------------

    const pageLayout = getName(
      getValue(catalog, "PageLayout"),
    );

    this.validatePageLayout(pageLayout);

    // -----------------------------------------------
    // 10. PageMode
    // -----------------------------------------------

    const pageMode = getName(
      getValue(catalog, "PageMode"),
    );

    this.validatePageMode(pageMode);

    // -----------------------------------------------
    // 11. Language
    // -----------------------------------------------

    const language = getPdfString(
      getValue(catalog, "Lang"),
    );

    // -----------------------------------------------
    // 12. AcroForm
    // -----------------------------------------------

    const acroFormValue = getValue(
      catalog,
      "AcroForm",
    );

    let hasAcroForm = false;

    if (acroFormValue !== undefined) {
      const acroForm =
        getDictionaryPreservingReferences(
          acroFormValue,
          this.resolver,
          "PDF catalog AcroForm",
          this.maxNestingDepth,
        );

      if (!acroForm) {
        throw new PdfParseError(
          "PDF catalog AcroForm entry must resolve to a dictionary.",
        );
      }

      hasAcroForm = true;
    }

    // -----------------------------------------------
    // 13. Tagged PDF
    // -----------------------------------------------

    const isTagged = this.isTaggedPdf(catalog);

    // -----------------------------------------------
    // 14. Final result
    // -----------------------------------------------

    return {
      catalog,

      catalogObject,

      pagesReference,

      ...(metadataReference
        ? { metadataReference }
        : {}),

      ...(namesDictionary
        ? { namesDictionary }
        : {}),

      ...(outlinesReference
        ? { outlinesReference }
        : {}),

      ...(openAction !== undefined
        ? { openAction }
        : {}),

      ...(pageLayout
        ? { pageLayout }
        : {}),

      ...(pageMode
        ? { pageMode }
        : {}),

      ...(language
        ? { language }
        : {}),

      ...(version
        ? { version }
        : {}),

      isTagged,

      hasAcroForm,

      hasOutlines:
        outlinesReference !== undefined,
    };
  }

  // ====================================================
  // OPTIONS VALIDATION
  // ====================================================

  private validateOptions(): void {
    if (
      !Number.isSafeInteger(this.maxNestingDepth) ||
      this.maxNestingDepth < 1
    ) {
      throw new PdfParseError(
        "Maximum PDF nesting depth must be a positive integer.",
      );
    }

    if (!this.document || !this.resolver) {
      throw new PdfParseError(
        "PDF catalog parser requires a document and resolver.",
      );
    }
  }

  // ====================================================
  // ROOT REFERENCE
  // ====================================================

  private getRootReference(): PdfReference {
    const trailer = this.document.trailer;

    if (!trailer) {
      throw new PdfParseError(
        "PDF trailer is missing.",
      );
    }

    const rootReference = trailer.root;

    if (
      !rootReference ||
      !isPdfReference(rootReference)
    ) {
      throw new PdfParseError(
        "PDF trailer does not contain a valid Root reference.",
      );
    }

    return rootReference;
  }

  // ====================================================
  // PAGES REFERENCE
  // ====================================================

  private getPagesReference(
    catalog: PdfDictionary,
  ): PdfReference {
    const pagesValue = getValue(
      catalog,
      "Pages",
    );

    if (pagesValue === undefined) {
      throw new PdfParseError(
        "PDF catalog is missing its Pages reference.",
      );
    }

    if (!isPdfReference(pagesValue)) {
      throw new PdfParseError(
        "PDF catalog Pages entry must be an indirect reference.",
      );
    }

    validateReference(
      pagesValue,
      "PDF catalog Pages",
    );

    return pagesValue;
  }

  // ====================================================
  // OPTIONAL REFERENCES
  // ====================================================

  private getOptionalReference(
    dictionary: PdfDictionary,
    key: string,
  ): PdfReference | undefined {
    const value = getValue(
      dictionary,
      key,
    );

    if (value === undefined) {
      return undefined;
    }

    if (!isPdfReference(value)) {
      throw new PdfParseError(
        `PDF catalog /${key} entry must be an indirect reference.`,
      );
    }

    return value;
  }

  // ====================================================
  // REQUIRED DICTIONARY
  // ====================================================

  private getRequiredDictionary(
    value: PdfValue,
    label: string,
  ): PdfDictionary {
    const dictionary =
      getDictionaryPreservingReferences(
        value,
        this.resolver,
        label,
        this.maxNestingDepth,
      );

    if (!dictionary) {
      throw new PdfParseError(
        `${label} is not a valid PDF dictionary.`,
      );
    }

    return dictionary;
  }

  // ====================================================
  // PAGE LAYOUT VALIDATION
  // ====================================================

  private validatePageLayout(
    layout: string | undefined,
  ): void {
    if (!layout) {
      return;
    }

    const supported = [
      "SinglePage",
      "OneColumn",
      "TwoColumnLeft",
      "TwoColumnRight",
      "TwoPageLeft",
      "TwoPageRight",
    ];

    if (!supported.includes(layout)) {
      throw new PdfParseError(
        `Invalid PDF PageLayout value: ${layout}`,
      );
    }
  }

  // ====================================================
  // PAGE MODE VALIDATION
  // ====================================================

  private validatePageMode(
    mode: string | undefined,
  ): void {
    if (!mode) {
      return;
    }

    const supported = [
      "UseNone",
      "UseOutlines",
      "UseThumbs",
      "FullScreen",
      "UseOC",
      "UseAttachments",
    ];

    if (!supported.includes(mode)) {
      throw new PdfParseError(
        `Invalid PDF PageMode value: ${mode}`,
      );
    }
  }

  // ====================================================
  // TAGGED PDF DETECTION
  // ====================================================

  private isTaggedPdf(
    catalog: PdfDictionary,
  ): boolean {
    const markInfoValue = getValue(
      catalog,
      "MarkInfo",
    );

    const markInfo =
      getDictionaryPreservingReferences(
        markInfoValue,
        this.resolver,
        "PDF catalog MarkInfo",
        this.maxNestingDepth,
      );

    if (!markInfo) {
      return false;
    }

    const marked = getValue(
      markInfo,
      "Marked",
    );

    return (
      isPdfBoolean(marked) &&
      marked.value === true
    );
  }
}

// ======================================================
// CONVENIENCE FUNCTION
// ======================================================

export function parsePdfCatalog(
  document: PdfDocument,
  resolver: PdfCatalogResolver,
  options?: PdfCatalogOptions,
): PdfCatalogInfo {
  const parser = new PdfCatalogParser(
    document,
    resolver,
    options,
  );

  return parser.parse();
}
