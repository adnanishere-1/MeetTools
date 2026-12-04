
/**
 * MeetTools Document Engine
 * PDF Stream Decoder
 *
 * Supports:
 * - FlateDecode / Fl
 * - ASCIIHexDecode / AHx
 * - ASCII85Decode / A85
 * - RunLengthDecode / RL
 * - Chained filters
 * - TIFF Predictor 2 (8-bit)
 * - PNG Predictors 10-15
 *
 * Indirect Filter and DecodeParms references
 * can be resolved through an optional resolver.
 */

import { inflateSync } from "node:zlib";

import {
  MAX_STREAM_SIZE,
  MAX_DECOMPRESSED_STREAM_SIZE,
  MAX_TOTAL_DECOMPRESSED_SIZE,
  MAX_DECOMPRESSION_RATIO,
  MAX_STREAM_FILTERS,
} from "../shared/limits.js";

import {
  PdfStreamError,
  DocumentResourceLimitError,
  UnsupportedPdfFeatureError,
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
  PdfStream,
  PdfReference,
  PdfValue,
} from "../shared/types.js";

// ======================================================
// TYPES
// ======================================================

export type PdfStreamFilter =
  | "FlateDecode"
  | "ASCIIHexDecode"
  | "ASCII85Decode"
  | "RunLengthDecode"
  | "LZWDecode"
  | "DCTDecode"
  | "JPXDecode"
  | "CCITTFaxDecode"
  | "JBIG2Decode"
  | "Crypt"
  | "Unknown";

export interface PdfDecodeParameters {
  predictor?: number;
  colors?: number;
  bitsPerComponent?: number;
  columns?: number;
  earlyChange?: number;
}

export interface PdfStreamDecoderOptions {
  maxOutputSize?: number;
  maxExpansionRatio?: number;
  maxFilters?: number;
  allowUnsupportedFilters?: boolean;
}

/**
 * Compatible with the existing PdfObjectResolver API.
 */
export interface PdfStreamResolver {
  resolve(value: PdfValue): PdfValue;

  getObject(
    reference: PdfReference,
  ): unknown;
}

export interface PdfDecodedStream {
  data: Uint8Array;
  originalSize: number;
  decodedSize: number;
  filters: PdfStreamFilter[];
}

interface InternalDecoderOptions {
  maxOutputSize: number;
  maxExpansionRatio: number;
  maxFilters: number;
  allowUnsupportedFilters: boolean;
}

// ======================================================
// CONSTANTS
// ======================================================

const DEFAULT_MAX_OUTPUT_SIZE =
  MAX_DECOMPRESSED_STREAM_SIZE;

const DEFAULT_MAX_EXPANSION_RATIO =
  MAX_DECOMPRESSION_RATIO;

const DEFAULT_MAX_FILTERS =
  MAX_STREAM_FILTERS;

const FILTER_ALIASES: Record<string, PdfStreamFilter> = {
  FlateDecode: "FlateDecode",
  Fl: "FlateDecode",

  ASCIIHexDecode: "ASCIIHexDecode",
  AHx: "ASCIIHexDecode",

  ASCII85Decode: "ASCII85Decode",
  A85: "ASCII85Decode",

  RunLengthDecode: "RunLengthDecode",
  RL: "RunLengthDecode",

  LZWDecode: "LZWDecode",
  LZW: "LZWDecode",

  DCTDecode: "DCTDecode",
  DCT: "DCTDecode",

  JPXDecode: "JPXDecode",

  CCITTFaxDecode: "CCITTFaxDecode",
  CCF: "CCITTFaxDecode",

  JBIG2Decode: "JBIG2Decode",

  Crypt: "Crypt",
};

// ======================================================
// PDF NULL HELPER
// ======================================================

function isPdfNull(
  value: PdfValue | undefined,
): boolean {
  if (value === null) {
    return true;
  }

  if (typeof value !== "object" || value === null) {
    return false;
  }

  const candidate: unknown = value;
  return (
    typeof candidate === "object" &&
    candidate !== null &&
    "type" in candidate &&
    candidate.type === "null"
  );
}

// ======================================================
// DECODER
// ======================================================

export class PdfStreamDecoder {
  private readonly options: InternalDecoderOptions;

  private readonly resolver?: PdfStreamResolver;

  private totalDecodedBytes = 0;

  constructor(
    options: PdfStreamDecoderOptions = {},
    resolver?: PdfStreamResolver,
  ) {
    this.resolver = resolver;

    this.options = {
      maxOutputSize:
        options.maxOutputSize ??
        DEFAULT_MAX_OUTPUT_SIZE,

      maxExpansionRatio:
        options.maxExpansionRatio ??
        DEFAULT_MAX_EXPANSION_RATIO,

      maxFilters:
        options.maxFilters ??
        DEFAULT_MAX_FILTERS,

      allowUnsupportedFilters:
        options.allowUnsupportedFilters ?? false,
    };

    this.validateOptions();
  }

  // ====================================================
  // OPTIONS VALIDATION
  // ====================================================

  private validateOptions(): void {
    const {
      maxOutputSize,
      maxExpansionRatio,
      maxFilters,
    } = this.options;

    if (
      !Number.isSafeInteger(maxOutputSize) ||
      maxOutputSize <= 0
    ) {
      throw new PdfStreamError(
        "Invalid maximum PDF stream output size.",
      );
    }

    if (
      !Number.isFinite(maxExpansionRatio) ||
      maxExpansionRatio < 1
    ) {
      throw new PdfStreamError(
        "Invalid PDF stream expansion ratio.",
      );
    }

    if (
      !Number.isSafeInteger(maxFilters) ||
      maxFilters < 1
    ) {
      throw new PdfStreamError(
        "Invalid maximum PDF stream filter count.",
      );
    }
  }

  // ====================================================
  // RESOLVE METADATA VALUES
  // ====================================================

  private resolveMetadataValue(
    value: PdfValue,
  ): PdfValue {
    if (!isPdfReference(value)) {
      return value;
    }

    if (!this.resolver) {
      throw new PdfStreamError(
        "PDF stream metadata contains an indirect reference, but no resolver was provided.",
        {
          objectNumber: value.objectNumber,
        },
      );
    }

    try {
      return this.resolver.resolve(value);
    } catch (error) {
      throw new PdfStreamError(
        "Failed to resolve indirect PDF stream metadata.",
        {
          objectNumber: value.objectNumber,
          cause:
            error instanceof Error
              ? error
              : undefined,
        },
      );
    }
  }

  // ====================================================
  // PUBLIC API
  // ====================================================

  decode(stream: PdfStream): Uint8Array {
    return this.decodeWithMetadata(stream).data;
  }

  decodeWithMetadata(
    stream: PdfStream,
  ): PdfDecodedStream {
    this.validateStream(stream);

    const originalSize = stream.data.length;

    if (originalSize > MAX_STREAM_SIZE) {
      throw new PdfStreamError(
        "Compressed PDF stream exceeds the maximum allowed size.",
        {
          details: {
            originalSize,
            maximum: MAX_STREAM_SIZE,
          },
        },
      );
    }

    const filters = this.getFilters(
      stream.dictionary,
    );

    if (filters.length > this.options.maxFilters) {
      throw new DocumentResourceLimitError(
        "PDF stream filters",
        this.options.maxFilters,
        filters.length,
      );
    }

    const parameters = this.getDecodeParameters(
      stream.dictionary,
      filters.length,
    );

    let output = stream.data;

    for (
      let index = 0;
      index < filters.length;
      index++
    ) {
      const filter = filters[index];

      const decodeParams = parameters[index];

      const inputSize = output.length;

      output = this.decodeFilter(
        output,
        filter,
        decodeParams,
      );

      this.validateOutputSize(output);

      this.validateExpansionRatio(
        inputSize,
        output.length,
        `PDF ${filter} decoding`,
      );

      const predictorInputSize = output.length;

      output = this.applyPredictor(
        output,
        filter,
        decodeParams,
      );

      this.validateOutputSize(output);

      this.validateExpansionRatio(
        predictorInputSize,
        output.length,
        "PDF predictor decoding",
      );
    }

    this.recordDecodedSize(output.length);

    stream.decodedData = output;

    return {
      data: output,
      originalSize,
      decodedSize: output.length,
      filters,
    };
  }

  // ====================================================
  // FILTER DISCOVERY
  // ====================================================

  getFilters(
    dictionary: PdfDictionary,
  ): PdfStreamFilter[] {
    let filterValue =
      dictionary.entries.get("Filter");

    if (
      filterValue === undefined ||
      isPdfNull(filterValue)
    ) {
      return [];
    }

    filterValue = this.resolveMetadataValue(
      filterValue,
    );

    const rawFilters = isPdfArray(filterValue)
      ? filterValue.items
      : [filterValue];

    return rawFilters.map((value) => {
      const resolved = this.resolveMetadataValue(
        value,
      );

      if (!isPdfName(resolved)) {
        throw new PdfStreamError(
          "PDF stream filter must be a name.",
        );
      }

      const filter = FILTER_ALIASES[
        resolved.value
      ];

      if (!filter) {
        throw new UnsupportedPdfFeatureError(
          `PDF stream filter /${resolved.value}`,
        );
      }

      return filter;
    });
  }

  // ====================================================
  // DECODE PARAMETERS
  // ====================================================

  private getDecodeParameters(
    dictionary: PdfDictionary,
    filterCount: number,
  ): Array<PdfDecodeParameters | undefined> {
    let value =
      dictionary.entries.get("DecodeParms") ??
      dictionary.entries.get("DP");

    if (
      value === undefined ||
      isPdfNull(value)
    ) {
      return Array(filterCount).fill(undefined);
    }

    value = this.resolveMetadataValue(value);

    if (isPdfArray(value)) {
      if (value.items.length > filterCount) {
        throw new PdfStreamError(
          "PDF DecodeParms array contains more entries than filters.",
        );
      }

      return Array.from(
        { length: filterCount },
        (_, index) => {
          const item = value.items[index];

          if (
            item === undefined ||
            isPdfNull(item)
          ) {
            return undefined;
          }

          const resolved =
            this.resolveMetadataValue(item);

          return this.parseDecodeParameters(
            resolved,
          );
        },
      );
    }

    if (filterCount > 1) {
      throw new PdfStreamError(
        "PDF DecodeParms must be an array when multiple filters are specified.",
      );
    }

    return [
      this.parseDecodeParameters(value),
    ];
  }

  private parseDecodeParameters(
    value: PdfValue | undefined,
  ): PdfDecodeParameters | undefined {
    if (
      value === undefined ||
      isPdfNull(value)
    ) {
      return undefined;
    }

    const resolved = this.resolveMetadataValue(
      value,
    );

    if (!isPdfDictionary(resolved)) {
      throw new PdfStreamError(
        "PDF DecodeParms must be a dictionary or null.",
      );
    }

    const result: PdfDecodeParameters = {
      predictor: this.readParameter(
        resolved,
        "Predictor",
        1,
      ),

      colors: this.readParameter(
        resolved,
        "Colors",
        1,
      ),

      bitsPerComponent: this.readParameter(
        resolved,
        "BitsPerComponent",
        8,
      ),

      columns: this.readParameter(
        resolved,
        "Columns",
        1,
      ),

      earlyChange: this.readParameter(
        resolved,
        "EarlyChange",
        1,
      ),
    };

    this.validateDecodeParameters(result);

    return result;
  }

  private readParameter(
    dictionary: PdfDictionary,
    key: string,
    fallback: number,
  ): number {
    const rawValue =
      dictionary.entries.get(key);

    if (rawValue === undefined) {
      return fallback;
    }

    const value = this.resolveMetadataValue(
      rawValue,
    );

    let number: number | undefined;

    if (
      typeof value === "number" &&
      Number.isFinite(value)
    ) {
      number = value;
    } else if (
      isPdfNumber(value) &&
      Number.isFinite(value.value)
    ) {
      number = value.value;
    }

    if (
      number === undefined ||
      !Number.isSafeInteger(number)
    ) {
      throw new PdfStreamError(
        `Invalid PDF DecodeParms value /${key}.`,
      );
    }

    return number;
  }

  private validateDecodeParameters(
    parameters: PdfDecodeParameters,
  ): void {
    const {
      predictor,
      colors,
      bitsPerComponent,
      columns,
      earlyChange,
    } = parameters;

    if (
      predictor === undefined ||
      predictor < 1 ||
      predictor > 15
    ) {
      throw new PdfStreamError(
        "Invalid PDF Predictor value.",
      );
    }

    if (
      colors === undefined ||
      colors <= 0
    ) {
      throw new PdfStreamError(
        "Invalid PDF Colors value.",
      );
    }

    if (
      columns === undefined ||
      columns <= 0
    ) {
      throw new PdfStreamError(
        "Invalid PDF Columns value.",
      );
    }

    if (
      bitsPerComponent === undefined ||
      ![1, 2, 4, 8, 16].includes(
        bitsPerComponent,
      )
    ) {
      throw new PdfStreamError(
        "Invalid PDF BitsPerComponent value.",
      );
    }

    if (
      earlyChange === undefined ||
      (earlyChange !== 0 && earlyChange !== 1)
    ) {
      throw new PdfStreamError(
        "Invalid PDF EarlyChange value.",
      );
    }

    const rowBits =
      colors * columns * bitsPerComponent;

    if (!Number.isSafeInteger(rowBits)) {
      throw new PdfStreamError(
        "PDF predictor row size exceeds the safe integer range.",
      );
    }
  }

  // ====================================================
  // FILTER DISPATCH
  // ====================================================

  private decodeFilter(
    input: Uint8Array,
    filter: PdfStreamFilter,
    _parameters?: PdfDecodeParameters,
  ): Uint8Array {
    switch (filter) {
      case "FlateDecode":
        return this.decodeFlate(input);

      case "ASCIIHexDecode":
        return this.decodeASCIIHex(input);

      case "ASCII85Decode":
        return this.decodeASCII85(input);

      case "RunLengthDecode":
        return this.decodeRunLength(input);

      case "LZWDecode":
        throw new UnsupportedPdfFeatureError(
          "LZWDecode",
          "LZW PDF stream decoding is not implemented yet.",
        );

      case "DCTDecode":
        throw new UnsupportedPdfFeatureError(
          "DCTDecode",
          "JPEG stream decoding is handled by the image decoder module.",
        );

      case "JPXDecode":
        throw new UnsupportedPdfFeatureError(
          "JPXDecode",
          "JPEG2000 decoding is not implemented yet.",
        );

      case "CCITTFaxDecode":
        throw new UnsupportedPdfFeatureError(
          "CCITTFaxDecode",
          "CCITT image decoding is not implemented yet.",
        );

      case "JBIG2Decode":
        throw new UnsupportedPdfFeatureError(
          "JBIG2Decode",
          "JBIG2 decoding is not implemented yet.",
        );

      case "Crypt":
        throw new UnsupportedPdfFeatureError(
          "Crypt",
          "Encrypted PDF stream decoding is not implemented yet.",
        );

      default:
        throw new UnsupportedPdfFeatureError(
          "Unknown PDF stream filter",
        );
    }
  }

  // ====================================================
  // FLATE DECODE
  // ====================================================

  private decodeFlate(
    input: Uint8Array,
  ): Uint8Array {
    try {
      const output = inflateSync(input, {
        maxOutputLength:
          this.options.maxOutputSize,
      });

      return new Uint8Array(output);
    } catch (error) {
      if (
        error instanceof Error &&
        (
          error.message.toLowerCase().includes(
            "larger than",
          ) ||
          error.message.toLowerCase().includes(
            "maxoutputlength",
          )
        )
      ) {
        throw new DocumentResourceLimitError(
          "Decompressed PDF stream",
          this.options.maxOutputSize,
          this.options.maxOutputSize + 1,
        );
      }

      throw new PdfStreamError(
        "Failed to decompress FlateDecode PDF stream.",
        {
          filter: "FlateDecode",
          cause:
            error instanceof Error
              ? error
              : undefined,
        },
      );
    }
  }

  // ====================================================
  // ASCII HEX DECODE
  // ====================================================

  private decodeASCIIHex(
    input: Uint8Array,
  ): Uint8Array {
    const output: number[] = [];

    let highNibble: number | null = null;

    for (
      let index = 0;
      index < input.length;
      index++
    ) {
      const byte = input[index];

      if (
        byte === 0 ||
        byte === 9 ||
        byte === 10 ||
        byte === 12 ||
        byte === 13 ||
        byte === 32
      ) {
        continue;
      }

      if (byte === 62) {
        break;
      }

      const hex = this.hexValue(byte);

      if (hex < 0) {
        throw new PdfStreamError(
          "Invalid character in ASCIIHexDecode stream.",
          {
            details: {
              offset: index,
            },
          },
        );
      }

      if (highNibble === null) {
        highNibble = hex;
      } else {
        output.push(
          (highNibble << 4) | hex,
        );

        highNibble = null;
      }

      this.checkOutputArray(output);
    }

    if (highNibble !== null) {
      output.push(highNibble << 4);

      this.checkOutputArray(output);
    }

    return Uint8Array.from(output);
  }

  // ====================================================
  // ASCII85 DECODE
  // ====================================================

  private decodeASCII85(
    input: Uint8Array,
  ): Uint8Array {
    const output: number[] = [];

    const group: number[] = [];

    let started = false;

    let ended = false;

    for (
      let index = 0;
      index < input.length;
      index++
    ) {
      const byte = input[index];

      if (
        byte === 0 ||
        byte === 9 ||
        byte === 10 ||
        byte === 12 ||
        byte === 13 ||
        byte === 32
      ) {
        continue;
      }

      if (!started && byte === 60) {
        if (input[index + 1] === 126) {
          index++;
          started = true;
          continue;
        }

        throw new PdfStreamError(
          "Invalid ASCII85 opening marker.",
        );
      }

      started = true;

      if (byte === 126) {
        if (input[index + 1] !== 62) {
          throw new PdfStreamError(
            "Invalid ASCII85 end marker.",
          );
        }

        ended = true;
        break;
      }

      if (byte === 122) {
        if (group.length !== 0) {
          throw new PdfStreamError(
            "Invalid ASCII85 zero abbreviation.",
          );
        }

        output.push(0, 0, 0, 0);

        this.checkOutputArray(output);

        continue;
      }

      if (byte < 33 || byte > 117) {
        throw new PdfStreamError(
          "Invalid character in ASCII85 stream.",
          {
            details: {
              offset: index,
            },
          },
        );
      }

      group.push(byte - 33);

      if (group.length === 5) {
        this.decodeASCII85Group(
          group,
          output,
          4,
        );

        group.length = 0;
      }
    }

    if (!ended) {
      throw new PdfStreamError(
        "ASCII85 stream is missing its end marker.",
      );
    }

    if (group.length === 1) {
      throw new PdfStreamError(
        "Invalid incomplete ASCII85 group.",
      );
    }

    if (group.length > 1) {
      const originalLength = group.length;

      while (group.length < 5) {
        group.push(84);
      }

      this.decodeASCII85Group(
        group,
        output,
        originalLength - 1,
      );
    }

    this.checkOutputArray(output);

    return Uint8Array.from(output);
  }

  private decodeASCII85Group(
    group: number[],
    output: number[],
    bytesToWrite: number,
  ): void {
    let value = 0;

    for (const digit of group) {
      value = value * 85 + digit;
    }

    if (
      !Number.isSafeInteger(value) ||
      value > 0xffffffff
    ) {
      throw new PdfStreamError(
        "ASCII85 group exceeds the valid 32-bit range.",
      );
    }

    const unsigned = value >>> 0;

    const bytes = [
      (unsigned >>> 24) & 0xff,
      (unsigned >>> 16) & 0xff,
      (unsigned >>> 8) & 0xff,
      unsigned & 0xff,
    ];

    for (
      let index = 0;
      index < bytesToWrite;
      index++
    ) {
      output.push(bytes[index]);
    }

    this.checkOutputArray(output);
  }

  // ====================================================
  // RUN LENGTH DECODE
  // ====================================================

  private decodeRunLength(
    input: Uint8Array,
  ): Uint8Array {
    const output: number[] = [];

    let position = 0;

    let ended = false;

    while (position < input.length) {
      const length = input[position++];

      if (length === 128) {
        ended = true;
        break;
      }

      if (length <= 127) {
        const count = length + 1;

        if (
          position + count > input.length
        ) {
          throw new PdfStreamError(
            "RunLengthDecode literal run exceeds stream length.",
          );
        }

        for (
          let index = 0;
          index < count;
          index++
        ) {
          output.push(input[position++]);
        }
      } else {
        if (position >= input.length) {
          throw new PdfStreamError(
            "RunLengthDecode repeat run is missing its byte.",
          );
        }

        const byte = input[position++];

        const count = 257 - length;

        for (
          let index = 0;
          index < count;
          index++
        ) {
          output.push(byte);
        }
      }

      this.checkOutputArray(output);
    }

    if (!ended) {
      throw new PdfStreamError(
        "RunLengthDecode stream has no end-of-data marker.",
      );
    }

    return Uint8Array.from(output);
  }

  // ====================================================
  // PREDICTOR DISPATCH
  // ====================================================

  private applyPredictor(
    input: Uint8Array,
    filter: PdfStreamFilter,
    parameters?: PdfDecodeParameters,
  ): Uint8Array {
    if (filter !== "FlateDecode") {
      return input;
    }

    const predictor =
      parameters?.predictor ?? 1;

    if (predictor === 1) {
      return input;
    }

    if (predictor === 2) {
      return this.decodeTiffPredictor(
        input,
        parameters,
      );
    }

    if (
      predictor >= 10 &&
      predictor <= 15
    ) {
      return this.decodePngPredictor(
        input,
        parameters,
      );
    }

    throw new UnsupportedPdfFeatureError(
      `PDF predictor ${predictor}`,
    );
  }

  // ====================================================
  // TIFF PREDICTOR 2
  // ====================================================

  private decodeTiffPredictor(
    input: Uint8Array,
    parameters?: PdfDecodeParameters,
  ): Uint8Array {
    const colors = parameters?.colors ?? 1;

    const bits =
      parameters?.bitsPerComponent ?? 8;

    const columns = parameters?.columns ?? 1;

    if (
      !Number.isSafeInteger(colors) ||
      !Number.isSafeInteger(columns) ||
      colors <= 0 ||
      columns <= 0
    ) {
      throw new PdfStreamError(
        "Invalid TIFF predictor parameters.",
      );
    }

    if (bits !== 8) {
      throw new UnsupportedPdfFeatureError(
        `TIFF predictor with ${bits}-bit components`,
        "Currently only 8-bit TIFF predictor components are supported.",
      );
    }

    const rowLength = colors * columns;

    if (
      !Number.isSafeInteger(rowLength) ||
      rowLength <= 0
    ) {
      throw new PdfStreamError(
        "Invalid TIFF predictor row length.",
      );
    }

    if (rowLength > this.options.maxOutputSize) {
      throw new DocumentResourceLimitError(
        "TIFF predictor row",
        this.options.maxOutputSize,
        rowLength,
      );
    }

    if (input.length % rowLength !== 0) {
      throw new PdfStreamError(
        "TIFF predictor data does not contain complete rows.",
      );
    }

    const output = new Uint8Array(input);

    for (
      let row = 0;
      row < output.length;
      row += rowLength
    ) {
      for (
        let column = colors;
        column < rowLength;
        column++
      ) {
        const index = row + column;

        output[index] = (
          output[index] +
          output[index - colors]
        ) & 0xff;
      }
    }

    return output;
  }

  // ====================================================
  // PNG PREDICTORS 10-15
  // ====================================================

  private decodePngPredictor(
    input: Uint8Array,
    parameters?: PdfDecodeParameters,
  ): Uint8Array {
    const colors = parameters?.colors ?? 1;

    const bits =
      parameters?.bitsPerComponent ?? 8;

    const columns = parameters?.columns ?? 1;

    const predictor =
      parameters?.predictor ?? 15;

    if (
      !Number.isSafeInteger(colors) ||
      !Number.isSafeInteger(columns) ||
      colors <= 0 ||
      columns <= 0
    ) {
      throw new PdfStreamError(
        "Invalid PNG predictor parameters.",
      );
    }

    if (![1, 2, 4, 8, 16].includes(bits)) {
      throw new UnsupportedPdfFeatureError(
        `PNG predictor with ${bits}-bit components`,
      );
    }

    const rowBits =
      colors * columns * bits;

    if (!Number.isSafeInteger(rowBits)) {
      throw new PdfStreamError(
        "PNG predictor row size exceeds the safe integer range.",
      );
    }

    const rowLength = Math.ceil(
      rowBits / 8,
    );

    const bytesPerPixel = Math.max(
      1,
      Math.ceil((colors * bits) / 8),
    );

    // Predictor 15 stores a filter byte per row.
    // Predictors 10-14 use a fixed filter and
    // do not store a filter byte in the data.

    const hasRowFilterByte = predictor === 15;

    const encodedRowLength =
      rowLength + (hasRowFilterByte ? 1 : 0);

    if (
      !Number.isSafeInteger(encodedRowLength) ||
      encodedRowLength <= 0
    ) {
      throw new PdfStreamError(
        "Invalid PNG predictor row length.",
      );
    }

    if (
      input.length % encodedRowLength !== 0
    ) {
      throw new PdfStreamError(
        "PNG predictor data contains incomplete rows.",
      );
    }

    const rowCount =
      input.length / encodedRowLength;

    const outputLength =
      rowCount * rowLength;

    if (
      !Number.isSafeInteger(outputLength) ||
      outputLength > this.options.maxOutputSize
    ) {
      throw new DocumentResourceLimitError(
        "PNG predictor output",
        this.options.maxOutputSize,
        outputLength,
      );
    }

    const output = new Uint8Array(
      outputLength,
    );

    let inputOffset = 0;

    for (
      let row = 0;
      row < rowCount;
      row++
    ) {
      const filterType = hasRowFilterByte
        ? input[inputOffset++]
        : predictor - 10;

      if (
        !Number.isInteger(filterType) ||
        filterType < 0 ||
        filterType > 4
      ) {
        throw new PdfStreamError(
          `Invalid PNG predictor filter type: ${filterType}`,
        );
      }

      const rowOffset = row * rowLength;

      for (
        let column = 0;
        column < rowLength;
        column++
      ) {
        const raw = input[inputOffset++];

        const left =
          column >= bytesPerPixel
            ? output[
                rowOffset +
                column -
                bytesPerPixel
              ]
            : 0;

        const up =
          row > 0
            ? output[
                rowOffset +
                column -
                rowLength
              ]
            : 0;

        const upperLeft =
          row > 0 &&
          column >= bytesPerPixel
            ? output[
                rowOffset +
                column -
                rowLength -
                bytesPerPixel
              ]
            : 0;

        let value: number;

        switch (filterType) {
          case 0:
            value = raw;
            break;

          case 1:
            value = raw + left;
            break;

          case 2:
            value = raw + up;
            break;

          case 3:
            value =
              raw +
              Math.floor(
                (left + up) / 2,
              );
            break;

          case 4:
            value =
              raw +
              this.paethPredictor(
                left,
                up,
                upperLeft,
              );
            break;

          default:
            throw new PdfStreamError(
              "Unsupported PNG predictor filter.",
            );
        }

        output[
          rowOffset + column
        ] = value & 0xff;
      }
    }

    return output;
  }

  private paethPredictor(
    left: number,
    up: number,
    upperLeft: number,
  ): number {
    const prediction =
      left + up - upperLeft;

    const distanceLeft = Math.abs(
      prediction - left,
    );

    const distanceUp = Math.abs(
      prediction - up,
    );

    const distanceUpperLeft = Math.abs(
      prediction - upperLeft,
    );

    if (
      distanceLeft <= distanceUp &&
      distanceLeft <= distanceUpperLeft
    ) {
      return left;
    }

    if (
      distanceUp <= distanceUpperLeft
    ) {
      return up;
    }

    return upperLeft;
  }

  // ====================================================
  // STREAM VALIDATION
  // ====================================================

  private validateStream(
    stream: PdfStream,
  ): void {
    if (
      !stream ||
      !(stream.data instanceof Uint8Array) ||
      !isPdfDictionary(stream.dictionary)
    ) {
      throw new PdfStreamError(
        "Invalid PDF stream supplied to decoder.",
      );
    }
  }

  // ====================================================
  // OUTPUT SIZE VALIDATION
  // ====================================================

  private validateOutputSize(
    output: Uint8Array,
  ): void {
    if (
      output.length >
      this.options.maxOutputSize
    ) {
      throw new DocumentResourceLimitError(
        "Decompressed PDF stream",
        this.options.maxOutputSize,
        output.length,
      );
    }
  }

  private checkOutputArray(
    output: number[],
  ): void {
    if (
      output.length >
      this.options.maxOutputSize
    ) {
      throw new DocumentResourceLimitError(
        "Decoded PDF stream",
        this.options.maxOutputSize,
        output.length,
      );
    }
  }

  // ====================================================
  // EXPANSION RATIO VALIDATION
  // ====================================================

  private validateExpansionRatio(
    inputSize: number,
    outputSize: number,
    label: string,
  ): void {
    if (outputSize === 0) {
      return;
    }

    if (inputSize === 0) {
      throw new DocumentResourceLimitError(
        label,
        0,
        outputSize,
      );
    }

    const ratio = outputSize / inputSize;

    if (
      ratio > this.options.maxExpansionRatio
    ) {
      throw new DocumentResourceLimitError(
        `${label} expansion ratio`,
        this.options.maxExpansionRatio,
        ratio,
      );
    }
  }

  // ====================================================
  // TOTAL DECOMPRESSION LIMIT
  // ====================================================

  private recordDecodedSize(
    size: number,
  ): void {
    const nextTotal =
      this.totalDecodedBytes + size;

    if (
      !Number.isSafeInteger(nextTotal) ||
      nextTotal >
      MAX_TOTAL_DECOMPRESSED_SIZE
    ) {
      throw new DocumentResourceLimitError(
        "Total decompressed PDF data",
        MAX_TOTAL_DECOMPRESSED_SIZE,
        nextTotal,
      );
    }

    this.totalDecodedBytes = nextTotal;
  }

  // ====================================================
  // HEX HELPER
  // ====================================================

  private hexValue(
    byte: number,
  ): number {
    if (
      byte >= 48 &&
      byte <= 57
    ) {
      return byte - 48;
    }

    if (
      byte >= 65 &&
      byte <= 70
    ) {
      return byte - 55;
    }

    if (
      byte >= 97 &&
      byte <= 102
    ) {
      return byte - 87;
    }

    return -1;
  }
}

// ======================================================
// CONVENIENCE FUNCTIONS
// ======================================================

export function decodePdfStream(
  stream: PdfStream,
  options?: PdfStreamDecoderOptions,
  resolver?: PdfStreamResolver,
): Uint8Array {
  const decoder = new PdfStreamDecoder(
    options,
    resolver,
  );

  return decoder.decode(stream);
}

export function decodePdfStreamWithMetadata(
  stream: PdfStream,
  options?: PdfStreamDecoderOptions,
  resolver?: PdfStreamResolver,
): PdfDecodedStream {
  const decoder = new PdfStreamDecoder(
    options,
    resolver,
  );

  return decoder.decodeWithMetadata(stream);
}
