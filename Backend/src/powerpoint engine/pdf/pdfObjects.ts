
/**
 * MeetTools Document Engine
 * PDF Object Resolver
 *
 * Responsibilities:
 * - Retrieve indirect PDF objects.
 * - Resolve indirect references.
 * - Preserve references when required.
 * - Resolve nested arrays and dictionaries.
 * - Read typed dictionary properties.
 * - Resolve indirect stream lengths.
 * - Protect against circular references.
 * - Enforce object and nesting limits.
 *
 * No third-party PDF library is used.
 */

import {
  MAX_PDF_NESTING_DEPTH,
  MAX_PDF_OBJECTS,
} from "../shared/limits.js";

import {
  PdfParseError,
  DocumentResourceLimitError,
} from "../shared/errors.js";

import type {
  PdfDocument,
  PdfDictionary,
  PdfIndirectObject,
  PdfName,
  PdfNumber,
  PdfBoolean,
  PdfReference,
  PdfString,
  PdfValue,
  PdfStream,
} from "../shared/types.js";

// ======================================================
// TYPES
// ======================================================

export interface PdfObjectResolverOptions {
  maxDepth?: number;
  maxObjects?: number;
}

export interface PdfObjectLookupOptions {
  required?: boolean;
  expectedGeneration?: number;
}

interface ResolveContext {
  visitedReferences: Set<string>;
  resolvedCount: number;
}

// ======================================================
// CONSTANTS
// ======================================================

const DEFAULT_MAX_DEPTH = MAX_PDF_NESTING_DEPTH;
const DEFAULT_MAX_OBJECTS = MAX_PDF_OBJECTS;

// ======================================================
// TYPE GUARDS
// ======================================================

export function isPdfReference(
  value: unknown,
): value is PdfReference {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const candidate = value as Record<string, unknown>;

  return (
    candidate.type === "reference" &&
    typeof candidate.objectNumber === "number" &&
    Number.isSafeInteger(candidate.objectNumber) &&
    candidate.objectNumber > 0 &&
    typeof candidate.generationNumber === "number" &&
    Number.isSafeInteger(candidate.generationNumber) &&
    candidate.generationNumber >= 0 &&
    candidate.generationNumber <= 65535
  );
}

export function isPdfName(
  value: unknown,
): value is PdfName {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const candidate = value as Record<string, unknown>;

  return (
    candidate.type === "name" &&
    typeof candidate.value === "string"
  );
}

export function isPdfNumber(
  value: unknown,
): value is PdfNumber {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const candidate = value as Record<string, unknown>;

  return (
    candidate.type === "number" &&
    typeof candidate.value === "number" &&
    Number.isFinite(candidate.value)
  );
}

export function isPdfBoolean(
  value: unknown,
): value is PdfBoolean {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const candidate = value as Record<string, unknown>;

  return (
    candidate.type === "boolean" &&
    typeof candidate.value === "boolean"
  );
}

export function isPdfString(
  value: unknown,
): value is PdfString {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const candidate = value as Record<string, unknown>;

  return (
    candidate.type === "string" &&
    candidate.value instanceof Uint8Array
  );
}

export function isPdfDictionary(
  value: unknown,
): value is PdfDictionary {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const candidate = value as Record<string, unknown>;

  return (
    candidate.type === "dictionary" &&
    candidate.entries instanceof Map
  );
}

export function isPdfArray(
  value: unknown,
): value is {
  type: "array";
  items: PdfValue[];
} {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const candidate = value as Record<string, unknown>;

  return (
    candidate.type === "array" &&
    Array.isArray(candidate.items)
  );
}

export function isPdfStream(
  value: unknown,
): value is PdfStream {
  if (typeof value !== "object" || value === null) {
    return false;
  }

  const candidate = value as Record<string, unknown>;

  return (
    isPdfDictionary(candidate.dictionary) &&
    candidate.data instanceof Uint8Array
  );
}

// ======================================================
// VALUE HELPERS
// ======================================================

function readNumberValue(
  value: PdfValue | number,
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

function readBooleanValue(
  value: PdfValue | boolean,
): boolean | undefined {
  if (typeof value === "boolean") {
    return value;
  }

  if (isPdfBoolean(value)) {
    return value.value;
  }

  return undefined;
}

// ======================================================
// OBJECT RESOLVER
// ======================================================

export class PdfObjectResolver {
  private readonly document: PdfDocument;
  private readonly maxDepth: number;
  private readonly maxObjects: number;

  private resolvedCount = 0;

  constructor(
    document: PdfDocument,
    options: PdfObjectResolverOptions = {},
  ) {
    if (
      !document ||
      !(document.objects instanceof Map)
    ) {
      throw new PdfParseError(
        "Invalid PDF document supplied to object resolver.",
      );
    }

    this.document = document;

    this.maxDepth =
      options.maxDepth ?? DEFAULT_MAX_DEPTH;

    this.maxObjects =
      options.maxObjects ?? DEFAULT_MAX_OBJECTS;

    this.validateOptions();
  }

  // ====================================================
  // OPTIONS VALIDATION
  // ====================================================

  private validateOptions(): void {
    if (
      !Number.isSafeInteger(this.maxDepth) ||
      this.maxDepth < 1
    ) {
      throw new PdfParseError(
        "Invalid PDF object resolver maximum depth.",
      );
    }

    if (
      !Number.isSafeInteger(this.maxObjects) ||
      this.maxObjects < 1
    ) {
      throw new PdfParseError(
        "Invalid PDF object resolver maximum object count.",
      );
    }
  }

  // ====================================================
  // OBJECT LOOKUP
  // ====================================================

  getIndirectObject(
    objectNumber: number,
    generationNumber?: number,
    options?: PdfObjectLookupOptions,
  ): PdfIndirectObject | undefined;

  getIndirectObject(
    reference: PdfReference,
    options?: PdfObjectLookupOptions,
  ): PdfIndirectObject | undefined;

  getIndirectObject(
    objectNumberOrReference: number | PdfReference,
    generationNumberOrOptions:
      | number
      | PdfObjectLookupOptions = 0,
    lookupOptions: PdfObjectLookupOptions = {},
  ): PdfIndirectObject | undefined {
    let objectNumber: number;
    let generationNumber: number;
    let options: PdfObjectLookupOptions;

    if (typeof objectNumberOrReference === "object") {
      if (!isPdfReference(objectNumberOrReference)) {
        throw new PdfParseError(
          "Invalid PDF reference supplied for object lookup.",
        );
      }

      objectNumber =
        objectNumberOrReference.objectNumber;

      generationNumber =
        objectNumberOrReference.generationNumber;

      options =
        typeof generationNumberOrOptions === "object"
          ? generationNumberOrOptions
          : {};
    } else {
      objectNumber = objectNumberOrReference;

      generationNumber =
        typeof generationNumberOrOptions === "number"
          ? generationNumberOrOptions
          : 0;

      options = lookupOptions;
    }

    this.validateObjectId(
      objectNumber,
      generationNumber,
    );

    if (
      options.expectedGeneration !== undefined &&
      (
        !Number.isSafeInteger(options.expectedGeneration) ||
        options.expectedGeneration < 0 ||
        options.expectedGeneration > 65535
      )
    ) {
      throw new PdfParseError(
        "Invalid expected PDF object generation.",
      );
    }

    if (
      options.expectedGeneration !== undefined &&
      options.expectedGeneration !== generationNumber
    ) {
      throw new PdfParseError(
        "PDF object generation does not match the expected generation.",
        {
          objectNumber,
          details: {
            actualGeneration: generationNumber,
            expectedGeneration: options.expectedGeneration,
          },
        },
      );
    }

    const key = this.objectKey(
      objectNumber,
      generationNumber,
    );

    const object = this.document.objects.get(key);

    if (!object && options.required) {
      throw new PdfParseError(
        `PDF object ${objectNumber} ${generationNumber} was not found.`,
        {
          objectNumber,
          details: { generationNumber },
        },
      );
    }

    if (object) {
      if (
        object.id.objectNumber !== objectNumber ||
        object.id.generationNumber !== generationNumber
      ) {
        throw new PdfParseError(
          "PDF object identifier does not match its lookup key.",
          {
            objectNumber,
            details: { generationNumber },
          },
        );
      }
    }

    return object;
  }

  // ====================================================
  // COMPATIBLE OBJECT ACCESS
  // ====================================================

  getObject(
    reference: PdfReference,
  ): PdfIndirectObject | undefined;

  getObject(
    objectNumber: number,
    generationNumber?: number,
  ): PdfValue | undefined;

  getObject(
    referenceOrObjectNumber: PdfReference | number,
    generationNumber = 0,
  ): PdfIndirectObject | PdfValue | undefined {
    if (typeof referenceOrObjectNumber === "object") {
      return this.getIndirectObject(
        referenceOrObjectNumber,
      );
    }

    return this.getIndirectObject(
      referenceOrObjectNumber,
      generationNumber,
    )?.value;
  }

  hasObject(
    objectNumber: number,
    generationNumber = 0,
  ): boolean {
    return (
      this.getIndirectObject(
        objectNumber,
        generationNumber,
      ) !== undefined
    );
  }

  // ====================================================
  // RESOLUTION CONTEXT
  // ====================================================

  private createResolveContext(): ResolveContext {
    return {
      visitedReferences: new Set<string>(),
      resolvedCount: 0,
    };
  }

  private countResolution(
    context: ResolveContext,
  ): void {
    context.resolvedCount++;
    this.resolvedCount++;

    if (context.resolvedCount > this.maxObjects) {
      throw new DocumentResourceLimitError(
        "PDF object resolution operations",
        this.maxObjects,
        context.resolvedCount,
      );
    }
  }

  // ====================================================
  // FULL REFERENCE RESOLUTION
  // ====================================================

  /**
   * Fully resolves references recursively.
   *
   * References inside arrays and dictionaries are also
   * resolved. Use resolvePreservingReferences() when
   * indirect references must remain intact.
   */

  resolve(value: PdfValue): PdfValue {
    return this.resolveInternal(
      value,
      this.createResolveContext(),
      0,
    );
  }

  resolveReference(
    reference: PdfReference,
  ): PdfValue {
    if (!isPdfReference(reference)) {
      throw new PdfParseError(
        "Invalid PDF reference supplied for resolution.",
      );
    }

    return this.resolveInternal(
      reference,
      this.createResolveContext(),
      0,
    );
  }

  private resolveInternal(
    value: PdfValue,
    context: ResolveContext,
    depth: number,
  ): PdfValue {
    this.checkDepth(depth);

    // Indirect reference

    if (isPdfReference(value)) {
      this.validateObjectId(
        value.objectNumber,
        value.generationNumber,
      );

      const key = this.objectKey(
        value.objectNumber,
        value.generationNumber,
      );

      if (context.visitedReferences.has(key)) {
        throw new PdfParseError(
          "Circular PDF indirect reference detected.",
          {
            objectNumber: value.objectNumber,
            details: {
              generationNumber: value.generationNumber,
            },
          },
        );
      }

      const object = this.getIndirectObject(
        value,
        { required: true },
      );

      if (!object) {
        throw new PdfParseError(
          "Unable to resolve PDF indirect reference.",
          {
            objectNumber: value.objectNumber,
          },
        );
      }

      this.countResolution(context);
      context.visitedReferences.add(key);

      try {
        return this.resolveInternal(
          object.value,
          context,
          depth + 1,
        );
      } finally {
        context.visitedReferences.delete(key);
      }
    }

    // Array

    if (isPdfArray(value)) {
      return {
        type: "array",
        items: value.items.map((item) =>
          this.resolveInternal(
            item,
            context,
            depth + 1,
          ),
        ),
      };
    }

    // Dictionary

    if (isPdfDictionary(value)) {
      const entries = new Map<string, PdfValue>();

      for (const [key, item] of value.entries) {
        entries.set(
          key,
          this.resolveInternal(
            item,
            context,
            depth + 1,
          ),
        );
      }

      return {
        type: "dictionary",
        entries,
      };
    }

    return value;
  }

  // ====================================================
  // REFERENCE-PRESERVING RESOLUTION
  // ====================================================

  /**
   * Recursively clones direct arrays and dictionaries,
   * but does not dereference indirect references.
   *
   * Use this for structures such as:
   * - Catalog dictionaries
   * - Page dictionaries
   * - Resource dictionaries
   * - Contents arrays
   */

  resolvePreservingReferences(
    value: PdfValue,
  ): PdfValue {
    return this.resolvePreservingReferencesInternal(
      value,
      0,
    );
  }

  private resolvePreservingReferencesInternal(
    value: PdfValue,
    depth: number,
  ): PdfValue {
    this.checkDepth(depth);

    // Keep indirect references untouched.

    if (isPdfReference(value)) {
      return value;
    }

    if (isPdfArray(value)) {
      return {
        type: "array",
        items: value.items.map((item) =>
          this.resolvePreservingReferencesInternal(
            item,
            depth + 1,
          ),
        ),
      };
    }

    if (isPdfDictionary(value)) {
      const entries = new Map<string, PdfValue>();

      for (const [key, item] of value.entries) {
        entries.set(
          key,
          this.resolvePreservingReferencesInternal(
            item,
            depth + 1,
          ),
        );
      }

      return {
        type: "dictionary",
        entries,
      };
    }

    return value;
  }

  /**
   * Dereferences only the outer reference chain.
   *
   * Nested references inside the resulting dictionary
   * or array remain references.
   */

  resolveTopLevelReference(
    value: PdfValue,
  ): PdfValue {
    let current = value;

    const visited = new Set<string>();
    const context = this.createResolveContext();

    let depth = 0;

    while (isPdfReference(current)) {
      this.checkDepth(depth);

      this.validateObjectId(
        current.objectNumber,
        current.generationNumber,
      );

      const key = this.objectKey(
        current.objectNumber,
        current.generationNumber,
      );

      if (visited.has(key)) {
        throw new PdfParseError(
          "Circular top-level PDF reference detected.",
          {
            objectNumber: current.objectNumber,
            details: {
              generationNumber: current.generationNumber,
            },
          },
        );
      }

      visited.add(key);

      const object = this.getIndirectObject(
        current,
        { required: true },
      );

      if (!object) {
        throw new PdfParseError(
          "Unable to resolve top-level PDF reference.",
          {
            objectNumber: current.objectNumber,
          },
        );
      }

      this.countResolution(context);

      current = object.value;
      depth++;
    }

    return this.resolvePreservingReferences(current);
  }

  // ====================================================
  // DICTIONARY HELPERS
  // ====================================================

  /**
   * Existing behavior retained:
   * resolve=true performs full recursive resolution.
   */

  getDictionary(
    value: PdfValue | undefined,
    resolve = true,
  ): PdfDictionary {
    if (value === undefined) {
      throw new PdfParseError(
        "Expected a PDF dictionary but received undefined.",
      );
    }

    const resolved = resolve
      ? this.resolve(value)
      : value;

    if (!isPdfDictionary(resolved)) {
      throw new PdfParseError(
        "Expected a PDF dictionary.",
      );
    }

    return resolved;
  }

  /**
   * Resolves the outer reference, preserving nested refs.
   */

  getDictionaryPreservingReferences(
    value: PdfValue | undefined,
  ): PdfDictionary {
    if (value === undefined) {
      throw new PdfParseError(
        "Expected a PDF dictionary but received undefined.",
      );
    }

    const resolved =
      this.resolveTopLevelReference(value);

    if (!isPdfDictionary(resolved)) {
      throw new PdfParseError(
        "Expected a PDF dictionary.",
      );
    }

    return resolved;
  }

  getDictionaryValue(
    dictionary: PdfDictionary,
    key: string,
    resolve = true,
  ): PdfValue | undefined {
    this.validateDictionary(dictionary);

    if (!key || typeof key !== "string") {
      throw new PdfParseError(
        "Invalid PDF dictionary key.",
      );
    }

    const value = dictionary.entries.get(key);

    if (value === undefined) {
      return undefined;
    }

    return resolve
      ? this.resolve(value)
      : value;
  }

  /**
   * Returns a dictionary entry without dereferencing
   * indirect references inside that entry.
   */

  getDictionaryValuePreservingReferences(
    dictionary: PdfDictionary,
    key: string,
  ): PdfValue | undefined {
    this.validateDictionary(dictionary);

    if (!key || typeof key !== "string") {
      throw new PdfParseError(
        "Invalid PDF dictionary key.",
      );
    }

    const value = dictionary.entries.get(key);

    if (value === undefined) {
      return undefined;
    }

    return this.resolvePreservingReferences(value);
  }

  requireDictionaryValue(
    dictionary: PdfDictionary,
    key: string,
  ): PdfValue {
    const value = this.getDictionaryValue(
      dictionary,
      key,
    );

    if (value === undefined) {
      throw new PdfParseError(
        `Required PDF dictionary entry /${key} is missing.`,
      );
    }

    return value;
  }

  // ====================================================
  // TYPED DICTIONARY ACCESSORS
  // ====================================================

  getNumber(
    dictionary: PdfDictionary,
    key: string,
    defaultValue?: number,
  ): number | undefined {
    const value = this.getDictionaryValue(
      dictionary,
      key,
    );

    if (value === undefined) {
      return defaultValue;
    }

    const number = readNumberValue(value);

    if (number === undefined) {
      throw new PdfParseError(
        `PDF dictionary entry /${key} must be a number.`,
      );
    }

    return number;
  }

  getBoolean(
    dictionary: PdfDictionary,
    key: string,
    defaultValue?: boolean,
  ): boolean | undefined {
    const value = this.getDictionaryValue(
      dictionary,
      key,
    );

    if (value === undefined) {
      return defaultValue;
    }

    const boolean = readBooleanValue(value);

    if (boolean === undefined) {
      throw new PdfParseError(
        `PDF dictionary entry /${key} must be a boolean.`,
      );
    }

    return boolean;
  }

  getName(
    dictionary: PdfDictionary,
    key: string,
    defaultValue?: string,
  ): string | undefined {
    const value = this.getDictionaryValue(
      dictionary,
      key,
    );

    if (value === undefined) {
      return defaultValue;
    }

    if (!isPdfName(value)) {
      throw new PdfParseError(
        `PDF dictionary entry /${key} must be a name.`,
      );
    }

    return value.value;
  }

  getString(
    dictionary: PdfDictionary,
    key: string,
  ): PdfString | undefined {
    const value = this.getDictionaryValue(
      dictionary,
      key,
    );

    if (value === undefined) {
      return undefined;
    }

    if (!isPdfString(value)) {
      throw new PdfParseError(
        `PDF dictionary entry /${key} must be a string.`,
      );
    }

    return value;
  }

  getArray(
    dictionary: PdfDictionary,
    key: string,
  ): PdfValue[] | undefined {
    const value = this.getDictionaryValue(
      dictionary,
      key,
    );

    if (value === undefined) {
      return undefined;
    }

    if (!isPdfArray(value)) {
      throw new PdfParseError(
        `PDF dictionary entry /${key} must be an array.`,
      );
    }

    return value.items;
  }

  getNameOrString(
    dictionary: PdfDictionary,
    key: string,
  ): string | Uint8Array | undefined {
    const value = this.getDictionaryValue(
      dictionary,
      key,
    );

    if (value === undefined) {
      return undefined;
    }

    if (isPdfName(value)) {
      return value.value;
    }

    if (isPdfString(value)) {
      return value.value;
    }

    throw new PdfParseError(
      `PDF dictionary entry /${key} must be a name or string.`,
    );
  }

  // ====================================================
  // STREAM HELPERS
  // ====================================================

  getStream(
    objectNumber: number,
    generationNumber = 0,
  ): PdfStream | undefined {
    const object = this.getIndirectObject(
      objectNumber,
      generationNumber,
    );

    return object?.stream;
  }

  getStreamByReference(
    reference: PdfReference,
  ): PdfStream | undefined {
    const object = this.getIndirectObject(
      reference,
    );

    return object?.stream;
  }

  getStreamLength(
    stream: PdfStream,
  ): number {
    if (!isPdfStream(stream)) {
      throw new PdfParseError(
        "Invalid PDF stream supplied for length resolution.",
      );
    }

    const value =
      stream.dictionary.entries.get("Length");

    if (value === undefined) {
      throw new PdfParseError(
        "PDF stream dictionary has no /Length entry.",
      );
    }

    const resolved = this.resolve(value);
    const length = readNumberValue(resolved);

    if (
      length === undefined ||
      !Number.isSafeInteger(length) ||
      length < 0
    ) {
      throw new PdfParseError(
        "PDF stream length did not resolve to a valid non-negative integer.",
      );
    }

    this.validateStreamLength(length);

    return length;
  }

  // ====================================================
  // TRAILER HELPERS
  // ====================================================

  /**
   * Existing full-resolution behavior retained.
   */

  getRootDictionary(): PdfDictionary {
    const root = this.document.trailer.root;

    if (!root) {
      throw new PdfParseError(
        "PDF trailer does not contain a valid /Root reference.",
      );
    }

    const value = this.resolve(root);

    if (!isPdfDictionary(value)) {
      throw new PdfParseError(
        "PDF catalog /Root object is not a dictionary.",
      );
    }

    return value;
  }

  /**
   * Root dictionary with nested references preserved.
   *
   * Prefer this method when parsing the Catalog.
   */

  getRootDictionaryPreservingReferences(): PdfDictionary {
    const root = this.document.trailer.root;

    if (!root || !isPdfReference(root)) {
      throw new PdfParseError(
        "PDF trailer does not contain a valid /Root reference.",
      );
    }

    return this.getDictionaryPreservingReferences(root);
  }

  // ====================================================
  // VALIDATION
  // ====================================================

  private validateObjectId(
    objectNumber: number,
    generationNumber: number,
  ): void {
    if (
      !Number.isSafeInteger(objectNumber) ||
      objectNumber <= 0 ||
      !Number.isSafeInteger(generationNumber) ||
      generationNumber < 0 ||
      generationNumber > 65535
    ) {
      throw new PdfParseError(
        "Invalid PDF object identifier.",
        {
          objectNumber,
          details: { generationNumber },
        },
      );
    }
  }

  private validateDictionary(
    dictionary: PdfDictionary,
  ): void {
    if (!isPdfDictionary(dictionary)) {
      throw new PdfParseError(
        "Invalid PDF dictionary supplied to object resolver.",
      );
    }
  }

  private validateStreamLength(
    length: number,
  ): void {
    if (
      !Number.isSafeInteger(length) ||
      length < 0
    ) {
      throw new PdfParseError(
        "Invalid PDF stream length.",
      );
    }
  }

  private checkDepth(depth: number): void {
    if (depth > this.maxDepth) {
      throw new DocumentResourceLimitError(
        "PDF reference nesting depth",
        this.maxDepth,
        depth,
      );
    }
  }

  private objectKey(
    objectNumber: number,
    generationNumber: number,
  ): string {
    return `${objectNumber}:${generationNumber}`;
  }

  // ====================================================
  // DIAGNOSTICS
  // ====================================================

  getResolutionCount(): number {
    return this.resolvedCount;
  }

  resetResolutionCount(): void {
    this.resolvedCount = 0;
  }
}

// ======================================================
// CONVENIENCE FUNCTIONS
// ======================================================

export function createPdfObjectResolver(
  document: PdfDocument,
  options?: PdfObjectResolverOptions,
): PdfObjectResolver {
  return new PdfObjectResolver(
    document,
    options,
  );
}

export function resolvePdfReference(
  document: PdfDocument,
  reference: PdfReference,
): PdfValue {
  const resolver = new PdfObjectResolver(document);

  return resolver.resolveReference(reference);
}

export function getPdfObject(
  document: PdfDocument,
  objectNumber: number,
  generationNumber = 0,
): PdfIndirectObject | undefined {
  const resolver = new PdfObjectResolver(document);

  return resolver.getIndirectObject(
    objectNumber,
    generationNumber,
  );
}
