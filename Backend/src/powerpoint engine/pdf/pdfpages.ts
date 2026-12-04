
/**
 * MeetTools Document Engine
 * PDF Page Tree Parser
 *
 * Responsibilities:
 * - Traverse the PDF page tree.
 * - Resolve indirect page references.
 * - Preserve content stream references.
 * - Read inherited page properties.
 * - Parse MediaBox, CropBox and other page boxes.
 * - Validate page dimensions, rotation and UserUnit.
 * - Enforce page count and nesting limits.
 *
 * No third-party PDF library is used.
 */

import {
  PdfParseError,
  DocumentResourceLimitError,
} from "../shared/errors.js";

import {
  MAX_PDF_NESTING_DEPTH,
} from "../shared/limits.js";

import {
  isPdfArray,
  isPdfDictionary,
  isPdfName,
  isPdfNumber,
  isPdfReference,
} from "./pdfObjects.js";

import type {
  PdfDictionary,
  PdfIndirectObject,
  PdfReference,
  PdfValue,
} from "../shared/types.js";

// ======================================================
// TYPES
// ======================================================

export interface PdfRectangle {
  left: number;
  bottom: number;
  right: number;
  top: number;
}

export interface PdfPageInfo {
  pageNumber: number;

  objectNumber: number;
  generationNumber: number;

  width: number;
  height: number;

  mediaBox: PdfRectangle;
  cropBox: PdfRectangle;
  bleedBox: PdfRectangle;
  trimBox: PdfRectangle;
  artBox: PdfRectangle;

  rotation: number;
  userUnit: number;

  resources?: PdfDictionary;

  contentReferences: PdfReference[];

  annotations: PdfReference[];

  isPage: true;
}

export interface PdfPagesOptions {
  maxPages?: number;
  maxNestingDepth?: number;
  strictPageCount?: boolean;
}

export interface PdfPageTreeResolver {
  getObject(
    reference: PdfReference,
  ): PdfIndirectObject | undefined;

  resolve(
    value: PdfValue,
  ): PdfValue;

  resolveTopLevelReference?(
    value: PdfValue,
  ): PdfValue;

  resolvePreservingReferences?(
    value: PdfValue,
  ): PdfValue;
}

interface InheritedPageProperties {
  mediaBox?: PdfRectangle;
  cropBox?: PdfRectangle;
  resources?: PdfDictionary;
  rotation: number;
}

interface PageTraversalState {
  active: Set<string>;
  visited: Set<string>;
}

// ======================================================
// CONSTANTS
// ======================================================

const DEFAULT_MAX_PAGES = 200;

const DEFAULT_MEDIA_BOX: PdfRectangle = {
  left: 0,
  bottom: 0,
  right: 612,
  top: 792,
};

const MIN_USER_UNIT = 0.01;
const MAX_USER_UNIT = 75000;

// ======================================================
// DICTIONARY HELPERS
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

function getNumber(
  value: PdfValue | undefined,
): number | undefined {
  if (
    typeof value === "number" &&
    Number.isFinite(value)
  ) {
    return value;
  }

  if (isPdfNumber(value)) {
    return value.value;
  }

  return undefined;
}

function getReference(
  value: PdfValue | undefined,
): PdfReference | undefined {
  return isPdfReference(value)
    ? value
    : undefined;
}

// ======================================================
// REFERENCE HELPERS
// ======================================================

function getReferenceKey(
  reference: PdfReference,
): string {
  return (
    `${reference.objectNumber}:` +
    `${reference.generationNumber}`
  );
}

function validateReference(
  reference: PdfReference,
): void {
  if (
    !Number.isSafeInteger(reference.objectNumber) ||
    reference.objectNumber <= 0 ||
    !Number.isSafeInteger(reference.generationNumber) ||
    reference.generationNumber < 0 ||
    reference.generationNumber > 65535
  ) {
    throw new PdfParseError(
      "Invalid PDF page tree reference.",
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
// SAFE REFERENCE RESOLUTION
// ======================================================

/**
 * Resolves the outer reference chain and preserves
 * nested indirect references.
 *
 * Falls back to the existing resolver interface when
 * the newer helper methods are not available.
 */

function resolvePreservingReferences(
  value: PdfValue,
  resolver: PdfPageTreeResolver,
): PdfValue {
  if (resolver.resolveTopLevelReference) {
    return resolver.resolveTopLevelReference(value);
  }

  if (resolver.resolvePreservingReferences) {
    return resolver.resolvePreservingReferences(value);
  }

  let current = value;

  const visited = new Set<string>();

  let depth = 0;

  while (isPdfReference(current)) {
    if (depth >= MAX_PDF_NESTING_DEPTH) {
      throw new DocumentResourceLimitError(
        "PDF indirect reference depth",
        MAX_PDF_NESTING_DEPTH,
        depth + 1,
      );
    }

    validateReference(current);

    const key = getReferenceKey(current);

    if (visited.has(key)) {
      throw new PdfParseError(
        "Circular indirect reference detected while resolving a page tree value.",
        {
          objectNumber: current.objectNumber,
        },
      );
    }

    visited.add(key);

    const object = resolver.getObject(current);

    if (!object) {
      throw new PdfParseError(
        "PDF page tree references a missing object.",
        {
          objectNumber: current.objectNumber,
        },
      );
    }

    current = object.value;
    depth++;
  }

  return current;
}

// ======================================================
// DICTIONARY RESOLUTION
// ======================================================

function getResolvedDictionary(
  value: PdfValue | undefined,
  resolver: PdfPageTreeResolver,
  label: string,
): PdfDictionary | undefined {
  if (value === undefined) {
    return undefined;
  }

  const resolved = resolvePreservingReferences(
    value,
    resolver,
  );

  if (!isPdfDictionary(resolved)) {
    throw new PdfParseError(
      `${label} must resolve to a PDF dictionary.`,
    );
  }

  return resolved;
}

// ======================================================
// RECTANGLE HELPERS
// ======================================================

function parseRectangle(
  value: PdfValue | undefined,
  resolver: PdfPageTreeResolver,
  label: string,
): PdfRectangle | undefined {
  if (value === undefined) {
    return undefined;
  }

  const resolved = resolver.resolve(value);

  if (
    !isPdfArray(resolved) ||
    resolved.items.length !== 4
  ) {
    throw new PdfParseError(
      `${label} must contain exactly four numbers.`,
    );
  }

  const values = resolved.items.map(getNumber);

  if (
    values.some(
      (item) => item === undefined,
    )
  ) {
    throw new PdfParseError(
      `${label} contains invalid coordinates.`,
    );
  }

  const [
    x1,
    y1,
    x2,
    y2,
  ] = values as number[];

  if (
    ![x1, y1, x2, y2].every(Number.isFinite) ||
    x1 === x2 ||
    y1 === y2
  ) {
    throw new PdfParseError(
      `${label} has invalid or zero-sized dimensions.`,
    );
  }

  return {
    left: Math.min(x1, x2),
    bottom: Math.min(y1, y2),
    right: Math.max(x1, x2),
    top: Math.max(y1, y2),
  };
}

function rectangleWidth(
  rectangle: PdfRectangle,
): number {
  return rectangle.right - rectangle.left;
}

function rectangleHeight(
  rectangle: PdfRectangle,
): number {
  return rectangle.top - rectangle.bottom;
}

function intersectRectangles(
  first: PdfRectangle,
  second: PdfRectangle,
  label = "PDF page box",
): PdfRectangle {
  const left = Math.max(
    first.left,
    second.left,
  );

  const bottom = Math.max(
    first.bottom,
    second.bottom,
  );

  const right = Math.min(
    first.right,
    second.right,
  );

  const top = Math.min(
    first.top,
    second.top,
  );

  if (
    right <= left ||
    top <= bottom
  ) {
    throw new PdfParseError(
      `${label} does not intersect the MediaBox.`,
    );
  }

  return {
    left,
    bottom,
    right,
    top,
  };
}

// ======================================================
// ROTATION
// ======================================================

function normalizeRotation(
  value: number,
): number {
  if (
    !Number.isSafeInteger(value) ||
    value % 90 !== 0
  ) {
    throw new PdfParseError(
      "PDF page Rotate must be an integer multiple of 90 degrees.",
    );
  }

  return (
    (value % 360) + 360
  ) % 360;
}

// ======================================================
// USER UNIT
// ======================================================

function validateUserUnit(
  value: number,
  objectNumber?: number,
): number {
  if (
    !Number.isFinite(value) ||
    value < MIN_USER_UNIT ||
    value > MAX_USER_UNIT
  ) {
    throw new PdfParseError(
      "PDF page UserUnit is outside the supported range.",
      {
        objectNumber,
        details: {
          value,
          minimum: MIN_USER_UNIT,
          maximum: MAX_USER_UNIT,
        },
      },
    );
  }

  return value;
}

// ======================================================
// PAGE TREE PARSER
// ======================================================

export class PdfPagesParser {
  private readonly resolver: PdfPageTreeResolver;

  private readonly options: Required<PdfPagesOptions>;

  private readonly pages: PdfPageInfo[] = [];

  private readonly traversal: PageTraversalState = {
    active: new Set<string>(),
    visited: new Set<string>(),
  };

  constructor(
    resolver: PdfPageTreeResolver,
    options: PdfPagesOptions = {},
  ) {
    this.resolver = resolver;

    this.options = {
      maxPages:
        options.maxPages ?? DEFAULT_MAX_PAGES,

      maxNestingDepth:
        options.maxNestingDepth ??
        MAX_PDF_NESTING_DEPTH,

      strictPageCount:
        options.strictPageCount ?? false,
    };

    this.validateOptions();
  }

  // ====================================================
  // PUBLIC API
  // ====================================================

  parse(
    pagesReference: PdfReference,
  ): PdfPageInfo[] {
    this.pages.length = 0;

    this.traversal.active.clear();
    this.traversal.visited.clear();

    validateReference(pagesReference);

    const rootObject =
      this.resolver.getObject(pagesReference);

    if (!rootObject) {
      throw new PdfParseError(
        "PDF page tree root object could not be found.",
        {
          objectNumber: pagesReference.objectNumber,
        },
      );
    }

    if (!isPdfDictionary(rootObject.value)) {
      throw new PdfParseError(
        "PDF page tree root object must contain a dictionary.",
        {
          objectNumber: pagesReference.objectNumber,
        },
      );
    }

    const rootType = getName(
      getValue(rootObject.value, "Type"),
    );

    if (rootType !== "Pages") {
      throw new PdfParseError(
        "PDF page tree root must have Type /Pages.",
        {
          objectNumber: pagesReference.objectNumber,
        },
      );
    }

    const inherited: InheritedPageProperties = {
      rotation: 0,
    };

    this.walkPageTree(
      pagesReference,
      inherited,
      0,
    );

    if (this.pages.length === 0) {
      throw new PdfParseError(
        "PDF does not contain any pages.",
      );
    }

    return [...this.pages];
  }

  getPageCount(): number {
    return this.pages.length;
  }

  getPages(): PdfPageInfo[] {
    return [...this.pages];
  }

  // ====================================================
  // OPTIONS VALIDATION
  // ====================================================

  private validateOptions(): void {
    if (
      !Number.isSafeInteger(this.options.maxPages) ||
      this.options.maxPages < 1
    ) {
      throw new PdfParseError(
        "Invalid PDF maximum page count.",
      );
    }

    if (
      !Number.isSafeInteger(
        this.options.maxNestingDepth,
      ) ||
      this.options.maxNestingDepth < 1
    ) {
      throw new PdfParseError(
        "Invalid PDF page tree nesting depth.",
      );
    }
  }

  // ====================================================
  // PAGE TREE TRAVERSAL
  // ====================================================

  private walkPageTree(
    reference: PdfReference,
    inherited: InheritedPageProperties,
    depth: number,
  ): void {
    if (depth > this.options.maxNestingDepth) {
      throw new DocumentResourceLimitError(
        "PDF page tree nesting depth",
        this.options.maxNestingDepth,
        depth,
      );
    }

    validateReference(reference);

    const key = getReferenceKey(reference);

    if (this.traversal.active.has(key)) {
      throw new PdfParseError(
        "Circular reference detected in PDF page tree.",
        {
          objectNumber: reference.objectNumber,
        },
      );
    }

    if (this.traversal.visited.has(key)) {
      throw new PdfParseError(
        "Duplicate node reference detected in PDF page tree.",
        {
          objectNumber: reference.objectNumber,
        },
      );
    }

    this.traversal.active.add(key);
    this.traversal.visited.add(key);

    try {
      const object =
        this.resolver.getObject(reference);

      if (!object) {
        throw new PdfParseError(
          "PDF page tree references a missing object.",
          {
            objectNumber: reference.objectNumber,
          },
        );
      }

      if (!isPdfDictionary(object.value)) {
        throw new PdfParseError(
          "PDF page tree node must contain a dictionary.",
          {
            objectNumber: reference.objectNumber,
          },
        );
      }

      const dictionary = object.value;

      const type = getName(
        getValue(dictionary, "Type"),
      );

      const currentInherited =
        this.getInheritedProperties(
          dictionary,
          inherited,
        );

      if (type === "Page") {
        this.addPage(
          object,
          dictionary,
          currentInherited,
        );

        return;
      }

      if (type !== "Pages") {
        throw new PdfParseError(
          `Invalid PDF page tree node Type: ${type ?? "missing"}.`,
          {
            objectNumber: reference.objectNumber,
          },
        );
      }

      this.walkPagesNode(
        reference,
        dictionary,
        currentInherited,
        depth,
      );
    } finally {
      this.traversal.active.delete(key);
    }
  }

  // ====================================================
  // PAGES NODE
  // ====================================================

  private walkPagesNode(
    reference: PdfReference,
    dictionary: PdfDictionary,
    inherited: InheritedPageProperties,
    depth: number,
  ): void {
    const kidsValue = getValue(
      dictionary,
      "Kids",
    );

    if (kidsValue === undefined) {
      throw new PdfParseError(
        "PDF Pages node is missing its Kids array.",
        {
          objectNumber: reference.objectNumber,
        },
      );
    }

    // Resolve the outer reference only.
    // Child references in Kids must remain intact.
    const kids = resolvePreservingReferences(
      kidsValue,
      this.resolver,
    );

    if (!isPdfArray(kids)) {
      throw new PdfParseError(
        "PDF Pages Kids entry must be an array.",
        {
          objectNumber: reference.objectNumber,
        },
      );
    }

    const declaredCount = getNumber(
      getValue(dictionary, "Count"),
    );

    if (
      declaredCount === undefined ||
      !Number.isSafeInteger(declaredCount) ||
      declaredCount < 0
    ) {
      throw new PdfParseError(
        "PDF Pages Count must be a non-negative integer.",
        {
          objectNumber: reference.objectNumber,
        },
      );
    }

    const pagesBefore = this.pages.length;

    for (const child of kids.items) {
      if (!isPdfReference(child)) {
        throw new PdfParseError(
          "PDF Pages Kids array contains a non-reference entry.",
          {
            objectNumber: reference.objectNumber,
          },
        );
      }

      this.walkPageTree(
        child,
        inherited,
        depth + 1,
      );
    }

    const actualCount =
      this.pages.length - pagesBefore;

    if (
      this.options.strictPageCount &&
      declaredCount !== actualCount
    ) {
      throw new PdfParseError(
        `PDF Pages Count mismatch: declared ${declaredCount}, found ${actualCount}.`,
        {
          objectNumber: reference.objectNumber,
          details: {
            declaredCount,
            actualCount,
          },
        },
      );
    }
  }

  // ====================================================
  // INHERITED PAGE PROPERTIES
  // ====================================================

  private getInheritedProperties(
    dictionary: PdfDictionary,
    parent: InheritedPageProperties,
  ): InheritedPageProperties {
    const mediaBox =
      parseRectangle(
        getValue(dictionary, "MediaBox"),
        this.resolver,
        "MediaBox",
      ) ?? parent.mediaBox;

    const cropBox =
      parseRectangle(
        getValue(dictionary, "CropBox"),
        this.resolver,
        "CropBox",
      ) ?? parent.cropBox;

    const resources =
      getResolvedDictionary(
        getValue(dictionary, "Resources"),
        this.resolver,
        "Page Resources",
      ) ?? parent.resources;

    const rotationValue = getNumber(
      getValue(dictionary, "Rotate"),
    );

    const rotation =
      rotationValue === undefined
        ? parent.rotation
        : normalizeRotation(rotationValue);

    return {
      mediaBox,
      cropBox,
      resources,
      rotation,
    };
  }

  // ====================================================
  // ADD PAGE
  // ====================================================

  private addPage(
    object: PdfIndirectObject,
    dictionary: PdfDictionary,
    inherited: InheritedPageProperties,
  ): void {
    if (
      this.pages.length >= this.options.maxPages
    ) {
      throw new DocumentResourceLimitError(
        "PDF page count",
        this.options.maxPages,
        this.pages.length + 1,
      );
    }

    // -----------------------------------------------
    // MediaBox
    // -----------------------------------------------

    const mediaBox =
      parseRectangle(
        getValue(dictionary, "MediaBox"),
        this.resolver,
        "Page MediaBox",
      ) ??
      inherited.mediaBox ??
      { ...DEFAULT_MEDIA_BOX };

    // -----------------------------------------------
    // CropBox
    // -----------------------------------------------

    const rawCropBox =
      parseRectangle(
        getValue(dictionary, "CropBox"),
        this.resolver,
        "Page CropBox",
      ) ??
      inherited.cropBox ??
      mediaBox;

    const cropBox = intersectRectangles(
      mediaBox,
      rawCropBox,
      "Page CropBox",
    );

    // -----------------------------------------------
    // BleedBox
    // -----------------------------------------------

    const rawBleedBox =
      parseRectangle(
        getValue(dictionary, "BleedBox"),
        this.resolver,
        "Page BleedBox",
      ) ?? cropBox;

    const bleedBox = intersectRectangles(
      mediaBox,
      rawBleedBox,
      "Page BleedBox",
    );

    // -----------------------------------------------
    // TrimBox
    // -----------------------------------------------

    const rawTrimBox =
      parseRectangle(
        getValue(dictionary, "TrimBox"),
        this.resolver,
        "Page TrimBox",
      ) ?? cropBox;

    const trimBox = intersectRectangles(
      mediaBox,
      rawTrimBox,
      "Page TrimBox",
    );

    // -----------------------------------------------
    // ArtBox
    // -----------------------------------------------

    const rawArtBox =
      parseRectangle(
        getValue(dictionary, "ArtBox"),
        this.resolver,
        "Page ArtBox",
      ) ?? cropBox;

    const artBox = intersectRectangles(
      mediaBox,
      rawArtBox,
      "Page ArtBox",
    );

    // -----------------------------------------------
    // Resources
    // -----------------------------------------------

    const resources =
      getResolvedDictionary(
        getValue(dictionary, "Resources"),
        this.resolver,
        "Page Resources",
      ) ?? inherited.resources;

    // -----------------------------------------------
    // Rotation
    // -----------------------------------------------

    const rotationValue = getNumber(
      getValue(dictionary, "Rotate"),
    );

    const rotation =
      rotationValue === undefined
        ? inherited.rotation
        : normalizeRotation(rotationValue);

    // -----------------------------------------------
    // UserUnit
    // -----------------------------------------------

    const userUnitValue = getNumber(
      getValue(dictionary, "UserUnit"),
    );

    const userUnit = validateUserUnit(
      userUnitValue ?? 1,
      object.id.objectNumber,
    );

    // -----------------------------------------------
    // Contents
    // -----------------------------------------------

    const contentReferences =
      this.getContentReferences(
        getValue(dictionary, "Contents"),
      );

    // -----------------------------------------------
    // Annotations
    // -----------------------------------------------

    const annotations =
      this.getAnnotationReferences(
        getValue(dictionary, "Annots"),
      );

    // -----------------------------------------------
    // Dimensions
    // -----------------------------------------------

    let width =
      rectangleWidth(cropBox) * userUnit;

    let height =
      rectangleHeight(cropBox) * userUnit;

    if (
      rotation === 90 ||
      rotation === 270
    ) {
      [width, height] = [
        height,
        width,
      ];
    }

    if (
      !Number.isFinite(width) ||
      !Number.isFinite(height) ||
      width <= 0 ||
      height <= 0
    ) {
      throw new PdfParseError(
        "PDF page has invalid calculated dimensions.",
        {
          objectNumber: object.id.objectNumber,
          details: {
            width,
            height,
          },
        },
      );
    }

    // -----------------------------------------------
    // Save page
    // -----------------------------------------------

    this.pages.push({
      pageNumber: this.pages.length + 1,

      objectNumber: object.id.objectNumber,
      generationNumber: object.id.generationNumber,

      width,
      height,

      mediaBox,
      cropBox,
      bleedBox,
      trimBox,
      artBox,

      rotation,
      userUnit,

      ...(resources ? { resources } : {}),

      contentReferences,
      annotations,

      isPage: true,
    });
  }

  // ====================================================
  // CONTENT REFERENCES
  // ====================================================

  private getContentReferences(
    value: PdfValue | undefined,
  ): PdfReference[] {
    if (value === undefined) {
      return [];
    }

    // Single indirect stream reference.
    if (isPdfReference(value)) {
      validateReference(value);
      return [value];
    }

    // A direct array can contain indirect stream refs.
    const resolved = resolvePreservingReferences(
      value,
      this.resolver,
    );

    if (!isPdfArray(resolved)) {
      throw new PdfParseError(
        "PDF page Contents must be a stream reference or an array of stream references.",
      );
    }

    const references: PdfReference[] = [];

    for (const item of resolved.items) {
      if (!isPdfReference(item)) {
        throw new PdfParseError(
          "PDF Contents array contains a non-reference entry.",
        );
      }

      validateReference(item);
      references.push(item);
    }

    return references;
  }

  // ====================================================
  // ANNOTATION REFERENCES
  // ====================================================

  private getAnnotationReferences(
    value: PdfValue | undefined,
  ): PdfReference[] {
    if (value === undefined) {
      return [];
    }

    const resolved = resolvePreservingReferences(
      value,
      this.resolver,
    );

    if (!isPdfArray(resolved)) {
      throw new PdfParseError(
        "PDF page Annots entry must be an array.",
      );
    }

    const references: PdfReference[] = [];

    for (const item of resolved.items) {
      if (!isPdfReference(item)) {
        throw new PdfParseError(
          "PDF Annots array contains a non-reference entry.",
        );
      }

      validateReference(item);
      references.push(item);
    }

    return references;
  }
}

// ======================================================
// CONVENIENCE FUNCTION
// ======================================================

export function parsePdfPages(
  pagesReference: PdfReference,
  resolver: PdfPageTreeResolver,
  options?: PdfPagesOptions,
): PdfPageInfo[] {
  const parser = new PdfPagesParser(
    resolver,
    options,
  );

  return parser.parse(pagesReference);
}
