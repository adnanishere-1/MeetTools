
/**
 * MeetTools Document Engine
 * PDF Lexer
 *
 * Converts raw PDF bytes into lexical tokens.
 *
 * Supported tokens:
 * - Numbers
 * - Names
 * - Literal strings
 * - Hexadecimal strings
 * - Keywords and operators
 * - Boolean and null keywords
 * - Array delimiters
 * - Dictionary delimiters
 * - Brace delimiters
 *
 * No PDF.js, PDFium, Poppler or third-party PDF library.
 */

import {
  MAX_TOKEN_LENGTH,
  MAX_LITERAL_STRING_LENGTH,
  MAX_HEX_STRING_LENGTH,
  MAX_PDF_NESTING_DEPTH,
} from "../shared/limits.js";

import {
  PdfParseError,
} from "../shared/errors.js";

import type {
  PdfName,
  PdfString,
} from "../shared/types.js";

// ======================================================
// TOKEN TYPES
// ======================================================

export type PdfTokenType =
  | "number"
  | "name"
  | "string"
  | "hex-string"
  | "keyword"
  | "array-start"
  | "array-end"
  | "dictionary-start"
  | "dictionary-end"
  | "brace-start"
  | "brace-end";

export interface PdfToken {
  type: PdfTokenType;

  value:
    | number
    | PdfName
    | PdfString
    | string;

  start: number;
  end: number;

  raw?: string;
}

// ======================================================
// CONSTANTS
// ======================================================

const WHITESPACE = new Set([
  0,
  9,
  10,
  12,
  13,
  32,
]);

const DELIMITERS = new Set([
  40,  // (
  41,  // )
  60,  // <
  62,  // >
  91,  // [
  93,  // ]
  123, // {
  125, // }
  47,  // /
  37,  // %
]);

const NUMBER_PATTERN =
  /^[+-]?(?:\d+\.?\d*|\.\d+)$/;

const HEX_PATTERN =
  /^[0-9a-fA-F]$/;

// ======================================================
// PDF LEXER
// ======================================================

export class PdfLexer {
  private readonly data: Uint8Array;

  private position = 0;

  private cachedToken:
    | PdfToken
    | null
    | undefined;

  constructor(
    data: Uint8Array,
    startPosition = 0,
  ) {
    if (!(data instanceof Uint8Array)) {
      throw new PdfParseError(
        "PDF lexer requires a Uint8Array input.",
      );
    }

    if (
      !Number.isSafeInteger(startPosition) ||
      startPosition < 0 ||
      startPosition > data.length
    ) {
      throw new PdfParseError(
        "Invalid PDF lexer starting position.",
        {
          offset: startPosition,
        },
      );
    }

    this.data = data;
    this.position = startPosition;
  }

  // ====================================================
  // PUBLIC API
  // ====================================================

  get currentPosition(): number {
    return this.position;
  }

  get length(): number {
    return this.data.length;
  }

  get isEOF(): boolean {
    return this.position >= this.data.length;
  }

  peekToken(): PdfToken | null {
    if (this.cachedToken === undefined) {
      this.cachedToken = this.readNextToken();
    }

    return this.cachedToken;
  }

  nextToken(): PdfToken | null {
    if (this.cachedToken !== undefined) {
      const token = this.cachedToken;

      this.cachedToken = undefined;

      return token;
    }

    return this.readNextToken();
  }

  /**
   * Moves the lexer to an absolute byte position.
   *
   * This is useful when a parser has to skip
   * binary content and resume lexical parsing.
   *
   * Any cached token is discarded.
   */
  setPosition(position: number): void {
    if (
      !Number.isSafeInteger(position) ||
      position < 0 ||
      position > this.data.length
    ) {
      throw new PdfParseError(
        "Invalid PDF lexer position.",
        {
          offset: position,
        },
      );
    }

    this.position = position;
    this.cachedToken = undefined;
  }

  /**
   * Returns a copy of raw bytes from the source.
   *
   * Does not change the current lexer position.
   */
  readBytes(
    start: number,
    length: number,
  ): Uint8Array {
    if (
      !Number.isSafeInteger(start) ||
      !Number.isSafeInteger(length) ||
      start < 0 ||
      length < 0 ||
      start + length > this.data.length
    ) {
      throw new PdfParseError(
        "Invalid PDF byte range.",
        {
          offset: start,
          details: {
            length,
            dataLength: this.data.length,
          },
        },
      );
    }

    return this.data.slice(
      start,
      start + length,
    );
  }

  expectToken(
    expectedType: PdfTokenType,
  ): PdfToken {
    const token = this.nextToken();

    if (
      !token ||
      token.type !== expectedType
    ) {
      throw new PdfParseError(
        `Expected PDF token "${expectedType}".`,
        {
          offset:
            token?.start ?? this.position,
          details: {
            expected: expectedType,
            received: token?.type ?? "EOF",
          },
        },
      );
    }

    return token;
  }

  expectKeyword(
    keyword: string,
  ): PdfToken {
    const token = this.nextToken();

    if (
      !token ||
      token.type !== "keyword" ||
      token.value !== keyword
    ) {
      throw new PdfParseError(
        `Expected PDF keyword "${keyword}".`,
        {
          offset:
            token?.start ?? this.position,
          details: {
            expected: keyword,
            received: token?.value ?? "EOF",
          },
        },
      );
    }

    return token;
  }

  skipWhitespaceAndComments(): void {
    this.skipIgnoredData();
  }

  // ====================================================
  // TOKEN DISPATCH
  // ====================================================

  private readNextToken(): PdfToken | null {
    this.skipIgnoredData();

    if (this.isEOF) {
      return null;
    }

    const start = this.position;
    const byte = this.readByte();

    switch (byte) {
      case 40: // (
        return this.readLiteralString(start);

      case 41: // )
        throw this.createSyntaxError(
          "Unexpected closing parenthesis.",
          start,
        );

      case 47: // /
        return this.readName(start);

      case 91: // [
        return this.createToken(
          "array-start",
          "[",
          start,
        );

      case 93: // ]
        return this.createToken(
          "array-end",
          "]",
          start,
        );

      case 123: // {
        return this.createToken(
          "brace-start",
          "{",
          start,
        );

      case 125: // }
        return this.createToken(
          "brace-end",
          "}",
          start,
        );

      case 60: // <
        if (this.peekByte() === 60) {
          this.position++;

          return this.createToken(
            "dictionary-start",
            "<<",
            start,
          );
        }

        return this.readHexString(start);

      case 62: // >
        if (this.peekByte() === 62) {
          this.position++;

          return this.createToken(
            "dictionary-end",
            ">>",
            start,
          );
        }

        throw this.createSyntaxError(
          "Unexpected greater-than delimiter.",
          start,
        );

      default:
        if (byte === undefined) {
          throw this.createSyntaxError(
            "Unexpected end of file while reading token.",
            start,
          );
        }

        return this.readRegularToken(
          start,
          byte,
        );
    }
  }

  // ====================================================
  // WHITESPACE AND COMMENTS
  // ====================================================

  private skipIgnoredData(): void {
    while (!this.isEOF) {
      const byte = this.peekByte();

      if (byte === undefined) {
        return;
      }

      if (WHITESPACE.has(byte)) {
        this.position++;
        continue;
      }

      if (byte === 37) {
        this.skipComment();
        continue;
      }

      break;
    }
  }

  private skipComment(): void {
    while (!this.isEOF) {
      const byte = this.readByte();

      if (
        byte === 10 ||
        byte === 13
      ) {
        return;
      }
    }
  }

  // ====================================================
  // NAME OBJECTS
  // ====================================================

  private readName(
    start: number,
  ): PdfToken {
    const bytes: number[] = [];

    while (!this.isEOF) {
      const byte = this.peekByte();

      if (
        byte === undefined ||
        WHITESPACE.has(byte) ||
        DELIMITERS.has(byte)
      ) {
        break;
      }

      this.position++;

      if (byte === 35) {
        // #xx represents one hexadecimal byte.

        const first = this.readByte();
        const second = this.readByte();

        if (
          first === undefined ||
          second === undefined
        ) {
          throw this.createSyntaxError(
            "Incomplete hexadecimal escape in PDF name.",
            this.position,
          );
        }

        const firstChar =
          String.fromCharCode(first);

        const secondChar =
          String.fromCharCode(second);

        if (
          !HEX_PATTERN.test(firstChar) ||
          !HEX_PATTERN.test(secondChar)
        ) {
          throw this.createSyntaxError(
            "Invalid hexadecimal escape in PDF name.",
            this.position - 2,
          );
        }

        bytes.push(
          parseInt(
            firstChar + secondChar,
            16,
          ),
        );
      } else {
        bytes.push(byte);
      }

      this.checkTokenLength(
        bytes.length,
        MAX_TOKEN_LENGTH,
        start,
      );
    }

    const value = this.bytesToLatin1(bytes);

    return this.createToken(
      "name",
      {
        type: "name",
        value,
      },
      start,
      `/${value}`,
    );
  }

  // ====================================================
  // LITERAL STRINGS
  // ====================================================

  private readLiteralString(
    start: number,
  ): PdfToken {
    const output: number[] = [];

    let depth = 1;

    while (!this.isEOF) {
      const byte = this.readByte();

      if (byte === undefined) {
        break;
      }

      if (byte === 40) {
        // Nested opening parenthesis.

        depth++;

        if (
          depth > MAX_PDF_NESTING_DEPTH
        ) {
          throw this.createSyntaxError(
            "PDF literal string nesting limit exceeded.",
            this.position,
          );
        }

        output.push(byte);
      } else if (byte === 41) {
        // Closing parenthesis.

        depth--;

        if (depth === 0) {
          const value: PdfString = {
            type: "string",
            value: Uint8Array.from(output),
            encoding: "literal",
          };

          return this.createToken(
            "string",
            value,
            start,
          );
        }

        output.push(byte);
      } else if (byte === 92) {
        // Escape sequences.

        this.readLiteralEscape(
          output,
          start,
        );
      } else {
        output.push(byte);
      }

      this.checkTokenLength(
        output.length,
        MAX_LITERAL_STRING_LENGTH,
        start,
      );
    }

    throw this.createSyntaxError(
      "Unterminated PDF literal string.",
      start,
    );
  }

  private readLiteralEscape(
    output: number[],
    start: number,
  ): void {
    const byte = this.readByte();

    if (byte === undefined) {
      return;
    }

    switch (byte) {
      case 110: // n
        output.push(10);
        return;

      case 114: // r
        output.push(13);
        return;

      case 116: // t
        output.push(9);
        return;

      case 98: // b
        output.push(8);
        return;

      case 102: // f
        output.push(12);
        return;

      case 40: // (
        output.push(40);
        return;

      case 41: // )
        output.push(41);
        return;

      case 92: // \
        output.push(92);
        return;

      case 13:
        // Backslash followed by CR or CRLF.

        if (this.peekByte() === 10) {
          this.position++;
        }

        return;

      case 10:
        // Backslash followed by LF.

        return;

      default:
        break;
    }

    // Octal escape: one to three digits (0-7).

    if (
      byte >= 48 &&
      byte <= 55
    ) {
      let octal =
        String.fromCharCode(byte);

      for (let i = 0; i < 2; i++) {
        const next = this.peekByte();

        if (
          next === undefined ||
          next < 48 ||
          next > 55
        ) {
          break;
        }

        const digit = this.readByte();

        if (digit === undefined) {
          break;
        }

        octal += String.fromCharCode(digit);
      }

      const value = parseInt(octal, 8);

      output.push(value & 0xff);

      return;
    }

    // Unknown escape sequences represent
    // the escaped character itself.

    output.push(byte);

    this.checkTokenLength(
      output.length,
      MAX_LITERAL_STRING_LENGTH,
      start,
    );
  }

  // ====================================================
  // HEXADECIMAL STRINGS
  // ====================================================

  private readHexString(
    start: number,
  ): PdfToken {
    const hexBytes: number[] = [];

    while (!this.isEOF) {
      const byte = this.readByte();

      if (byte === undefined) {
        break;
      }

      if (byte === 62) {
        // Closing angle bracket.

        // An odd final nibble is padded
        // with a zero low nibble.

        if (hexBytes.length % 2 !== 0) {
          hexBytes.push(48);
        }

        const output = new Uint8Array(
          hexBytes.length / 2,
        );

        for (
          let i = 0;
          i < hexBytes.length;
          i += 2
        ) {
          const high = this.hexValue(
            hexBytes[i],
          );

          const low = this.hexValue(
            hexBytes[i + 1],
          );

          output[i / 2] =
            (high << 4) | low;
        }

        const value: PdfString = {
          type: "string",
          value: output,
          encoding: "hex",
        };

        return this.createToken(
          "hex-string",
          value,
          start,
        );
      }

      if (WHITESPACE.has(byte)) {
        continue;
      }

      const character =
        String.fromCharCode(byte);

      if (!HEX_PATTERN.test(character)) {
        throw this.createSyntaxError(
          "Invalid character inside PDF hexadecimal string.",
          this.position - 1,
        );
      }

      hexBytes.push(byte);

      this.checkTokenLength(
        hexBytes.length,
        MAX_HEX_STRING_LENGTH,
        start,
      );
    }

    throw this.createSyntaxError(
      "Unterminated PDF hexadecimal string.",
      start,
    );
  }

  // ====================================================
  // NUMBERS AND KEYWORDS
  // ====================================================

  private readRegularToken(
    start: number,
    firstByte: number,
  ): PdfToken {
    const bytes: number[] = [
      firstByte,
    ];

    while (!this.isEOF) {
      const byte = this.peekByte();

      if (
        byte === undefined ||
        WHITESPACE.has(byte) ||
        DELIMITERS.has(byte)
      ) {
        break;
      }

      const nextByte = this.readByte();

      if (nextByte === undefined) {
        break;
      }

      bytes.push(nextByte);

      this.checkTokenLength(
        bytes.length,
        MAX_TOKEN_LENGTH,
        start,
      );
    }

    const raw = this.bytesToLatin1(bytes);

    if (NUMBER_PATTERN.test(raw)) {
      const value = Number(raw);

      if (!Number.isFinite(value)) {
        throw this.createSyntaxError(
          "Invalid PDF numeric value.",
          start,
        );
      }

      return this.createToken(
        "number",
        value,
        start,
        raw,
      );
    }

    // Keywords include:
    // true, false, null, R, obj, endobj,
    // stream, endstream and content operators
    // such as BT, ET, Tj, TJ, cm, Do, S and f.

    return this.createToken(
      "keyword",
      raw,
      start,
      raw,
    );
  }

  // ====================================================
  // TOKEN HELPERS
  // ====================================================

  private createToken(
    type: PdfTokenType,
    value: PdfToken["value"],
    start: number,
    raw?: string,
  ): PdfToken {
    return {
      type,
      value,
      start,
      end: this.position,
      ...(raw !== undefined ? { raw } : {}),
    };
  }

  private checkTokenLength(
    length: number,
    maximum: number,
    offset: number,
  ): void {
    if (length > maximum) {
      throw new PdfParseError(
        "PDF token exceeds the configured size limit.",
        {
          offset,
          details: {
            tokenLength: length,
            maximumLength: maximum,
          },
        },
      );
    }
  }

  private createSyntaxError(
    message: string,
    offset: number,
  ): PdfParseError {
    return new PdfParseError(
      message,
      { offset },
    );
  }

  // ====================================================
  // BYTE HELPERS
  // ====================================================

  private readByte(): number | undefined {
    if (this.position >= this.data.length) {
      return undefined;
    }

    return this.data[this.position++];
  }

  private peekByte(): number | undefined {
    if (this.position >= this.data.length) {
      return undefined;
    }

    return this.data[this.position];
  }

  private hexValue(
    byte: number,
  ): number {
    return parseInt(
      String.fromCharCode(byte),
      16,
    );
  }

  private bytesToLatin1(
    bytes: number[],
  ): string {
    let result = "";

    const chunkSize = 8192;

    for (
      let i = 0;
      i < bytes.length;
      i += chunkSize
    ) {
      const chunk = bytes.slice(
        i,
        i + chunkSize,
      );

      result += String.fromCharCode(
        ...chunk,
      );
    }

    return result;
  }
}

// ======================================================
// CONVENIENCE FUNCTION
// ======================================================

export function tokenizePdf(
  data: Uint8Array,
): PdfToken[] {
  const lexer = new PdfLexer(data);

  const tokens: PdfToken[] = [];

  while (true) {
    const token = lexer.nextToken();

    if (!token) {
      break;
    }

    tokens.push(token);
  }

  return tokens;
}
