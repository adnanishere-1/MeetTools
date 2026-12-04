
/**
 * MeetTools Document Engine
 * PDF Resources Parser
 *
 * Responsibilities:
 * - Parse page resource dictionaries.
 * - Preserve indirect resource references.
 * - Parse fonts, XObjects and color spaces.
 * - Parse patterns, shadings and graphics states.
 * - Resolve resource metadata safely.
 * - Enforce resource and nesting limits.
 *
 * No third-party PDF library is used.
 */

import {
  MAX_PDF_OBJECTS,
  MAX_PDF_NESTING_DEPTH,
} from "../shared/limits.js";

import {
  PdfParseError,
  DocumentResourceLimitError,
} from "../shared/errors.js";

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

export type PdfResourceCategory =
  | "Font"
  | "XObject"
  | "ColorSpace"
  | "Pattern"
  | "Shading"
  | "ExtGState"
  | "Properties";

export interface PdfResourceEntry {
  name: string;

  reference?: PdfReference;

  object?: PdfIndirectObject;

  dictionary?: PdfDictionary;

  value: PdfValue;
}

export interface PdfFontResource {
  name: string;
  entry: PdfResourceEntry;
  subtype?: string;
  baseFont?: string;
}

export interface PdfXObjectResource {
  name: string;
  entry: PdfResourceEntry;

  subtype?: string;

  width?: number;
  height?: number;

  bitsPerComponent?: number;

  colorSpace?: PdfValue;

  filters: string[];

  isImage: boolean;
  isForm: boolean;
}

export interface PdfColorSpaceResource {
  name: string;
  entry: PdfResourceEntry;
  colorSpaceType?: string;
}

export interface PdfResourceCollection {
  fonts: Map<string, PdfFontResource>;

  xObjects: Map<string, PdfXObjectResource>;

  colorSpaces: Map<string, PdfColorSpaceResource>;

  patterns: Map<string, PdfResourceEntry>;

  shadings: Map<string, PdfResourceEntry>;

  graphicsStates: Map<string, PdfResourceEntry>;

  properties: Map<string, PdfResourceEntry>;

  procSets: string[];

  resourceCount: number;
}

export interface PdfResourceOptions {
  maxResources?: number;

  maxNestingDepth?: number;

  strict?: boolean;
}

export interface PdfResourceResolver {
  resolve(value: PdfValue): PdfValue;

  getObject(
    reference: PdfReference,
  ): PdfIndirectObject | undefined;
}

// ======================================================
// INTERNAL TYPES
// ======================================================

interface ResolveContext {
  activeReferences: Set<string>;
}

// ======================================================
// CONSTANTS
// ======================================================

const DEFAULT_MAX_RESOURCES = MAX_PDF_OBJECTS;

const DEFAULT_MAX_NESTING_DEPTH =
  MAX_PDF_NESTING_DEPTH;

// ======================================================
// DICTIONARY HELPERS
// ======================================================

function getDictionaryValue(
  dictionary: PdfDictionary,
  key: string,
): PdfValue | undefined {
  return dictionary.entries.get(key);
}

// ======================================================
// NAME HELPER
// ======================================================

function getName(
  value: PdfValue | undefined,
): string | undefined {
  if (value === undefined) {
    return undefined;
  }

  return isPdfName(value)
    ? value.value
    : undefined;
}

// ======================================================
// NUMBER HELPER
// ======================================================

function getNumber(
  value: PdfValue | undefined,
): number | undefined {
  if (
    typeof value === "number" &&
    Number.isFinite(value)
  ) {
    return value;
  }

  if (
    isPdfNumber(value) &&
    Number.isFinite(value.value)
  ) {
    return value.value;
  }

  return undefined;
}

// ======================================================
// REFERENCE HELPERS
// ======================================================

function getReference(
  value: PdfValue,
): PdfReference | undefined {
  return isPdfReference(value)
    ? value
    : undefined;
}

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
      "Invalid PDF resource reference.",
      {
        objectNumber: reference.objectNumber,
        details: {
          generationNumber:
            reference.generationNumber,
        },
      },
    );
  }
}

// ======================================================
// EMPTY COLLECTION
// ======================================================

function createEmptyCollection(): PdfResourceCollection {
  return {
    fonts: new Map(),

    xObjects: new Map(),

    colorSpaces: new Map(),

    patterns: new Map(),

    shadings: new Map(),

    graphicsStates: new Map(),

    properties: new Map(),

    procSets: [],

    resourceCount: 0,
  };
}

// ======================================================
// RESOURCE PARSER
// ======================================================

export class PdfResourcesParser {
  private readonly resolver: PdfResourceResolver;

  private readonly options: Required<PdfResourceOptions>;

  private processedResources = 0;

  constructor(
    resolver: PdfResourceResolver,
    options: PdfResourceOptions = {},
  ) {
    this.resolver = resolver;

    this.options = {
      maxResources:
        options.maxResources ??
        DEFAULT_MAX_RESOURCES,

      maxNestingDepth:
        options.maxNestingDepth ??
        DEFAULT_MAX_NESTING_DEPTH,

      strict:
        options.strict ?? true,
    };

    this.validateOptions();
  }

  // ====================================================
  // PUBLIC API
  // ====================================================

  parse(
    value: PdfValue,
  ): PdfResourceCollection {
    this.processedResources = 0;

    const resourcesDictionary =
      this.resolveDictionary(
        value,
        "Resources",
      );

    const result = createEmptyCollection();

    // -----------------------------------------------
    // Fonts
    // -----------------------------------------------

    this.parseCategory(
      resourcesDictionary,
      "Font",
      result.fonts,
      (name, entry) =>
        this.parseFont(name, entry),
    );

    // -----------------------------------------------
    // XObjects
    // -----------------------------------------------

    this.parseCategory(
      resourcesDictionary,
      "XObject",
      result.xObjects,
      (name, entry) =>
        this.parseXObject(name, entry),
    );

    // -----------------------------------------------
    // Color spaces
    // -----------------------------------------------

    this.parseCategory(
      resourcesDictionary,
      "ColorSpace",
      result.colorSpaces,
      (name, entry) =>
        this.parseColorSpace(name, entry),
    );

    // -----------------------------------------------
    // Patterns
    // -----------------------------------------------

    this.parseCategory(
      resourcesDictionary,
      "Pattern",
      result.patterns,
      (_name, entry) => entry,
    );

    // -----------------------------------------------
    // Shadings
    // -----------------------------------------------

    this.parseCategory(
      resourcesDictionary,
      "Shading",
      result.shadings,
      (_name, entry) => entry,
    );

    // -----------------------------------------------
    // Graphics states
    // -----------------------------------------------

    this.parseCategory(
      resourcesDictionary,
      "ExtGState",
      result.graphicsStates,
      (_name, entry) => entry,
    );

    // -----------------------------------------------
    // Properties
    // -----------------------------------------------

    this.parseCategory(
      resourcesDictionary,
      "Properties",
      result.properties,
      (_name, entry) => entry,
    );

    // -----------------------------------------------
    // ProcSet
    // -----------------------------------------------

    result.procSets = this.parseProcSet(
      resourcesDictionary,
    );

    result.resourceCount =
      this.processedResources;

    return result;
  }

  // ====================================================
  // OPTIONS VALIDATION
  // ====================================================

  private validateOptions(): void {
    if (
      !Number.isSafeInteger(
        this.options.maxResources,
      ) ||
      this.options.maxResources < 1
    ) {
      throw new PdfParseError(
        "Invalid PDF maximum resource count.",
      );
    }

    if (
      !Number.isSafeInteger(
        this.options.maxNestingDepth,
      ) ||
      this.options.maxNestingDepth < 1
    ) {
      throw new PdfParseError(
        "Invalid PDF resource nesting depth.",
      );
    }
  }

  // ====================================================
  // RESOLVE A SINGLE REFERENCE
  // ====================================================

  private resolveReference(
    reference: PdfReference,
    depth: number,
    context: ResolveContext,
  ): PdfValue {
    validateReference(reference);

    if (
      depth > this.options.maxNestingDepth
    ) {
      throw new DocumentResourceLimitError(
        "PDF resource nesting depth",
        this.options.maxNestingDepth,
        depth,
      );
    }

    const key = getReferenceKey(reference);

    if (context.activeReferences.has(key)) {
      throw new PdfParseError(
        "Circular reference detected while resolving PDF resources.",
        {
          objectNumber: reference.objectNumber,
        },
      );
    }

    const object = this.resolver.getObject(reference);

    if (!object) {
      throw new PdfParseError(
        `Missing PDF resource object ${reference.objectNumber} ${reference.generationNumber} R`,
        {
          objectNumber: reference.objectNumber,
        },
      );
    }

    context.activeReferences.add(key);

    try {
      return this.resolveValue(
        object.value,
        depth + 1,
        context,
      );
    } finally {
      context.activeReferences.delete(key);
    }
  }

  // ====================================================
  // RESOLVE PDF VALUES
  // ====================================================

  private resolveValue(
    value: PdfValue,
    depth = 0,
    context: ResolveContext = {
      activeReferences: new Set<string>(),
    },
  ): PdfValue {
    if (
      depth > this.options.maxNestingDepth
    ) {
      throw new DocumentResourceLimitError(
        "PDF resource nesting depth",
        this.options.maxNestingDepth,
        depth,
      );
    }

    // -----------------------------------------------
    // Indirect references
    // -----------------------------------------------

    if (isPdfReference(value)) {
      return this.resolveReference(
        value,
        depth,
        context,
      );
    }

    // -----------------------------------------------
    // Arrays
    // -----------------------------------------------

    if (isPdfArray(value)) {
      const items: PdfValue[] = [];

      for (const item of value.items) {
        items.push(
          this.resolveValue(
            item,
            depth + 1,
            context,
          ),
        );
      }

      return {
        type: "array",
        items,
      };
    }

    // -----------------------------------------------
    // Dictionaries
    // -----------------------------------------------

    if (isPdfDictionary(value)) {
      const entries = new Map<string, PdfValue>();

      for (const [key, item] of value.entries) {
        entries.set(
          key,
          this.resolveValue(
            item,
            depth + 1,
            context,
          ),
        );
      }

      return {
        type: "dictionary",
        entries,
      };
    }

    // -----------------------------------------------
    // Primitive values
    // -----------------------------------------------

    return value;
  }

  // ====================================================
  // RESOLVE DICTIONARY
  // ====================================================

  private resolveDictionary(
    value: PdfValue,
    label: string,
  ): PdfDictionary {
    const resolved = this.resolveValue(value);

    if (!isPdfDictionary(resolved)) {
      throw new PdfParseError(
        `PDF ${label} must resolve to a dictionary.`,
      );
    }

    return resolved;
  }

  // ====================================================
  // PRESERVE RESOURCE ENTRY
  // ====================================================

  private resolveResourceEntry(
    name: string,
    value: PdfValue,
  ): PdfResourceEntry {
    // Preserve the original indirect reference.
    const reference = getReference(value);

    let object: PdfIndirectObject | undefined;

    let resolvedValue = value;

    if (reference) {
      validateReference(reference);

      object = this.resolver.getObject(reference);

      if (!object) {
        throw new PdfParseError(
          `Missing PDF resource "${name}" object.`,
          {
            objectNumber: reference.objectNumber,
          },
        );
      }

      resolvedValue = object.value;
    }

    // Resolve metadata for the resource, but keep
    // the original object and reference separately.
    const resolved = this.resolveValue(
      resolvedValue,
    );

    return {
      name,

      ...(reference ? { reference } : {}),

      ...(object ? { object } : {}),

      ...(isPdfDictionary(resolved)
        ? { dictionary: resolved }
        : {}),

      value: resolved,
    };
  }

  // ====================================================
  // RESOURCE CATEGORIES
  // ====================================================

  private parseCategory<T>(
    resources: PdfDictionary,
    category: PdfResourceCategory,
    target: Map<string, T>,
    transform: (
      name: string,
      entry: PdfResourceEntry,
    ) => T,
  ): void {
    const categoryValue =
      getDictionaryValue(
        resources,
        category,
      );

    if (categoryValue === undefined) {
      return;
    }

    // Resolve only the category dictionary.
    // Individual entries remain indirect references.
    const categoryDictionary =
      this.resolveDictionary(
        categoryValue,
        category,
      );

    for (
      const [name, value]
      of categoryDictionary.entries
    ) {
      this.processedResources++;

      if (
        this.processedResources >
        this.options.maxResources
      ) {
        throw new DocumentResourceLimitError(
          "PDF resources",
          this.options.maxResources,
          this.processedResources,
        );
      }

      try {
        const entry =
          this.resolveResourceEntry(
            name,
            value,
          );

        const parsed = transform(
          name,
          entry,
        );

        target.set(name, parsed);
      } catch (error) {
        if (this.options.strict) {
          throw error;
        }

        // Recovery mode:
        // Skip invalid resource entries.
      }
    }
  }

  // ====================================================
  // FONT RESOURCES
  // ====================================================

  private parseFont(
    name: string,
    entry: PdfResourceEntry,
  ): PdfFontResource {
    const dictionary = entry.dictionary;

    const subtype = dictionary
      ? getName(
          getDictionaryValue(
            dictionary,
            "Subtype",
          ),
        )
      : undefined;

    const baseFont = dictionary
      ? getName(
          getDictionaryValue(
            dictionary,
            "BaseFont",
          ),
        )
      : undefined;

    return {
      name,
      entry,

      ...(subtype ? { subtype } : {}),

      ...(baseFont ? { baseFont } : {}),
    };
  }

  // ====================================================
  // XOBJECT RESOURCES
  // ====================================================

  private parseXObject(
    name: string,
    entry: PdfResourceEntry,
  ): PdfXObjectResource {
    const dictionary = entry.dictionary;

    if (!dictionary) {
      if (this.options.strict) {
        throw new PdfParseError(
          `PDF XObject "${name}" must resolve to a dictionary.`,
        );
      }

      return {
        name,
        entry,
        filters: [],
        isImage: false,
        isForm: false,
      };
    }

    const subtype = getName(
      getDictionaryValue(
        dictionary,
        "Subtype",
      ),
    );

    const width = getNumber(
      getDictionaryValue(
        dictionary,
        "Width",
      ),
    );

    const height = getNumber(
      getDictionaryValue(
        dictionary,
        "Height",
      ),
    );

    const bitsPerComponent = getNumber(
      getDictionaryValue(
        dictionary,
        "BitsPerComponent",
      ),
    );

    const colorSpace =
      getDictionaryValue(
        dictionary,
        "ColorSpace",
      );

    const filters = this.getFilters(
      getDictionaryValue(
        dictionary,
        "Filter",
      ),
    );

    const isImage = subtype === "Image";

    const isForm = subtype === "Form";

    if (
      this.options.strict &&
      subtype !== "Image" &&
      subtype !== "Form"
    ) {
      throw new PdfParseError(
        `Unsupported PDF XObject subtype "${subtype ?? "missing"}".`,
      );
    }

    if (
      isImage &&
      (
        width === undefined ||
        height === undefined ||
        !Number.isInteger(width) ||
        !Number.isInteger(height) ||
        width <= 0 ||
        height <= 0
      )
    ) {
      throw new PdfParseError(
        `PDF image XObject "${name}" has invalid dimensions.`,
      );
    }

    if (
      bitsPerComponent !== undefined &&
      (
        !Number.isInteger(bitsPerComponent) ||
        bitsPerComponent <= 0
      )
    ) {
      throw new PdfParseError(
        `PDF XObject "${name}" has invalid BitsPerComponent.`,
      );
    }

    return {
      name,
      entry,

      ...(subtype ? { subtype } : {}),

      ...(width !== undefined ? { width } : {}),

      ...(height !== undefined ? { height } : {}),

      ...(bitsPerComponent !== undefined
        ? { bitsPerComponent }
        : {}),

      ...(colorSpace !== undefined
        ? { colorSpace }
        : {}),

      filters,

      isImage,
      isForm,
    };
  }

  // ====================================================
  // FILTERS
  // ====================================================

  private getFilters(
    value: PdfValue | undefined,
  ): string[] {
    if (value === undefined) {
      return [];
    }

    const resolved = this.resolveValue(value);

    if (isPdfName(resolved)) {
      return [resolved.value];
    }

    if (isPdfArray(resolved)) {
      const filters: string[] = [];

      for (const item of resolved.items) {
        if (!isPdfName(item)) {
          if (this.options.strict) {
            throw new PdfParseError(
              "PDF XObject Filter array contains a non-name value.",
            );
          }

          continue;
        }

        filters.push(item.value);
      }

      return filters;
    }

    if (this.options.strict) {
      throw new PdfParseError(
        "PDF XObject Filter must be a name or array.",
      );
    }

    return [];
  }

  // ====================================================
  // COLOR SPACES
  // ====================================================

  private parseColorSpace(
    name: string,
    entry: PdfResourceEntry,
  ): PdfColorSpaceResource {
    const resolved = this.resolveValue(
      entry.value,
    );

    let colorSpaceType: string | undefined;

    if (isPdfName(resolved)) {
      colorSpaceType = resolved.value;
    } else if (isPdfArray(resolved)) {
      const first = resolved.items[0];

      if (first && isPdfName(first)) {
        colorSpaceType = first.value;
      }
    }

    if (
      this.options.strict &&
      !colorSpaceType
    ) {
      throw new PdfParseError(
        `PDF ColorSpace resource "${name}" has an invalid definition.`,
      );
    }

    return {
      name,
      entry,

      ...(colorSpaceType
        ? { colorSpaceType }
        : {}),
    };
  }

  // ====================================================
  // PROCSET
  // ====================================================

  private parseProcSet(
    resources: PdfDictionary,
  ): string[] {
    const value = getDictionaryValue(
      resources,
      "ProcSet",
    );

    if (value === undefined) {
      return [];
    }

    const resolved = this.resolveValue(value);

    if (!isPdfArray(resolved)) {
      if (this.options.strict) {
        throw new PdfParseError(
          "PDF ProcSet must be an array.",
        );
      }

      return [];
    }

    const result: string[] = [];

    for (const item of resolved.items) {
      if (isPdfName(item)) {
        result.push(item.value);
        continue;
      }

      if (this.options.strict) {
        throw new PdfParseError(
          "PDF ProcSet contains an invalid value.",
        );
      }
    }

    return result;
  }
}

// ======================================================
// CONVENIENCE API
// ======================================================

export function parsePdfResources(
  value: PdfValue,
  resolver: PdfResourceResolver,
  options: PdfResourceOptions = {},
): PdfResourceCollection {
  const parser = new PdfResourcesParser(
    resolver,
    options,
  );

  return parser.parse(value);
}
