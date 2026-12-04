
import {
  MAX_PDF_OBJECTS,
  MAX_PDF_NESTING_DEPTH,
} from "../shared/limits.js";

import {
  PdfParseError,
  DocumentResourceLimitError,
  UnsupportedPdfFeatureError,
} from "../shared/errors.js";

import {
  isPdfArray,
  isPdfDictionary,
  isPdfName,
  isPdfReference,
  isPdfString,
} from "./pdfObjects.js";

import type {
  PdfDictionary,
  PdfIndirectObject,
  PdfName,
  PdfReference,
  PdfValue,
} from "../shared/types.js";

// =====================================
// Types
// =====================================

export type PdfFontSubtype =
  | "Type1"
  | "MMType1"
  | "TrueType"
  | "Type0"
  | "Type3"
  | "CIDFontType0"
  | "CIDFontType2"
  | "Unknown";

export type PdfFontFileType =
  | "FontFile"
  | "FontFile2"
  | "FontFile3";

export interface PdfFontWidths {
  firstChar?: number;
  lastChar?: number;
  widths: number[];
  missingWidth?: number;
  defaultWidth?: number;
}

export interface PdfFontDescriptor {
  fontName?: string;
  flags?: number;
  italicAngle?: number;
  ascent?: number;
  descent?: number;
  capHeight?: number;
  stemV?: number;
  fontBBox?: number[];
  fontFileType?: PdfFontFileType;
  fontFileObject?: PdfIndirectObject;
  fontFileData?: Uint8Array;
  fontFileSubtype?: string;
}

export interface PdfFontEncoding {
  baseEncoding?: string;
  differences: Map<number, string>;
  isIdentity: boolean;
}

export interface PdfCidSystemInfo {
  registry?: string;
  ordering?: string;
  supplement?: number;
}

export interface PdfCidFontInfo {
  subtype?: string;
  baseFont?: string;
  cidSystemInfo?: PdfCidSystemInfo;
  defaultWidth?: number;
  widths: Map<number, number[]>;
  vertical: boolean;
}

export interface PdfFontInfo {
  resourceName: string;
  subtype: PdfFontSubtype;
  baseFont?: string;
  name?: string;
  encoding: PdfFontEncoding;
  widths: PdfFontWidths;
  descriptor?: PdfFontDescriptor;
  descendantFonts: PdfCidFontInfo[];
  toUnicode?: Uint8Array;
  isEmbedded: boolean;
  isComposite: boolean;
  isStandardFont: boolean;
  rawDictionary: PdfDictionary;
}

export interface PdfFontOptions {
  maxFonts?: number;
  maxNestingDepth?: number;
  maxFontFileSize?: number;
  strict?: boolean;
}

export interface PdfFontResolver {
  resolve(value: PdfValue): PdfValue;

  getObject(
    reference: PdfReference,
  ): PdfIndirectObject | undefined;
}

// =====================================
// Helpers
// =====================================

function getValue(
  dictionary: PdfDictionary,
  key: string,
): PdfValue | undefined {
  return dictionary.entries.get(key);
}

function getName(
  value: PdfValue | undefined,
): string | undefined {
  return value && isPdfName(value)
    ? value.value
    : undefined;
}

function getNumber(
  value: PdfValue | undefined,
): number | undefined {
  if (
    !value ||
    typeof value !== "object" ||
    value.type !== "number"
  ) {
    return undefined;
  }

  return Number.isFinite(value.value)
    ? value.value
    : undefined;
}

function getString(
  value: PdfValue | undefined,
): string | undefined {
  if (!value) {
    return undefined;
  }

  if (isPdfName(value)) {
    return value.value;
  }

  if (isPdfString(value)) {
    return decodePdfString(value.value);
  }

  return undefined;
}

function decodePdfString(data: Uint8Array): string {
  if (
    data.length >= 2 &&
    data[0] === 0xfe &&
    data[1] === 0xff
  ) {
    const units: number[] = [];

    for (let i = 2; i + 1 < data.length; i += 2) {
      units.push((data[i] << 8) | data[i + 1]);
    }

    return String.fromCharCode(...units);
  }

  return Buffer.from(data).toString("latin1");
}

function getArrayNumbers(
  value: PdfValue | undefined,
): number[] {
  if (!value || !isPdfArray(value)) {
    return [];
  }

  return value.items
    .map(getNumber)
    .filter((item): item is number => item !== undefined);
}

function resolveDictionary(
  value: PdfValue | undefined,
  resolver: PdfFontResolver,
): PdfDictionary | undefined {
  if (!value) {
    return undefined;
  }

  const resolved = resolver.resolve(value);

  return isPdfDictionary(resolved)
    ? resolved
    : undefined;
}

function getSubtype(
  value: string | undefined,
): PdfFontSubtype {
  switch (value) {
    case "Type1":
    case "MMType1":
    case "TrueType":
    case "Type0":
    case "Type3":
    case "CIDFontType0":
    case "CIDFontType2":
      return value;

    default:
      return "Unknown";
  }
}

function isStandardFont(baseFont?: string): boolean {
  if (!baseFont) {
    return false;
  }

  const normalized = baseFont.replace(/^[A-Z]{6}\+/, "");

  const standardFonts = new Set([
    "Courier",
    "Courier-Bold",
    "Courier-Oblique",
    "Courier-BoldOblique",
    "Helvetica",
    "Helvetica-Bold",
    "Helvetica-Oblique",
    "Helvetica-BoldOblique",
    "Times-Roman",
    "Times-Bold",
    "Times-Italic",
    "Times-BoldItalic",
    "Symbol",
    "ZapfDingbats",
  ]);

  return standardFonts.has(normalized);
}

// =====================================
// Font Parser
// =====================================

export class PdfFontsParser {
  private readonly resolver: PdfFontResolver;

  private readonly options: Required<PdfFontOptions>;

  private processedFonts = 0;

  constructor(
    resolver: PdfFontResolver,
    options: PdfFontOptions = {},
  ) {
    this.resolver = resolver;

    this.options = {
      maxFonts: options.maxFonts ?? MAX_PDF_OBJECTS,
      maxNestingDepth:
        options.maxNestingDepth ?? MAX_PDF_NESTING_DEPTH,
      maxFontFileSize:
        options.maxFontFileSize ?? 20 * 1024 * 1024,
      strict: options.strict ?? true,
    };
  }

  // -----------------------------------
  // Parse all fonts in resources
  // -----------------------------------

  parse(
    fontResources: PdfDictionary,
  ): Map<string, PdfFontInfo> {
    this.processedFonts = 0;

    const result = new Map<string, PdfFontInfo>();

    for (const [resourceName, fontValue] of fontResources.entries) {
      this.processedFonts++;

      if (this.processedFonts > this.options.maxFonts) {
        throw new DocumentResourceLimitError(
          "PDF fonts",
          this.options.maxFonts,
          this.processedFonts,
        );
      }

      try {
        const fontDictionary = this.getRequiredDictionary(
          fontValue,
          `Font ${resourceName}`,
        );

        const fontInfo = this.parseFont(
          resourceName,
          fontDictionary,
        );

        result.set(resourceName, fontInfo);
      } catch (error) {
        if (this.options.strict) {
          throw error;
        }
      }
    }

    return result;
  }

  // -----------------------------------
  // Parse individual font
  // -----------------------------------

  parseFont(
    resourceName: string,
    dictionary: PdfDictionary,
  ): PdfFontInfo {
    const subtypeName = getName(
      getValue(dictionary, "Subtype"),
    );

    const baseFont = getName(
      getValue(dictionary, "BaseFont"),
    );

    const subtype = getSubtype(subtypeName);

    const encoding = this.parseEncoding(
      getValue(dictionary, "Encoding"),
    );

    const widths = this.parseWidths(dictionary);

    const descriptor = this.parseDescriptor(
      getValue(dictionary, "FontDescriptor"),
    );

    const descendantFonts = this.parseDescendantFonts(
      getValue(dictionary, "DescendantFonts"),
    );

    const toUnicode = this.parseToUnicode(
      getValue(dictionary, "ToUnicode"),
    );

    const isEmbedded = Boolean(
      descriptor?.fontFileData ||
      descendantFonts.some((font) => font.subtype),
    );

    return {
      resourceName,
      subtype,
      baseFont,
      name: getName(getValue(dictionary, "Name")),
      encoding,
      widths,
      descriptor,
      descendantFonts,
      toUnicode,
      isEmbedded,
      isComposite: subtype === "Type0",
      isStandardFont: isStandardFont(baseFont),
      rawDictionary: dictionary,
    };
  }

  // -----------------------------------
  // Encoding
  // -----------------------------------

  private parseEncoding(
    value: PdfValue | undefined,
  ): PdfFontEncoding {
    const result: PdfFontEncoding = {
      differences: new Map(),
      isIdentity: false,
    };

    if (!value) {
      return result;
    }

    const resolved = this.resolver.resolve(value);

    if (isPdfName(resolved)) {
      result.baseEncoding = resolved.value;

      result.isIdentity =
        resolved.value === "Identity-H" ||
        resolved.value === "Identity-V";

      return result;
    }

    if (!isPdfDictionary(resolved)) {
      return result;
    }

    result.baseEncoding = getName(
      getValue(resolved, "BaseEncoding"),
    );

    const differences = getValue(
      resolved,
      "Differences",
    );

    if (!differences) {
      return result;
    }

    const resolvedDifferences =
      this.resolver.resolve(differences);

    if (!isPdfArray(resolvedDifferences)) {
      return result;
    }

    let currentCode = 0;

    for (const item of resolvedDifferences.items) {
      if (
        item &&
        typeof item === "object" &&
        item.type === "number"
      ) {
        currentCode = Math.trunc(item.value);
        continue;
      }

      if (isPdfName(item)) {
        if (currentCode < 0 || currentCode > 255) {
          throw new PdfParseError(
            "PDF font encoding code is outside the supported range",
          );
        }

        result.differences.set(
          currentCode,
          item.value,
        );

        currentCode++;
      }
    }

    return result;
  }

  // -----------------------------------
  // Character widths
  // -----------------------------------

  private parseWidths(
    dictionary: PdfDictionary,
  ): PdfFontWidths {
    const firstChar = getNumber(
      getValue(dictionary, "FirstChar"),
    );

    const lastChar = getNumber(
      getValue(dictionary, "LastChar"),
    );

    const widths = getArrayNumbers(
      getValue(dictionary, "Widths"),
    );

    const descriptor = resolveDictionary(
      getValue(dictionary, "FontDescriptor"),
      this.resolver,
    );

    const missingWidth = descriptor
      ? getNumber(
          getValue(descriptor, "MissingWidth"),
        )
      : undefined;

    return {
      firstChar,
      lastChar,
      widths,
      missingWidth,
    };
  }

  // -----------------------------------
  // Font descriptor
  // -----------------------------------

  private parseDescriptor(
    value: PdfValue | undefined,
  ): PdfFontDescriptor | undefined {
    const dictionary = resolveDictionary(
      value,
      this.resolver,
    );

    if (!dictionary) {
      return undefined;
    }

    const result: PdfFontDescriptor = {
      fontName: getName(
        getValue(dictionary, "FontName"),
      ),

      flags: getNumber(
        getValue(dictionary, "Flags"),
      ),

      italicAngle: getNumber(
        getValue(dictionary, "ItalicAngle"),
      ),

      ascent: getNumber(
        getValue(dictionary, "Ascent"),
      ),

      descent: getNumber(
        getValue(dictionary, "Descent"),
      ),

      capHeight: getNumber(
        getValue(dictionary, "CapHeight"),
      ),

      stemV: getNumber(
        getValue(dictionary, "StemV"),
      ),

      fontBBox: getArrayNumbers(
        getValue(dictionary, "FontBBox"),
      ),
    };

    const fontFileEntries: Array<{
      key: PdfFontFileType;
      type: PdfFontFileType;
    }> = [
      { key: "FontFile", type: "FontFile" },
      { key: "FontFile2", type: "FontFile2" },
      { key: "FontFile3", type: "FontFile3" },
    ];

    for (const item of fontFileEntries) {
      const fontFileValue = getValue(
        dictionary,
        item.key,
      );

      if (!fontFileValue) {
        continue;
      }

      const object = isPdfReference(fontFileValue)
        ? this.resolver.getObject(fontFileValue)
        : undefined;

      if (!object?.stream) {
        if (this.options.strict) {
          throw new PdfParseError(
            `PDF ${item.key} reference does not point to a stream`,
          );
        }

        continue;
      }

      const stream = object.stream;
      const data = stream.decodedData ?? stream.data;

      if (data.byteLength > this.options.maxFontFileSize) {
        throw new DocumentResourceLimitError(
          "Embedded PDF font size",
          this.options.maxFontFileSize,
          data.byteLength,
        );
      }

      result.fontFileType = item.type;
      result.fontFileObject = object;
      result.fontFileData = data;

      if (item.type === "FontFile3") {
        result.fontFileSubtype = getName(
          getValue(stream.dictionary, "Subtype"),
        );
      }

      break;
    }

    return result;
  }

  // -----------------------------------
  // Composite / CID fonts
  // -----------------------------------

  private parseDescendantFonts(
    value: PdfValue | undefined,
  ): PdfCidFontInfo[] {
    if (!value) {
      return [];
    }

    const resolved = this.resolver.resolve(value);

    if (!isPdfArray(resolved)) {
      throw new PdfParseError(
        "PDF DescendantFonts must be an array",
      );
    }

    return resolved.items.map((item) => {
      const dictionary = this.getRequiredDictionary(
        item,
        "Descendant font",
      );

      const systemInfo = resolveDictionary(
        getValue(dictionary, "CIDSystemInfo"),
        this.resolver,
      );

      const cidSystemInfo = systemInfo
        ? {
            registry: getString(
              getValue(systemInfo, "Registry"),
            ),

            ordering: getString(
              getValue(systemInfo, "Ordering"),
            ),

            supplement: getNumber(
              getValue(systemInfo, "Supplement"),
            ),
          }
        : undefined;

      return {
        subtype: getName(
          getValue(dictionary, "Subtype"),
        ),

        baseFont: getName(
          getValue(dictionary, "BaseFont"),
        ),

        cidSystemInfo,

        defaultWidth: getNumber(
          getValue(dictionary, "DW"),
        ) ?? 1000,

        widths: this.parseCidWidths(
          getValue(dictionary, "W"),
        ),

        vertical: false,
      };
    });
  }

  private parseCidWidths(
    value: PdfValue | undefined,
  ): Map<number, number[]> {
    const result = new Map<number, number[]>();

    if (!value) {
      return result;
    }

    const resolved = this.resolver.resolve(value);

    if (!isPdfArray(resolved)) {
      return result;
    }

    const items = resolved.items;

    let index = 0;

    while (index < items.length) {
      const start = getNumber(items[index]);

      if (start === undefined) {
        index++;
        continue;
      }

      index++;

      if (index >= items.length) {
        break;
      }

      const next = items[index];

      if (isPdfArray(next)) {
        const widths = next.items
          .map(getNumber)
          .filter(
            (item): item is number => item !== undefined,
          );

        widths.forEach((width, offset) => {
          result.set(start + offset, [width]);
        });

        index++;
        continue;
      }

      const end = getNumber(next);

      if (end === undefined || index + 1 >= items.length) {
        index++;
        continue;
      }

      const width = getNumber(items[index + 1]);

      if (width !== undefined) {
        for (
          let characterCode = start;
          characterCode <= end;
          characterCode++
        ) {
          result.set(characterCode, [width]);
        }
      }

      index += 2;
    }

    return result;
  }

  // -----------------------------------
  // ToUnicode CMap
  // -----------------------------------

  private parseToUnicode(
    value: PdfValue | undefined,
  ): Uint8Array | undefined {
    if (!value) {
      return undefined;
    }

    const reference = isPdfReference(value)
      ? value
      : undefined;

    if (!reference) {
      return undefined;
    }

    const object = this.resolver.getObject(reference);

    if (!object?.stream) {
      return undefined;
    }

    const data =
      object.stream.decodedData ??
      object.stream.data;

    if (data.byteLength > this.options.maxFontFileSize) {
      throw new DocumentResourceLimitError(
        "PDF ToUnicode CMap size",
        this.options.maxFontFileSize,
        data.byteLength,
      );
    }

    return data;
  }

  // -----------------------------------
  // Required dictionary
  // -----------------------------------

  private getRequiredDictionary(
    value: PdfValue,
    label: string,
  ): PdfDictionary {
    const resolved = this.resolver.resolve(value);

    if (!isPdfDictionary(resolved)) {
      throw new PdfParseError(
        `${label} must resolve to a PDF dictionary`,
      );
    }

    return resolved;
  }
}

// =====================================
// Convenience API
// =====================================

export function parsePdfFonts(
  fontResources: PdfDictionary,
  resolver: PdfFontResolver,
  options: PdfFontOptions = {},
): Map<string, PdfFontInfo> {
  const parser = new PdfFontsParser(
    resolver,
    options,
  );

  return parser.parse(fontResources);
}
