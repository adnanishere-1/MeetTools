
import {
  MAX_PDF_OBJECTS,
  MAX_PDF_NESTING_DEPTH,
  MAX_STREAM_SIZE,
} from "../shared/limits.js";

// =====================================
// Types
// =====================================

export type PdfContentValue =
  | { type: "number"; value: number }
  | { type: "name"; value: string }
  | { type: "string"; value: Uint8Array }
  | { type: "boolean"; value: boolean }
  | { type: "null" }
  | { type: "array"; items: PdfContentValue[] }
  | {
      type: "dictionary";
      entries: Map<string, PdfContentValue>;
    };

export interface PdfContentOperation {
  operator: string;
  operands: PdfContentValue[];
  position: number;
}

export interface PdfInlineImage {
  dictionary: Map<string, PdfContentValue>;
  data: Uint8Array;
  position: number;
}

export interface PdfContentStreamResult {
  operations: PdfContentOperation[];
  inlineImages: PdfInlineImage[];
  operationCount: number;
  hasText: boolean;
  hasImages: boolean;
  hasPaths: boolean;
}

export interface PdfContentStreamOptions {
  maxOperations?: number;
  maxOperandDepth?: number;
  maxStreamSize?: number;
  maxInlineImageSize?: number;
  strict?: boolean;
}

// =====================================
// Constants
// =====================================

const WHITE_SPACE = new Set([
  0x00,
  0x09,
  0x0a,
  0x0c,
  0x0d,
  0x20,
]);

const DELIMITERS = new Set([
  0x28, // (
  0x29, // )
  0x3c, // <
  0x3e, // >
  0x5b, // [
  0x5d, // ]
  0x7b, // {
  0x7d, // }
  0x2f, // /
  0x25, // %
]);

const TEXT_OPERATORS = new Set([
  "BT", "ET", "Tc", "Tw", "Tz", "TL",
  "Tf", "Tr", "Ts", "Td", "TD", "Tm",
  "T*", "Tj", "TJ", "'", '"',
]);

const PATH_OPERATORS = new Set([
  "m", "l", "c", "v", "y", "h", "re",
  "S", "s", "f", "F", "f*", "B", "B*",
  "b", "b*", "n", "W", "W*",
]);

const IMAGE_OPERATORS = new Set([
  "Do",
]);

// =====================================
// Parser
// =====================================

export class PdfContentStreamParser {
  private readonly options: Required<PdfContentStreamOptions>;

  private data: Uint8Array<ArrayBufferLike> = new Uint8Array(0);

  private position = 0;

  private operands: PdfContentValue[] = [];

  private operations: PdfContentOperation[] = [];

  private inlineImages: PdfInlineImage[] = [];

  constructor(options: PdfContentStreamOptions = {}) {
    this.options = {
      maxOperations:
        options.maxOperations ?? MAX_PDF_OBJECTS * 10,

      maxOperandDepth:
        options.maxOperandDepth ?? MAX_PDF_NESTING_DEPTH,

      maxStreamSize:
        options.maxStreamSize ?? MAX_STREAM_SIZE,

      maxInlineImageSize:
        options.maxInlineImageSize ?? 50 * 1024 * 1024,

      strict: options.strict ?? true,
    };
  }

  // -----------------------------------
  // Public API
  // -----------------------------------

  parse(data: Uint8Array): PdfContentStreamResult {
    this.reset();

    if (!(data instanceof Uint8Array)) {
      throw new Error(
        "PDF content stream must be a Uint8Array",
      );
    }

    if (data.byteLength > this.options.maxStreamSize) {
      throw new Error(
        `PDF content stream exceeds maximum size of ${this.options.maxStreamSize} bytes`,
      );
    }

    this.data = data;

    while (this.position < this.data.length) {
      this.skipWhitespaceAndComments();

      if (this.position >= this.data.length) {
        break;
      }

      const tokenPosition = this.position;

      const token = this.readValue(0);

      if (!token) {
        continue;
      }

      if (
        token.type === "name" &&
        token.value === "BI"
      ) {
        this.parseInlineImage(tokenPosition);
        continue;
      }

      if (this.isOperatorToken(token)) {
        this.addOperation(
          token.value,
          tokenPosition,
        );
      } else {
        this.operands.push(token);
      }
    }

    if (this.operands.length > 0 && this.options.strict) {
      throw new Error(
        "PDF content stream ended with unused operands",
      );
    }

    return {
      operations: this.operations,
      inlineImages: this.inlineImages,
      operationCount: this.operations.length,
      hasText: this.operations.some((operation) =>
        TEXT_OPERATORS.has(operation.operator),
      ),
      hasImages:
        this.inlineImages.length > 0 ||
        this.operations.some((operation) =>
          IMAGE_OPERATORS.has(operation.operator),
        ),
      hasPaths: this.operations.some((operation) =>
        PATH_OPERATORS.has(operation.operator),
      ),
    };
  }

  // -----------------------------------
  // Reset
  // -----------------------------------

  private reset(): void {
    this.data = new Uint8Array(0);
    this.position = 0;
    this.operands = [];
    this.operations = [];
    this.inlineImages = [];
  }

  // -----------------------------------
  // Whitespace and comments
  // -----------------------------------

  private skipWhitespaceAndComments(): void {
    while (this.position < this.data.length) {
      const byte = this.data[this.position];

      if (WHITE_SPACE.has(byte)) {
        this.position++;
        continue;
      }

      if (byte === 0x25) {
        while (this.position < this.data.length) {
          const current = this.data[this.position++];

          if (
            current === 0x0a ||
            current === 0x0d
          ) {
            break;
          }
        }

        continue;
      }

      break;
    }
  }

  // -----------------------------------
  // Read PDF value
  // -----------------------------------

  private readValue(
    depth: number,
  ): PdfContentValue | undefined {
    if (depth > this.options.maxOperandDepth) {
      throw new Error(
        "PDF content stream operand nesting limit exceeded",
      );
    }

    this.skipWhitespaceAndComments();

    if (this.position >= this.data.length) {
      return undefined;
    }

    const byte = this.data[this.position];

    if (byte === 0x2f) {
      return this.readName();
    }

    if (byte === 0x28) {
      return this.readLiteralString();
    }

    if (byte === 0x3c) {
      if (this.data[this.position + 1] === 0x3c) {
        return this.readDictionary(depth + 1);
      }

      return this.readHexString();
    }

    if (byte === 0x5b) {
      return this.readArray(depth + 1);
    }

    if (byte === 0x5d) {
      if (this.options.strict) {
        throw new Error(
          `Unexpected closing array at offset ${this.position}`,
        );
      }

      this.position++;
      return undefined;
    }

    return this.readWordOrNumber();
  }

  // -----------------------------------
  // Names
  // -----------------------------------

  private readName(): PdfContentValue {
    this.position++;

    const bytes: number[] = [];

    while (this.position < this.data.length) {
      const byte = this.data[this.position];

      if (
        WHITE_SPACE.has(byte) ||
        DELIMITERS.has(byte)
      ) {
        break;
      }

      if (
        byte === 0x23 &&
        this.position + 2 < this.data.length
      ) {
        const hex = this.readHexByte();

        if (hex !== undefined) {
          bytes.push(hex);
          continue;
        }
      }

      bytes.push(byte);
      this.position++;
    }

    return {
      type: "name",
      value: Buffer.from(bytes).toString("latin1"),
    };
  }

  private readHexByte(): number | undefined {
    if (this.data[this.position] !== 0x23) {
      return undefined;
    }

    const first = this.hexValue(
      this.data[this.position + 1],
    );

    const second = this.hexValue(
      this.data[this.position + 2],
    );

    if (first < 0 || second < 0) {
      return undefined;
    }

    this.position += 3;

    return (first << 4) | second;
  }

  // -----------------------------------
  // Literal strings
  // -----------------------------------

  private readLiteralString(): PdfContentValue {
    this.position++;

    let nesting = 1;

    const bytes: number[] = [];

    while (
      this.position < this.data.length &&
      nesting > 0
    ) {
      const byte = this.data[this.position++];

      if (byte === 0x5c) {
        this.readStringEscape(bytes);
        continue;
      }

      if (byte === 0x28) {
        nesting++;
        bytes.push(byte);
        continue;
      }

      if (byte === 0x29) {
        nesting--;

        if (nesting > 0) {
          bytes.push(byte);
        }

        continue;
      }

      bytes.push(byte);
    }

    if (nesting !== 0 && this.options.strict) {
      throw new Error(
        "Unterminated PDF literal string",
      );
    }

    return {
      type: "string",
      value: new Uint8Array(bytes),
    };
  }

  private readStringEscape(bytes: number[]): void {
    if (this.position >= this.data.length) {
      return;
    }

    const byte = this.data[this.position++];

    switch (byte) {
      case 0x6e:
        bytes.push(0x0a);
        return;

      case 0x72:
        bytes.push(0x0d);
        return;

      case 0x74:
        bytes.push(0x09);
        return;

      case 0x62:
        bytes.push(0x08);
        return;

      case 0x66:
        bytes.push(0x0c);
        return;

      case 0x28:
      case 0x29:
      case 0x5c:
        bytes.push(byte);
        return;

      case 0x0a:
        return;

      case 0x0d:
        if (this.data[this.position] === 0x0a) {
          this.position++;
        }
        return;
    }

    if (byte >= 0x30 && byte <= 0x37) {
      let octal = byte - 0x30;
      let count = 1;

      while (
        count < 3 &&
        this.position < this.data.length
      ) {
        const next = this.data[this.position];

        if (next < 0x30 || next > 0x37) {
          break;
        }

        octal = (octal << 3) | (next - 0x30);

        this.position++;
        count++;
      }

      bytes.push(octal & 0xff);
    }
  }

  // -----------------------------------
  // Hexadecimal strings
  // -----------------------------------

  private readHexString(): PdfContentValue {
    this.position++;

    const hex: number[] = [];

    while (this.position < this.data.length) {
      const byte = this.data[this.position++];

      if (byte === 0x3e) {
        break;
      }

      if (WHITE_SPACE.has(byte)) {
        continue;
      }

      const value = this.hexValue(byte);

      if (value < 0) {
        if (this.options.strict) {
          throw new Error(
            "Invalid hexadecimal PDF string",
          );
        }

        continue;
      }

      hex.push(value);
    }

    if (hex.length % 2 !== 0) {
      hex.push(0);
    }

    const bytes = new Uint8Array(hex.length / 2);

    for (let i = 0; i < hex.length; i += 2) {
      bytes[i / 2] =
        (hex[i] << 4) | hex[i + 1];
    }

    return {
      type: "string",
      value: bytes,
    };
  }

  private hexValue(byte: number): number {
    if (byte >= 0x30 && byte <= 0x39) {
      return byte - 0x30;
    }

    if (byte >= 0x41 && byte <= 0x46) {
      return byte - 0x41 + 10;
    }

    if (byte >= 0x61 && byte <= 0x66) {
      return byte - 0x61 + 10;
    }

    return -1;
  }

  // -----------------------------------
  // Arrays
  // -----------------------------------

  private readArray(
    depth: number,
  ): PdfContentValue {
    this.position++;

    const items: PdfContentValue[] = [];

    while (this.position < this.data.length) {
      this.skipWhitespaceAndComments();

      if (this.data[this.position] === 0x5d) {
        this.position++;

        return {
          type: "array",
          items,
        };
      }

      const value = this.readValue(depth);

      if (value) {
        items.push(value);
      }
    }

    if (this.options.strict) {
      throw new Error(
        "Unterminated PDF content array",
      );
    }

    return {
      type: "array",
      items,
    };
  }

  // -----------------------------------
  // Dictionaries
  // -----------------------------------

  private readDictionary(
    depth: number,
  ): PdfContentValue {
    this.position += 2;

    const entries = new Map<
      string,
      PdfContentValue
    >();

    while (this.position < this.data.length) {
      this.skipWhitespaceAndComments();

      if (
        this.data[this.position] === 0x3e &&
        this.data[this.position + 1] === 0x3e
      ) {
        this.position += 2;

        return {
          type: "dictionary",
          entries,
        };
      }

      const key = this.readValue(depth);

      if (!key || key.type !== "name") {
        if (this.options.strict) {
          throw new Error(
            "PDF content dictionary contains an invalid key",
          );
        }

        break;
      }

      const value = this.readValue(depth);

      if (!value) {
        if (this.options.strict) {
          throw new Error(
            "PDF content dictionary has a missing value",
          );
        }

        break;
      }

      entries.set(key.value, value);
    }

    if (this.options.strict) {
      throw new Error(
        "Unterminated PDF content dictionary",
      );
    }

    return {
      type: "dictionary",
      entries,
    };
  }

  // -----------------------------------
  // Numbers and keywords
  // -----------------------------------

  private readWordOrNumber(): PdfContentValue | undefined {
    const start = this.position;

    while (this.position < this.data.length) {
      const byte = this.data[this.position];

      if (
        WHITE_SPACE.has(byte) ||
        DELIMITERS.has(byte)
      ) {
        break;
      }

      this.position++;
    }

    if (start === this.position) {
      if (this.options.strict) {
        throw new Error(
          `Invalid PDF token at offset ${this.position}`,
        );
      }

      this.position++;
      return undefined;
    }

    const word = Buffer.from(
      this.data.subarray(start, this.position),
    ).toString("latin1");

    if (word === "true") {
      return {
        type: "boolean",
        value: true,
      };
    }

    if (word === "false") {
      return {
        type: "boolean",
        value: false,
      };
    }

    if (word === "null") {
      return {
        type: "null",
      };
    }

    if (
      /^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(word)
    ) {
      const value = Number(word);

      if (!Number.isFinite(value)) {
        throw new Error(
          `Invalid PDF number: ${word}`,
        );
      }

      return {
        type: "number",
        value,
      };
    }

    // Keywords and operators are represented as names
    // internally and recognized by addOperation().
    return {
      type: "name",
      value: word,
    };
  }

  // -----------------------------------
  // Operators
  // -----------------------------------

  private isOperatorToken(
    token: PdfContentValue,
  ): token is Extract<
    PdfContentValue,
    { type: "name" }
  > {
    if (token.type !== "name") {
      return false;
    }

    return this.isKnownOperator(token.value);
  }

  private isKnownOperator(operator: string): boolean {
    return (
      TEXT_OPERATORS.has(operator) ||
      PATH_OPERATORS.has(operator) ||
      IMAGE_OPERATORS.has(operator) ||
      GRAPHICS_OPERATORS.has(operator) ||
      COLOR_OPERATORS.has(operator) ||
      MARKED_CONTENT_OPERATORS.has(operator) ||
      GENERAL_OPERATORS.has(operator)
    );
  }

  private addOperation(
    operator: string,
    position: number,
  ): void {
    this.operations.push({
      operator,
      operands: this.operands,
      position,
    });

    this.operands = [];

    if (
      this.operations.length >
      this.options.maxOperations
    ) {
      throw new Error(
        `PDF content stream exceeds ${this.options.maxOperations} operations`,
      );
    }
  }

  // -----------------------------------
  // Inline images
  // -----------------------------------

  private parseInlineImage(
    position: number,
  ): void {
    const dictionary = new Map<
      string,
      PdfContentValue
    >();

    // Read inline image key/value pairs until ID.
    while (this.position < this.data.length) {
      this.skipWhitespaceAndComments();

      const key = this.readValue(0);

      if (!key) {
        break;
      }

      if (
        key.type === "name" &&
        key.value === "ID"
      ) {
        break;
      }

      if (key.type !== "name") {
        throw new Error(
          "Invalid inline image dictionary key",
        );
      }

      const value = this.readValue(0);

      if (!value) {
        throw new Error(
          "Missing inline image dictionary value",
        );
      }

      dictionary.set(key.value, value);
    }

    // ID must be followed by one whitespace character.
    if (
      this.position < this.data.length &&
      WHITE_SPACE.has(this.data[this.position])
    ) {
      const first = this.data[this.position++];

      if (
        first === 0x0d &&
        this.data[this.position] === 0x0a
      ) {
        this.position++;
      }
    } else if (this.options.strict) {
      throw new Error(
        "Inline image ID is not followed by whitespace",
      );
    }

    const dataStart = this.position;

    const dataEnd = this.findInlineImageEnd(
      dataStart,
    );

    const size = dataEnd - dataStart;

    if (size < 0 || size > this.options.maxInlineImageSize) {
      throw new Error(
        "Inline image exceeds maximum supported size",
      );
    }

    const imageData = this.data.slice(
      dataStart,
      dataEnd,
    );

    this.inlineImages.push({
      dictionary,
      data: imageData,
      position,
    });

    this.position = dataEnd;

    // Consume whitespace and EI operator.
    this.skipWhitespaceAndComments();

    if (
      this.data[this.position] === 0x45 &&
      this.data[this.position + 1] === 0x49
    ) {
      this.position += 2;
    } else if (this.options.strict) {
      throw new Error(
        "Inline image EI marker not found",
      );
    }

    this.operands = [];
  }

  private findInlineImageEnd(start: number): number {
    for (
      let index = start;
      index + 2 < this.data.length;
      index++
    ) {
      if (
        this.data[index] === 0x45 &&
        this.data[index + 1] === 0x49 &&
        WHITE_SPACE.has(this.data[index + 2]) &&
        index > start &&
        WHITE_SPACE.has(this.data[index - 1])
      ) {
        return index;
      }

      if (
        index - start >
        this.options.maxInlineImageSize
      ) {
        throw new Error(
          "Inline image exceeds maximum supported size",
        );
      }
    }

    throw new Error(
      "Could not find the end of PDF inline image",
    );
  }
}

// =====================================
// Operator groups
// =====================================

const GRAPHICS_OPERATORS = new Set([
  "q", "Q", "cm",
  "w", "J", "j", "M", "d",
  "ri", "i", "gs",
]);

const COLOR_OPERATORS = new Set([
  "CS", "cs",
  "SC", "SCN", "sc", "scn",
  "G", "g", "RG", "rg", "K", "k",
]);

const MARKED_CONTENT_OPERATORS = new Set([
  "MP", "DP", "BMC", "BDC", "EMC",
]);

const GENERAL_OPERATORS = new Set([
  "BX", "EX",
]);

// =====================================
// Convenience API
// =====================================

export function parsePdfContentStream(
  data: Uint8Array,
  options: PdfContentStreamOptions = {},
): PdfContentStreamResult {
  const parser = new PdfContentStreamParser(options);

  return parser.parse(data);
}
