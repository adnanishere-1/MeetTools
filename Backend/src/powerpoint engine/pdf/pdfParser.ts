
/**
 * MeetTools Document Engine
 * PDF Parser
 *
 * Responsibilities:
 * - Parse PDF lexical tokens.
 * - Parse primitive PDF values.
 * - Parse arrays and dictionaries.
 * - Detect indirect references.
 * - Parse indirect PDF objects.
 * - Parse PDF streams.
 * - Parse trailer dictionaries.
 * - Build a PdfDocument structure.
 *
 * No PDF.js, PDFium, Poppler or third-party PDF library.
 */

import {
  PdfLexer,
  type PdfToken,
} from "./pdflexer.js";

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
  PdfReference,
  PdfString,
  PdfValue,
  PdfStream,
  PdfTrailer,
  PdfCrossReferenceEntry,
} from "../shared/types.js";

// ======================================================
// TYPES
// ======================================================

export interface PdfParserOptions {
  maxNestingDepth?: number;
  maxObjects?: number;
  strict?: boolean;
}

interface PdfParserToken {
  token: PdfToken;
}

interface ParsedIndirectObject {
  object: PdfIndirectObject;
  nextPosition: number;
}

// ======================================================
// CONSTANTS
// ======================================================

const DEFAULT_MAX_NESTING_DEPTH =
  MAX_PDF_NESTING_DEPTH;

const DEFAULT_MAX_OBJECTS =
  MAX_PDF_OBJECTS;

const STREAM_MARKER = new TextEncoder().encode(
  "endstream",
);

const PDF_HEADER_PATTERN = /%PDF-(\d+\.\d+)/;

// ======================================================
// PDF PARSER
// ======================================================

export class PdfParser {
  private readonly data: Uint8Array;

  private lexer: PdfLexer;

  private readonly options: Required<PdfParserOptions>;

  private readonly tokenBuffer: PdfToken[] = [];

  private readonly objects =
    new Map<string, PdfIndirectObject>();

  private readonly crossReferences =
    new Map<number, PdfCrossReferenceEntry>();

  private trailer: PdfTrailer = {
    dictionary: {
      type: "dictionary",
      entries: new Map(),
    },
  };

  private objectCount = 0;

  private currentDepth = 0;

  private parsedHeaderVersion = "1.0";

  private readonly decoder = new TextDecoder("latin1");

  constructor(
    data: Uint8Array,
    options: PdfParserOptions = {},
  ) {
    if (!(data instanceof Uint8Array)) {
      throw new PdfParseError(
        "PDF parser requires a Uint8Array input.",
      );
    }

    if (data.length === 0) {
      throw new PdfParseError(
        "Cannot parse an empty PDF file.",
      );
    }

    this.data = data;

    this.options = {
      maxNestingDepth:
        options.maxNestingDepth ??
        DEFAULT_MAX_NESTING_DEPTH,

      maxObjects:
        options.maxObjects ??
        DEFAULT_MAX_OBJECTS,

      strict: options.strict ?? false,
    };

    this.validateOptions();

    this.parsedHeaderVersion =
      this.readPdfVersion();

    this.lexer = new PdfLexer(data);
  }

  // ====================================================
  // PUBLIC API
  // ====================================================

  parse(): PdfDocument {
    this.parseDocumentObjects();

    this.validateTrailer();

    const document: PdfDocument = {
      version: this.parsedHeaderVersion,

      objects: this.objects,

      crossReferences: this.crossReferences,

      trailer: this.trailer,

      pages: [],

      pageCount: 0,

      sourceSize: this.data.length,

      isEncrypted:
        this.trailer.dictionary.entries.has("Encrypt"),
    };

    return document;
  }

  // ====================================================
  // DOCUMENT PARSING
  // ====================================================

  private parseDocumentObjects(): void {
    while (true) {
      const token = this.peekToken();

      if (!token) {
        break;
      }

      if (
        token.type === "keyword" &&
        token.value === "trailer"
      ) {
        this.nextToken();

        this.parseTrailer();

        continue;
      }

      if (
        token.type === "keyword" &&
        token.value === "xref"
      ) {
        this.nextToken();

        this.skipTraditionalXrefTable();

        continue;
      }

      if (
        token.type === "keyword" &&
        token.value === "startxref"
      ) {
        this.nextToken();

        this.nextToken();

        continue;
      }

      if (
        token.type === "keyword" &&
        token.value === "obj"
      ) {
        throw new PdfParseError(
          "Indirect PDF object is missing its object number and generation number.",
          {
            offset: token.start,
          },
        );
      }

      if (token.type === "number") {
        const object = this.tryParseIndirectObject();

        if (object) {
          this.registerIndirectObject(object.object);

          continue;
        }
      }

      // Ignore unrelated structural keywords and
      // malformed data in non-strict recovery mode.

      if (this.options.strict) {
        throw new PdfParseError(
          "Unexpected token while parsing PDF document.",
          {
            offset: token.start,
            details: {
              tokenType: token.type,
              tokenValue: token.value,
            },
          },
        );
      }

      this.nextToken();
    }
  }

  // ====================================================
  // INDIRECT OBJECT PARSING
  // ====================================================

  private tryParseIndirectObject():
    ParsedIndirectObject | undefined {
    const first = this.peekToken();

    if (!first || first.type !== "number") {
      return undefined;
    }

    const objectNumber = first.value as number;

    const second = this.peekToken(1);

    if (!second || second.type !== "number") {
      return undefined;
    }

    const generationNumber = second.value as number;

    const third = this.peekToken(2);

    if (
      !third ||
      third.type !== "keyword" ||
      third.value !== "obj"
    ) {
      return undefined;
    }

    this.nextToken();
    this.nextToken();

    const objectStart = this.nextToken();

    if (!objectStart) {
      throw new PdfParseError(
        "Unexpected end of PDF before indirect object.",
      );
    }

    this.validateObjectId(
      objectNumber,
      generationNumber,
    );

    const value = this.parseValue();

    let stream: PdfStream | undefined;

    const next = this.peekToken();

    if (
      next?.type === "keyword" &&
      next.value === "stream"
    ) {
      if (!this.isPdfDictionary(value)) {
        throw new PdfParseError(
          "PDF stream must be preceded by a dictionary.",
          {
            offset: next.start,
            objectNumber,
          },
        );
      }

      this.nextToken();

      stream = this.parseStream(
        value,
        objectNumber,
      );
    }

    const endObject = this.nextToken();

    if (
      !endObject ||
      endObject.type !== "keyword" ||
      endObject.value !== "endobj"
    ) {
      throw new PdfParseError(
        "Expected endobj after indirect PDF object.",
        {
          offset: endObject?.start,
          objectNumber,
          details: {
            received: endObject?.value ?? "EOF",
          },
        },
      );
    }

    const object: PdfIndirectObject = {
      id: {
        objectNumber,
        generationNumber,
      },

      value,

      ...(stream ? { stream } : {}),

      offset: objectStart.start,

      endOffset: endObject.end,
    };

    return {
      object,
      nextPosition: endObject.end,
    };
  }

  private registerIndirectObject(
    object: PdfIndirectObject,
  ): void {
    this.objectCount++;

    if (this.objectCount > this.options.maxObjects) {
      throw new DocumentResourceLimitError(
        "PDF indirect objects",
        this.options.maxObjects,
        this.objectCount,
      );
    }

    const key = this.objectKey(
      object.id.objectNumber,
      object.id.generationNumber,
    );

    if (this.objects.has(key)) {
      if (this.options.strict) {
        throw new PdfParseError(
          "Duplicate PDF indirect object identifier.",
          {
            objectNumber: object.id.objectNumber,
            details: {
              generationNumber:
                object.id.generationNumber,
            },
          },
        );
      }
    }

    this.objects.set(key, object);

    this.crossReferences.set(
      object.id.objectNumber,
      {
        objectNumber: object.id.objectNumber,

        generationNumber:
          object.id.generationNumber,

        offset: object.offset ?? 0,

        inUse: true,
      },
    );
  }

  // ====================================================
  // VALUE PARSING
  // ====================================================

  private parseValue(): PdfValue {
    this.enterDepth();

    try {
      const token = this.nextToken();

      if (!token) {
        throw new PdfParseError(
          "Unexpected end of PDF while parsing a value.",
        );
      }

      switch (token.type) {
        case "number":
          return this.parseNumberOrReference(token);

        case "name":
          return token.value as PdfValue;

        case "string":
        case "hex-string":
          return token.value as PdfString;

        case "array-start":
          return this.parseArray();

        case "dictionary-start":
          return this.parseDictionary();

        case "keyword":
          return this.parseKeyword(token);

        default:
          throw new PdfParseError(
            "Unexpected token while parsing PDF value.",
            {
              offset: token.start,
              details: {
                tokenType: token.type,
                tokenValue: token.value,
              },
            },
          );
      }
    } finally {
      this.leaveDepth();
    }
  }

  // ====================================================
  // NUMBER AND REFERENCE PARSING
  // ====================================================

  private parseNumberOrReference(
    token: PdfToken,
  ): PdfValue {
    const value = token.value as number;

    const second = this.peekToken();

    if (
      !second ||
      second.type !== "number" ||
      !Number.isSafeInteger(value) ||
      value <= 0
    ) {
      return value as unknown as PdfValue;
    }

    const generationNumber = second.value as number;

    if (
      !Number.isSafeInteger(generationNumber) ||
      generationNumber < 0 ||
      generationNumber > 65535
    ) {
      return value as unknown as PdfValue;
    }

    const third = this.peekToken(1);

    if (
      !third ||
      third.type !== "keyword" ||
      third.value !== "R"
    ) {
      return value as unknown as PdfValue;
    }

    this.nextToken();
    this.nextToken();

    const reference: PdfReference = {
      type: "reference",
      objectNumber: value,
      generationNumber,
    };

    return reference;
  }

  // ====================================================
  // KEYWORD PARSING
  // ====================================================

  private parseKeyword(
    token: PdfToken,
  ): PdfValue {
    const keyword = token.value as string;

    switch (keyword) {
      case "true":
        return {
          type: "boolean",
          value: true,
        };

      case "false":
        return {
          type: "boolean",
          value: false,
        };

      case "null":
        return null;

      default:
        throw new PdfParseError(
          `Unexpected PDF keyword "${keyword}" while parsing a value.`,
          {
            offset: token.start,
            details: {
              keyword,
            },
          },
        );
    }
  }

  // ====================================================
  // ARRAY PARSING
  // ====================================================

  private parseArray(): PdfValue {
    const items: PdfValue[] = [];

    while (true) {
      const token = this.peekToken();

      if (!token) {
        throw new PdfParseError(
          "Unterminated PDF array.",
        );
      }

      if (token.type === "array-end") {
        this.nextToken();

        return {
          type: "array",
          items,
        };
      }

      if (token.type === "dictionary-end") {
        throw new PdfParseError(
          "Unexpected dictionary closing delimiter inside PDF array.",
          {
            offset: token.start,
          },
        );
      }

      items.push(this.parseValue());

      this.checkCollectionSize(items.length);
    }
  }

  // ====================================================
  // DICTIONARY PARSING
  // ====================================================

  private parseDictionary(): PdfDictionary {
    const entries = new Map<string, PdfValue>();

    while (true) {
      const token = this.peekToken();

      if (!token) {
        throw new PdfParseError(
          "Unterminated PDF dictionary.",
        );
      }

      if (token.type === "dictionary-end") {
        this.nextToken();

        return {
          type: "dictionary",
          entries,
        };
      }

      if (token.type !== "name") {
        throw new PdfParseError(
          "PDF dictionary keys must be name objects.",
          {
            offset: token.start,
            details: {
              received: token.type,
            },
          },
        );
      }

      const keyToken = this.nextToken();

      if (!keyToken) {
        throw new PdfParseError(
          "Unexpected end of PDF dictionary.",
        );
      }

      const key = (
        keyToken.value as {
          type: "name";
          value: string;
        }
      ).value;

      const valueToken = this.peekToken();

      if (!valueToken) {
        throw new PdfParseError(
          `Missing value for PDF dictionary key /${key}.`,
        );
      }

      if (valueToken.type === "dictionary-end") {
        throw new PdfParseError(
          `Missing value for PDF dictionary key /${key}.`,
          {
            offset: valueToken.start,
          },
        );
      }

      const value = this.parseValue();

      entries.set(key, value);

      this.checkCollectionSize(entries.size);
    }
  }

  // ====================================================
  // STREAM PARSING
  // ====================================================

  private parseStream(
    dictionary: PdfDictionary,
    objectNumber: number,
  ): PdfStream {
    // The lexer has consumed the stream keyword.
    // Its current position points immediately after
    // the keyword.

    let dataStart = this.lexer.currentPosition;

    // According to PDF syntax, stream data begins
    // after the EOL following the stream keyword.

    if (this.data[dataStart] === 13) {
      dataStart++;

      if (this.data[dataStart] === 10) {
        dataStart++;
      }
    } else if (this.data[dataStart] === 10) {
      dataStart++;
    } else if (this.options.strict) {
      throw new PdfParseError(
        "PDF stream keyword must be followed by an end-of-line marker.",
        {
          offset: dataStart,
          objectNumber,
        },
      );
    }

    const declaredLength =
      this.getDirectStreamLength(dictionary);

    let streamEnd: number;

    let endStreamPosition: number;

    if (declaredLength !== undefined) {
      streamEnd = dataStart + declaredLength;

      if (streamEnd > this.data.length) {
        throw new PdfParseError(
          "PDF stream length exceeds available file data.",
          {
            offset: dataStart,
            objectNumber,
            details: {
              declaredLength,
            },
          },
        );
      }

      endStreamPosition = this.findEndStreamAfter(
        streamEnd,
      );

      if (endStreamPosition < 0) {
        throw new PdfParseError(
          "Expected endstream after declared stream length.",
          {
            offset: streamEnd,
            objectNumber,
          },
        );
      }
    } else {
      const markerPosition =
        this.findStreamEndMarker(dataStart);

      if (markerPosition < 0) {
        throw new PdfParseError(
          "Unable to locate endstream marker.",
          {
            offset: dataStart,
            objectNumber,
          },
        );
      }

      endStreamPosition = markerPosition;

      streamEnd = markerPosition;

      // The EOL immediately before endstream
      // is not part of the stream data.

      if (
        streamEnd > dataStart &&
        this.data[streamEnd - 1] === 10
      ) {
        streamEnd--;

        if (
          streamEnd > dataStart &&
          this.data[streamEnd - 1] === 13
        ) {
          streamEnd--;
        }
      } else if (
        streamEnd > dataStart &&
        this.data[streamEnd - 1] === 13
      ) {
        streamEnd--;
      }
    }

    const streamData = this.data.slice(
      dataStart,
      streamEnd,
    );

    // Reset the lexer immediately after the
    // endstream marker. This prevents stream bytes
    // from being interpreted as PDF tokens.

    this.lexer = new PdfLexer(
      this.data,
      endStreamPosition + STREAM_MARKER.length,
    );

    this.tokenBuffer.length = 0;

    return {
      dictionary,
      data: streamData,
    };
  }

  private getDirectStreamLength(
    dictionary: PdfDictionary,
  ): number | undefined {
    const value = dictionary.entries.get("Length");

    if (
      typeof value === "number" &&
      Number.isSafeInteger(value) &&
      value >= 0
    ) {
      return value;
    }

    // An indirect /Length reference may point to
    // an object parsed later. In that case the
    // parser falls back to locating endstream.

    return undefined;
  }

  private findEndStreamAfter(
    position: number,
  ): number {
    let cursor = position;

    while (
      cursor < this.data.length &&
      (
        this.data[cursor] === 0 ||
        this.data[cursor] === 9 ||
        this.data[cursor] === 10 ||
        this.data[cursor] === 12 ||
        this.data[cursor] === 13 ||
        this.data[cursor] === 32
      )
    ) {
      cursor++;
    }

    if (this.matchesBytes(cursor, STREAM_MARKER)) {
      return cursor;
    }

    return -1;
  }

  private findStreamEndMarker(
    start: number,
  ): number {
    const markerLength = STREAM_MARKER.length;

    for (
      let i = start;
      i <= this.data.length - markerLength;
      i++
    ) {
      if (!this.matchesBytes(i, STREAM_MARKER)) {
        continue;
      }

      const previous = this.data[i - 1];

      const next = this.data[i + markerLength];

      const validPrevious =
        previous === 10 ||
        previous === 13;

      const validNext =
        next === undefined ||
        next === 0 ||
        next === 9 ||
        next === 10 ||
        next === 12 ||
        next === 13 ||
        next === 32;

      if (validPrevious && validNext) {
        return i;
      }
    }

    return -1;
  }

  private matchesBytes(
    position: number,
    expected: Uint8Array,
  ): boolean {
    if (
      position < 0 ||
      position + expected.length > this.data.length
    ) {
      return false;
    }

    for (let i = 0; i < expected.length; i++) {
      if (
        this.data[position + i] !== expected[i]
      ) {
        return false;
      }
    }

    return true;
  }

  // ====================================================
  // TRAILER PARSING
  // ====================================================

  private parseTrailer(): void {
    const token = this.peekToken();

    if (!token || token.type !== "dictionary-start") {
      throw new PdfParseError(
        "PDF trailer must contain a dictionary.",
        {
          offset: token?.start,
        },
      );
    }

    this.nextToken();

    const dictionary = this.parseDictionary();

    const root = dictionary.entries.get("Root");

    const info = dictionary.entries.get("Info");

    const encrypt = dictionary.entries.get("Encrypt");

    const size = dictionary.entries.get("Size");

    const previous = dictionary.entries.get("Prev");

    this.trailer = {
      dictionary,

      ...(this.isPdfReference(root)
        ? { root }
        : {}),

      ...(this.isPdfReference(info)
        ? { info }
        : {}),

      ...(this.isPdfReference(encrypt)
        ? { encrypt }
        : {}),

      ...(typeof size === "number"
        ? { size }
        : {}),

      ...(typeof previous === "number"
        ? { previousXrefOffset: previous }
        : {}),
    };
  }

  private validateTrailer(): void {
    if (
      this.options.strict &&
      !this.trailer.root
    ) {
      throw new PdfParseError(
        "PDF trailer does not contain a valid /Root reference.",
      );
    }

    if (this.trailer.root) {
      const key = this.objectKey(
        this.trailer.root.objectNumber,
        this.trailer.root.generationNumber,
      );

      if (
        !this.objects.has(key) &&
        this.options.strict
      ) {
        throw new PdfParseError(
          "PDF trailer /Root references a missing object.",
          {
            objectNumber:
              this.trailer.root.objectNumber,
          },
        );
      }
    }
  }

  // ====================================================
  // TRADITIONAL XREF TABLE
  // ====================================================

  private skipTraditionalXrefTable(): void {
    // Traditional xref table rows are not parsed
    // here. The parser builds object locations
    // from the actual indirect object declarations.
    //
    // The table is skipped until the trailer keyword.

    while (true) {
      const token = this.peekToken();

      if (!token) {
        return;
      }

      if (
        token.type === "keyword" &&
        token.value === "trailer"
      ) {
        return;
      }

      this.nextToken();
    }
  }

  // ====================================================
  // TOKEN BUFFER
  // ====================================================

  private peekToken(
    lookahead = 0,
  ): PdfToken | null {
    while (this.tokenBuffer.length <= lookahead) {
      const token = this.lexer.nextToken();

      if (!token) {
        break;
      }

      this.tokenBuffer.push(token);
    }

    return this.tokenBuffer[lookahead] ?? null;
  }

  private nextToken(): PdfToken | null {
    if (this.tokenBuffer.length > 0) {
      return this.tokenBuffer.shift() ?? null;
    }

    return this.lexer.nextToken();
  }

  // ====================================================
  // PDF HEADER
  // ====================================================

  private readPdfVersion(): string {
    const headerLength = Math.min(
      this.data.length,
      1024,
    );

    const header = this.decoder.decode(
      this.data.subarray(0, headerLength),
    );

    const match = header.match(PDF_HEADER_PATTERN);

    if (!match) {
      if (this.options.strict) {
        throw new PdfParseError(
          "PDF header is missing or invalid.",
          {
            offset: 0,
          },
        );
      }

      return "1.0";
    }

    return match[1];
  }

  // ====================================================
  // VALIDATION
  // ====================================================

  private validateOptions(): void {
    if (
      !Number.isSafeInteger(
        this.options.maxNestingDepth,
      ) ||
      this.options.maxNestingDepth < 1
    ) {
      throw new PdfParseError(
        "Invalid PDF parser nesting depth limit.",
      );
    }

    if (
      !Number.isSafeInteger(
        this.options.maxObjects,
      ) ||
      this.options.maxObjects < 1
    ) {
      throw new PdfParseError(
        "Invalid PDF parser object limit.",
      );
    }
  }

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
        "Invalid PDF indirect object identifier.",
        {
          objectNumber,
          details: {
            generationNumber,
          },
        },
      );
    }
  }

  private checkCollectionSize(
    size: number,
  ): void {
    if (size > this.options.maxObjects) {
      throw new DocumentResourceLimitError(
        "PDF collection entries",
        this.options.maxObjects,
        size,
      );
    }
  }

  private enterDepth(): void {
    this.currentDepth++;

    if (
      this.currentDepth >
      this.options.maxNestingDepth
    ) {
      this.currentDepth--;

      throw new DocumentResourceLimitError(
        "PDF parser nesting depth",
        this.options.maxNestingDepth,
        this.currentDepth + 1,
      );
    }
  }

  private leaveDepth(): void {
    this.currentDepth = Math.max(
      0,
      this.currentDepth - 1,
    );
  }

  private objectKey(
    objectNumber: number,
    generationNumber: number,
  ): string {
    return `${objectNumber}:${generationNumber}`;
  }

  // ====================================================
  // TYPE GUARDS
  // ====================================================

  private isPdfDictionary(
    value: PdfValue,
  ): value is PdfDictionary {
    return (
      typeof value === "object" &&
      value !== null &&
      "type" in value &&
      value.type === "dictionary" &&
      "entries" in value &&
      value.entries instanceof Map
    );
  }

  private isPdfReference(
    value: PdfValue | undefined,
  ): value is PdfReference {
    return (
      typeof value === "object" &&
      value !== null &&
      "type" in value &&
      value.type === "reference" &&
      "objectNumber" in value &&
      "generationNumber" in value
    );
  }
}

// ======================================================
// CONVENIENCE FUNCTIONS
// ======================================================

export function parsePdf(
  data: Uint8Array,
  options?: PdfParserOptions,
): PdfDocument {
  const parser = new PdfParser(
    data,
    options,
  );

  return parser.parse();
}

export function parsePdfDocument(
  data: Uint8Array,
  options?: PdfParserOptions,
): PdfDocument {
  return parsePdf(data, options);
}

export function createPdfParser(
  data: Uint8Array,
  options?: PdfParserOptions,
): PdfParser {
  return new PdfParser(
    data,
    options,
  );
}
