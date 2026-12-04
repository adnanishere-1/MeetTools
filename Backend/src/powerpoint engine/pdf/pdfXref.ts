
import { PdfParseError, UnsupportedPdfFeatureError } from "../shared/errors.js";

import {
  MAX_PDF_OBJECTS,
} from "../shared/limits.js";

import {
  isPdfArray,
  isPdfDictionary,
  isPdfName,
} from "./pdfObjects.js";

import type {
  PdfDictionary,
  PdfDocument,
  PdfIndirectObject,
  PdfReference,
  PdfValue,
} from "../shared/types.js";

// ============================================
// Types
// ============================================

export interface PdfXrefEntry {
  objectNumber: number;
  generationNumber: number;
  offset: number;
  inUse: boolean;
  type: 0 | 1 | 2;
  objectStreamNumber?: number;
  objectStreamIndex?: number;
}

export interface PdfXrefSection {
  offset: number;
  entries: Map<number, PdfXrefEntry>;
  trailer: PdfDictionary;
  previousOffset?: number;
  hybridXrefOffset?: number;
  size: number;
}

export interface PdfXrefOptions {
  maxEntries?: number;
  maxPreviousSections?: number;
}

const DEFAULT_MAX_PREVIOUS_SECTIONS = 32;

// ============================================
// Helpers
// ============================================

function decodeAscii(data: Uint8Array): string {
  return Buffer.from(data).toString("latin1");
}

function isWhitespace(char: string): boolean {
  return (
    char === " " ||
    char === "\t" ||
    char === "\n" ||
    char === "\r" ||
    char === "\f" ||
    char === "\0"
  );
}

function skipWhitespace(
  input: string,
  start: number,
): number {
  let position = start;

  while (
    position < input.length &&
    isWhitespace(input[position])
  ) {
    position++;
  }

  return position;
}

function readToken(
  input: string,
  start: number,
): { value: string; next: number } {
  let position = skipWhitespace(input, start);
  const tokenStart = position;

  while (
    position < input.length &&
    !isWhitespace(input[position])
  ) {
    position++;
  }

  return {
    value: input.slice(tokenStart, position),
    next: position,
  };
}

function readInteger(
  input: string,
  start: number,
  label: string,
): { value: number; next: number } {
  const token = readToken(input, start);

  if (!/^\d+$/.test(token.value)) {
    throw new PdfParseError(
      `Invalid ${label} in PDF cross-reference table.`,
      { offset: start },
    );
  }

  const value = Number(token.value);

  if (!Number.isSafeInteger(value)) {
    throw new PdfParseError(
      `${label} exceeds the supported integer range.`,
      { offset: start },
    );
  }

  return {
    value,
    next: token.next,
  };
}

function getDictionaryNumber(
  dictionary: PdfDictionary,
  key: string,
): number | undefined {
  const value = dictionary.entries.get(key);

  return typeof value === "number" ? value : undefined;
}

function getDictionaryArray(
  dictionary: PdfDictionary,
  key: string,
): PdfValue[] | undefined {
  const value = dictionary.entries.get(key);

  return isPdfArray(value) ? value.items : undefined;
}

function getReference(
  value: PdfValue | undefined,
): PdfReference | undefined {
  if (
    value &&
    typeof value === "object" &&
    "type" in value &&
    value.type === "reference"
  ) {
    return value as PdfReference;
  }

  return undefined;
}

function getName(
  value: PdfValue | undefined,
): string | undefined {
  return isPdfName(value) ? value.value : undefined;
}

function validateOffset(
  offset: number,
  fileSize: number,
): void {
  if (
    !Number.isSafeInteger(offset) ||
    offset < 0 ||
    offset >= fileSize
  ) {
    throw new PdfParseError(
      "PDF cross-reference offset is outside the file.",
      { offset },
    );
  }
}

// ============================================
// XRef Manager
// ============================================

export class PdfXref {
  private readonly data: Uint8Array;

  private readonly fileSize: number;

  private readonly maxEntries: number;

  private readonly maxPreviousSections: number;

  private entries = new Map<number, PdfXrefEntry>();

  private sections: PdfXrefSection[] = [];

  private latestTrailer?: PdfDictionary;

  constructor(
    data: Uint8Array,
    options: PdfXrefOptions = {},
  ) {
    this.data = data;
    this.fileSize = data.byteLength;

    this.maxEntries =
      options.maxEntries ?? MAX_PDF_OBJECTS;

    this.maxPreviousSections =
      options.maxPreviousSections ??
      DEFAULT_MAX_PREVIOUS_SECTIONS;
  }

  // ==========================================
  // Public API
  // ==========================================

  parse(startXrefOffset: number): PdfXrefSection[] {
    validateOffset(startXrefOffset, this.fileSize);

    this.entries.clear();
    this.sections = [];
    this.latestTrailer = undefined;

    let currentOffset: number | undefined =
      startXrefOffset;

    const visited = new Set<number>();

    while (currentOffset !== undefined) {
      if (this.sections.length >= this.maxPreviousSections) {
        throw new PdfParseError(
          "PDF contains too many previous cross-reference sections.",
          { offset: currentOffset },
        );
      }

      if (visited.has(currentOffset)) {
        throw new PdfParseError(
          "Circular PDF cross-reference chain detected.",
          { offset: currentOffset },
        );
      }

      visited.add(currentOffset);

      validateOffset(currentOffset, this.fileSize);

      const section = this.parseSection(currentOffset);

      this.sections.push(section);

      // Latest entries take precedence over older entries.
      for (const [objectNumber, entry] of section.entries) {
        if (!this.entries.has(objectNumber)) {
          this.entries.set(objectNumber, entry);
        }
      }

      if (!this.latestTrailer) {
        this.latestTrailer = section.trailer;
      }

      currentOffset = section.previousOffset;

      // Hybrid-reference PDFs can have a second XRef stream.
      if (section.hybridXrefOffset !== undefined) {
        const hybrid = this.parseSection(
          section.hybridXrefOffset,
        );

        for (const [objectNumber, entry] of hybrid.entries) {
          if (!this.entries.has(objectNumber)) {
            this.entries.set(objectNumber, entry);
          }
        }
      }
    }

    return [...this.sections];
  }

  getEntry(
    objectNumber: number,
  ): PdfXrefEntry | undefined {
    return this.entries.get(objectNumber);
  }

  getEntries(): Map<number, PdfXrefEntry> {
    return new Map(this.entries);
  }

  getSections(): PdfXrefSection[] {
    return [...this.sections];
  }

  getLatestTrailer(): PdfDictionary | undefined {
    return this.latestTrailer;
  }

  getPreviousOffset(): number | undefined {
    return this.sections[0]?.previousOffset;
  }

  getObjectOffset(
    objectNumber: number,
    generationNumber?: number,
  ): number | undefined {
    const entry = this.entries.get(objectNumber);

    if (!entry || !entry.inUse || entry.type !== 1) {
      return undefined;
    }

    if (
      generationNumber !== undefined &&
      entry.generationNumber !== generationNumber
    ) {
      return undefined;
    }

    return entry.offset;
  }

  // ==========================================
  // Parse XRef Section
  // ==========================================

  private parseSection(offset: number): PdfXrefSection {
    const remaining = this.data.subarray(offset);
    const text = decodeAscii(remaining);

    const position = skipWhitespace(text, 0);

    if (text.startsWith("xref", position)) {
      return this.parseTraditionalXref(
        offset,
        text,
        position + 4,
      );
    }

    return this.parseXrefStream(offset);
  }

  // ==========================================
  // Traditional XRef Table
  // ==========================================

  private parseTraditionalXref(
    baseOffset: number,
    input: string,
    start: number,
  ): PdfXrefSection {
    let position = start;

    const entries = new Map<number, PdfXrefEntry>();

    while (true) {
      position = skipWhitespace(input, position);

      if (input.startsWith("trailer", position)) {
        position += "trailer".length;
        break;
      }

      const subsectionStart = position;

      const first = readInteger(
        input,
        position,
        "XRef subsection start",
      );

      position = first.next;

      const count = readInteger(
        input,
        position,
        "XRef subsection count",
      );

      position = count.next;

      if (
        first.value + count.value > this.maxEntries ||
        count.value > this.maxEntries
      ) {
        throw new PdfParseError(
          "PDF XRef subsection exceeds the object limit.",
          { offset: baseOffset + subsectionStart },
        );
      }

      for (let index = 0; index < count.value; index++) {
        const offsetToken = readToken(input, position);
        position = offsetToken.next;

        const generationToken = readToken(input, position);
        position = generationToken.next;

        const statusToken = readToken(input, position);
        position = statusToken.next;

        if (
          !/^\d{10}$/.test(offsetToken.value) ||
          !/^\d{5}$/.test(generationToken.value) ||
          !/^[nf]$/.test(statusToken.value)
        ) {
          throw new PdfParseError(
            "Malformed PDF XRef entry.",
            { offset: baseOffset + position },
          );
        }

        const objectNumber = first.value + index;
        const objectOffset = Number(offsetToken.value);
        const generationNumber = Number(
          generationToken.value,
        );

        const inUse = statusToken.value === "n";

        if (inUse) {
          validateOffset(objectOffset, this.fileSize);
        }

        entries.set(objectNumber, {
          objectNumber,
          generationNumber,
          offset: objectOffset,
          inUse,
          type: inUse ? 1 : 0,
        });
      }
    }

    const trailer = this.readTrailerDictionary(
      baseOffset,
      input,
      position,
    );

    const size = getDictionaryNumber(trailer, "Size");

    if (size === undefined || size < 0) {
      throw new PdfParseError(
        "PDF trailer is missing a valid Size entry.",
        { offset: baseOffset + position },
      );
    }

    const previousOffset = getDictionaryNumber(
      trailer,
      "Prev",
    );

    const hybridReference = getDictionaryNumber(
      trailer,
      "XRefStm",
    );

    if (previousOffset !== undefined) {
      validateOffset(previousOffset, this.fileSize);
    }

    if (hybridReference !== undefined) {
      validateOffset(hybridReference, this.fileSize);
    }

    return {
      offset: baseOffset,
      entries,
      trailer,
      previousOffset,
      hybridXrefOffset: hybridReference,
      size,
    };
  }

  // ==========================================
  // Read Trailer Dictionary
  // ==========================================

  private readTrailerDictionary(
    baseOffset: number,
    input: string,
    start: number,
  ): PdfDictionary {
    const position = skipWhitespace(input, start);

    if (!input.startsWith("<<", position)) {
      throw new PdfParseError(
        "PDF trailer dictionary was not found.",
        { offset: baseOffset + position },
      );
    }

    const dictionaryStart = baseOffset + position;

    const dictionary = this.findParsedDictionary(
      dictionaryStart,
    );

    return dictionary;
  }

  /**
   * The PDF parser must parse the trailer dictionary.
   * This method intentionally requires an injected parser
   * result through the registered dictionary resolver.
   */
  private findParsedDictionary(
    offset: number,
  ): PdfDictionary {
    if (!this.dictionaryResolver) {
      throw new PdfParseError(
        "PDF XRef needs a dictionary resolver to parse trailer dictionaries.",
        { offset },
      );
    }

    const dictionary = this.dictionaryResolver(offset);

    if (!isPdfDictionary(dictionary)) {
      throw new PdfParseError(
        "Parsed PDF trailer is not a dictionary.",
        { offset },
      );
    }

    return dictionary;
  }

  private dictionaryResolver?: (
    offset: number,
  ) => PdfValue;

  setDictionaryResolver(
    resolver: (offset: number) => PdfValue,
  ): void {
    this.dictionaryResolver = resolver;
  }

  // ==========================================
  // XRef Stream
  // ==========================================

  private parseXrefStream(
    offset: number,
  ): PdfXrefSection {
    if (!this.streamResolver) {
      throw new UnsupportedPdfFeatureError(
        "XRef stream parsing requires an indirect-object and stream resolver.",
      );
    }

    const object = this.streamResolver(offset);

    if (!object.stream) {
      throw new PdfParseError(
        "XRef object does not contain a stream.",
        { offset },
      );
    }

    const dictionary = object.value;

    if (!isPdfDictionary(dictionary)) {
      throw new PdfParseError(
        "XRef stream object has an invalid dictionary.",
        { offset },
      );
    }

    const type = getName(
      dictionary.entries.get("Type"),
    );

    if (type !== "XRef") {
      throw new PdfParseError(
        "Object at startxref is not an XRef stream.",
        { offset },
      );
    }

    const widths = getDictionaryArray(dictionary, "W");

    if (!widths || widths.length !== 3) {
      throw new PdfParseError(
        "XRef stream has an invalid W array.",
        { offset },
      );
    }

    const widthValues = widths.map((value) =>
      typeof value === "number" ? value : -1,
    );

    if (
      widthValues.some(
        (value) =>
          !Number.isInteger(value) ||
          value < 0 ||
          value > 8,
      )
    ) {
      throw new PdfParseError(
        "XRef stream contains invalid field widths.",
        { offset },
      );
    }

    const size = getDictionaryNumber(dictionary, "Size");

    if (size === undefined || size < 0) {
      throw new PdfParseError(
        "XRef stream is missing a valid Size entry.",
        { offset },
      );
    }

    const indexArray =
      getDictionaryArray(dictionary, "Index") ??
      [0, size];

    if (indexArray.length % 2 !== 0) {
      throw new PdfParseError(
        "XRef stream Index array is invalid.",
        { offset },
      );
    }

    const ranges: Array<{ start: number; count: number }> = [];

    let totalEntries = 0;

    for (let index = 0; index < indexArray.length; index += 2) {
      const start = indexArray[index];
      const count = indexArray[index + 1];

      if (
        typeof start !== "number" ||
        typeof count !== "number" ||
        !Number.isInteger(start) ||
        !Number.isInteger(count) ||
        start < 0 ||
        count < 0
      ) {
        throw new PdfParseError(
          "Invalid XRef stream Index range.",
          { offset },
        );
      }

      totalEntries += count;

      if (totalEntries > this.maxEntries) {
        throw new PdfParseError(
          "XRef stream exceeds the maximum object count.",
          { offset },
        );
      }

      ranges.push({ start, count });
    }

    const streamData = object.stream.decodedData ??
      object.stream.data;

    const entryWidth =
      widthValues[0] + widthValues[1] + widthValues[2];

    if (entryWidth <= 0) {
      throw new PdfParseError(
        "XRef stream entry width is zero.",
        { offset },
      );
    }

    if (streamData.byteLength < totalEntries * entryWidth) {
      throw new PdfParseError(
        "XRef stream data is truncated.",
        { offset },
      );
    }

    const entries = new Map<number, PdfXrefEntry>();

    let cursor = 0;

    for (const range of ranges) {
      for (let index = 0; index < range.count; index++) {
        const fields: number[] = [];

        for (let field = 0; field < 3; field++) {
          const width = widthValues[field];

          let value = 0;

          for (let byte = 0; byte < width; byte++) {
            value = value * 256 + streamData[cursor++];
          }

          if (!Number.isSafeInteger(value)) {
            throw new PdfParseError(
              "XRef stream field exceeds the safe integer range.",
              { offset },
            );
          }

          // W[0] == 0 defaults to entry type 1.
          if (field === 0 && width === 0) {
            value = 1;
          }

          fields.push(value);
        }

        const [entryType, fieldTwo, fieldThree] = fields;
        const objectNumber = range.start + index;

        if (entryType === 0) {
          entries.set(objectNumber, {
            objectNumber,
            generationNumber: fieldThree,
            offset: fieldTwo,
            inUse: false,
            type: 0,
          });
        } else if (entryType === 1) {
          validateOffset(fieldTwo, this.fileSize);

          entries.set(objectNumber, {
            objectNumber,
            generationNumber: fieldThree,
            offset: fieldTwo,
            inUse: true,
            type: 1,
          });
        } else if (entryType === 2) {
          entries.set(objectNumber, {
            objectNumber,
            generationNumber: 0,
            offset: 0,
            inUse: true,
            type: 2,
            objectStreamNumber: fieldTwo,
            objectStreamIndex: fieldThree,
          });
        } else {
          throw new UnsupportedPdfFeatureError(
            `Unsupported XRef stream entry type: ${entryType}`,
          );
        }
      }
    }

    const previousOffset = getDictionaryNumber(
      dictionary,
      "Prev",
    );

    if (previousOffset !== undefined) {
      validateOffset(previousOffset, this.fileSize);
    }

    return {
      offset,
      entries,
      trailer: dictionary,
      previousOffset,
      size,
    };
  }

  private streamResolver?: (
    offset: number,
  ) => PdfIndirectObject;

  setStreamResolver(
    resolver: (offset: number) => PdfIndirectObject,
  ): void {
    this.streamResolver = resolver;
  }
}

// ============================================
// Convenience Function
// ============================================

export function parsePdfXref(
  data: Uint8Array,
  startXrefOffset: number,
  options?: PdfXrefOptions,
): PdfXrefSection[] {
  const xref = new PdfXref(data, options);

  return xref.parse(startXrefOffset);
}
