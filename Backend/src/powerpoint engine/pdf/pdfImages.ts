
import {
  MAX_PDF_OBJECTS,
  MAX_STREAM_SIZE,
} from "../shared/limits.js";

import {
  PdfParseError,
  DocumentResourceLimitError,
} from "../shared/errors.js";

import {
  isPdfArray,
  isPdfDictionary,
  isPdfName,
  isPdfReference,
} from "./pdfObjects.js";

import {
  PdfStreamDecoder,
} from "./pdfStreams.js";

import type {
  PdfDictionary,
  PdfIndirectObject,
  PdfReference,
  PdfStream,
  PdfValue,
} from "../shared/types.js";

// =====================================
// Types
// =====================================

export type PdfImageFilter =
  | "FlateDecode"
  | "DCTDecode"
  | "JPXDecode"
  | "CCITTFaxDecode"
  | "JBIG2Decode"
  | "ASCIIHexDecode"
  | "ASCII85Decode"
  | "RunLengthDecode"
  | "Unknown";

export type PdfImageColorSpace =
  | "DeviceGray"
  | "DeviceRGB"
  | "DeviceCMYK"
  | "CalGray"
  | "CalRGB"
  | "Lab"
  | "ICCBased"
  | "Indexed"
  | "Separation"
  | "DeviceN"
  | "Pattern"
  | "Unknown";

export interface PdfImageDecodeParameters {
  predictor?: number;
  colors?: number;
  bitsPerComponent?: number;
  columns?: number;
}

export interface PdfImageInfo {
  name: string;

  objectNumber?: number;
  generationNumber?: number;

  width: number;
  height: number;

  bitsPerComponent?: number;

  colorSpace: PdfImageColorSpace;
  colorSpaceName?: string;

  filters: string[];

  data: Uint8Array;

  mimeType?: string;

  isJpeg: boolean;
  isJpeg2000: boolean;
  isMask: boolean;
  isImageMask: boolean;

  decodeParameters?: PdfImageDecodeParameters;

  decodeArray?: number[];

  interpolate: boolean;

  softMask?: PdfImageInfo;
}

export interface PdfImageOptions {
  maxImages?: number;
  maxImageSize?: number;
  maxTotalImageSize?: number;
  strict?: boolean;
}

export interface PdfImageResolver {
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
  return value !== undefined && isPdfName(value)
    ? value.value
    : undefined;
}

function getNumber(
  value: PdfValue | undefined,
): number | undefined {
  if (
    value === undefined ||
    typeof value !== "object" ||
    value === null ||
    value.type !== "number"
  ) {
    return undefined;
  }

  return Number.isFinite(value.value)
    ? value.value
    : undefined;
}

function getBoolean(
  value: PdfValue | undefined,
  fallback = false,
): boolean {
  if (
    value !== undefined &&
    typeof value === "object" &&
    value !== null &&
    "type" in value &&
    value.type === "boolean" &&
    "value" in value &&
    typeof value.value === "boolean"
  ) {
    return value.value;
  }

  return fallback;
}

function getNumbers(
  value: PdfValue | undefined,
): number[] {
  if (
    value === undefined ||
    !isPdfArray(value)
  ) {
    return [];
  }

  return value.items
    .map(getNumber)
    .filter(
      (item): item is number =>
        item !== undefined,
    );
}

// =====================================
// Color Space
// =====================================

function getColorSpace(
  value: PdfValue | undefined,
  resolver: PdfImageResolver,
): {
  type: PdfImageColorSpace;
  name?: string;
} {
  if (value === undefined) {
    return {
      type: "Unknown",
    };
  }

  const resolved = resolver.resolve(value);

  if (isPdfName(resolved)) {
    const name = resolved.value;

    switch (name) {
      case "DeviceGray":
      case "G":
        return {
          type: "DeviceGray",
          name,
        };

      case "DeviceRGB":
      case "RGB":
        return {
          type: "DeviceRGB",
          name,
        };

      case "DeviceCMYK":
      case "CMYK":
        return {
          type: "DeviceCMYK",
          name,
        };

      default:
        return {
          type: "Unknown",
          name,
        };
    }
  }

  if (isPdfArray(resolved)) {
    const first = resolved.items[0];

    if (!first || !isPdfName(first)) {
      return {
        type: "Unknown",
      };
    }

    const name = first.value;

    switch (name) {
      case "CalGray":
      case "CalRGB":
      case "Lab":
      case "ICCBased":
      case "Indexed":
      case "Separation":
      case "DeviceN":
      case "Pattern":
        return {
          type: name,
          name,
        };

      default:
        return {
          type: "Unknown",
          name,
        };
    }
  }

  return {
    type: "Unknown",
  };
}

// =====================================
// Filter Helpers
// =====================================

function normalizeFilterName(
  name: string,
): string {
  switch (name) {
    case "Fl":
      return "FlateDecode";

    case "DCT":
      return "DCTDecode";

    case "AHx":
      return "ASCIIHexDecode";

    case "A85":
      return "ASCII85Decode";

    case "RL":
      return "RunLengthDecode";

    case "CCF":
      return "CCITTFaxDecode";

    default:
      return name;
  }
}

function getMimeType(
  filters: string[],
): string | undefined {
  if (filters.includes("DCTDecode")) {
    return "image/jpeg";
  }

  if (filters.includes("JPXDecode")) {
    return "image/jp2";
  }

  if (filters.includes("JBIG2Decode")) {
    return "image/jbig2";
  }

  return undefined;
}

// =====================================
// Image Parser
// =====================================

export class PdfImagesParser {
  private readonly resolver: PdfImageResolver;

  private readonly decoder: PdfStreamDecoder;

  private readonly options: Required<PdfImageOptions>;

  private processedImages = 0;

  private totalImageBytes = 0;

  private readonly softMaskStack = new Set<string>();

  constructor(
    resolver: PdfImageResolver,
    decoder: PdfStreamDecoder,
    options: PdfImageOptions = {},
  ) {
    this.resolver = resolver;
    this.decoder = decoder;

    this.options = {
      maxImages:
        options.maxImages ?? MAX_PDF_OBJECTS,

      maxImageSize:
        options.maxImageSize ?? MAX_STREAM_SIZE,

      maxTotalImageSize:
        options.maxTotalImageSize ??
        200 * 1024 * 1024,

      strict:
        options.strict ?? true,
    };

    if (
      !Number.isInteger(this.options.maxImages) ||
      this.options.maxImages < 1
    ) {
      throw new PdfParseError(
        "Maximum PDF image count must be a positive integer.",
      );
    }

    if (
      !Number.isFinite(this.options.maxImageSize) ||
      this.options.maxImageSize < 1
    ) {
      throw new PdfParseError(
        "Maximum PDF image size must be positive.",
      );
    }

    if (
      !Number.isFinite(this.options.maxTotalImageSize) ||
      this.options.maxTotalImageSize < 1
    ) {
      throw new PdfParseError(
        "Maximum total image size must be positive.",
      );
    }
  }

  // -----------------------------------
  // Parse image resources
  // -----------------------------------

  parse(
    xObjects: PdfDictionary,
  ): Map<string, PdfImageInfo> {
    this.processedImages = 0;
    this.totalImageBytes = 0;
    this.softMaskStack.clear();

    const result = new Map<string, PdfImageInfo>();

    for (const [name, value] of xObjects.entries) {
      const reference = isPdfReference(value)
        ? value
        : undefined;

      const object = reference
        ? this.resolver.getObject(reference)
        : undefined;

      if (!object?.stream) {
        if (this.options.strict) {
          throw new PdfParseError(
            `PDF XObject "${name}" is not a valid stream.`,
          );
        }

        continue;
      }

      const subtype = getName(
        getValue(
          object.stream.dictionary,
          "Subtype",
        ),
      );

      if (subtype !== "Image") {
        continue;
      }

      this.processedImages++;

      if (
        this.processedImages >
        this.options.maxImages
      ) {
        throw new DocumentResourceLimitError(
          "PDF images",
          this.options.maxImages,
          this.processedImages,
        );
      }

      try {
        const image = this.parseImage(
          name,
          object,
          reference,
        );

        result.set(name, image);
      } catch (error) {
        if (this.options.strict) {
          throw error;
        }
      }
    }

    return result;
  }

  // -----------------------------------
  // Parse one image
  // -----------------------------------

  parseImage(
    name: string,
    object: PdfIndirectObject,
    reference?: PdfReference,
  ): PdfImageInfo {
    const stream = object.stream;

    if (!stream) {
      throw new PdfParseError(
        `PDF image "${name}" has no stream.`,
      );
    }

    const dictionary = stream.dictionary;

    const width = getNumber(
      getValue(dictionary, "Width"),
    );

    const height = getNumber(
      getValue(dictionary, "Height"),
    );

    if (
      width === undefined ||
      height === undefined ||
      !Number.isInteger(width) ||
      !Number.isInteger(height) ||
      width < 1 ||
      height < 1
    ) {
      throw new PdfParseError(
        `PDF image "${name}" has invalid dimensions.`,
      );
    }

    const bitsPerComponent = getNumber(
      getValue(dictionary, "BitsPerComponent"),
    );

    const isImageMask = getBoolean(
      getValue(dictionary, "ImageMask"),
    );

    const colorSpace = getColorSpace(
      getValue(dictionary, "ColorSpace"),
      this.resolver,
    );

    const filters = this.parseFilters(
      getValue(dictionary, "Filter"),
    );

    const rawData = stream.data;

    if (
      rawData.byteLength >
      this.options.maxImageSize
    ) {
      throw new DocumentResourceLimitError(
        "PDF image compressed size",
        this.options.maxImageSize,
        rawData.byteLength,
      );
    }

    const data = this.decodeImageStream(
      stream,
      filters,
    );

    if (
      data.byteLength >
      this.options.maxImageSize
    ) {
      throw new DocumentResourceLimitError(
        "PDF image decoded size",
        this.options.maxImageSize,
        data.byteLength,
      );
    }

    this.totalImageBytes += data.byteLength;

    if (
      this.totalImageBytes >
      this.options.maxTotalImageSize
    ) {
      throw new DocumentResourceLimitError(
        "Total PDF image data",
        this.options.maxTotalImageSize,
        this.totalImageBytes,
      );
    }

    const decodeParameters =
      this.parseDecodeParameters(
        getValue(dictionary, "DecodeParms"),
      );

    const decodeArray = getNumbers(
      getValue(dictionary, "Decode"),
    );

    const softMaskValue = getValue(
      dictionary,
      "SMask",
    );

    const softMaskReference =
      softMaskValue &&
      isPdfReference(softMaskValue)
        ? softMaskValue
        : undefined;

    return {
      name,

      objectNumber: reference?.objectNumber,
      generationNumber: reference?.generationNumber,

      width,
      height,

      bitsPerComponent,

      colorSpace: colorSpace.type,
      colorSpaceName: colorSpace.name,

      filters,

      data,

      mimeType: getMimeType(filters),

      isJpeg: filters.includes("DCTDecode"),

      isJpeg2000: filters.includes("JPXDecode"),

      isMask: isImageMask,

      isImageMask,

      decodeParameters,

      decodeArray,

      interpolate: getBoolean(
        getValue(dictionary, "Interpolate"),
      ),

      softMask: softMaskReference
        ? this.parseSoftMask(
            softMaskReference,
            `${name}_SMask`,
          )
        : undefined,
    };
  }

  // -----------------------------------
  // Decode image stream
  // -----------------------------------

  private decodeImageStream(
    stream: PdfStream,
    filters: string[],
  ): Uint8Array {
    // Preserve encoded image formats that are
    // intended for direct embedding in PPTX.
    //
    // This applies only when the terminal image
    // filter is the native image codec.
    const terminalFilter =
      filters[filters.length - 1];

    if (
      terminalFilter === "DCTDecode" ||
      terminalFilter === "JPXDecode" ||
      terminalFilter === "CCITTFaxDecode" ||
      terminalFilter === "JBIG2Decode"
    ) {
      if (filters.length === 1) {
        return stream.data;
      }

      // For multiple filters, preceding filters
      // still need decoding before the native codec.
      // The current decoder must support this chain.
      return this.decoder.decode(stream);
    }

    // PdfStreamDecoder.decode() returns Uint8Array.
    // It does not return an object containing data.
    return this.decoder.decode(stream);
  }

  // -----------------------------------
  // Filters
  // -----------------------------------

  private parseFilters(
    value: PdfValue | undefined,
  ): string[] {
    if (value === undefined) {
      return [];
    }

    const resolved = this.resolver.resolve(value);

    if (isPdfName(resolved)) {
      return [
        normalizeFilterName(resolved.value),
      ];
    }

    if (isPdfArray(resolved)) {
      return resolved.items.map((item) => {
        if (!isPdfName(item)) {
          throw new PdfParseError(
            "PDF image filter array contains invalid value.",
          );
        }

        return normalizeFilterName(item.value);
      });
    }

    throw new PdfParseError(
      "PDF image Filter must be a name or array.",
    );
  }

  // -----------------------------------
  // Decode parameters
  // -----------------------------------

  private parseDecodeParameters(
    value: PdfValue | undefined,
  ): PdfImageDecodeParameters | undefined {
    if (value === undefined) {
      return undefined;
    }

    const resolved = this.resolver.resolve(value);

    let dictionary: PdfDictionary | undefined;

    if (isPdfDictionary(resolved)) {
      dictionary = resolved;
    } else if (isPdfArray(resolved)) {
      const first = resolved.items[0];

      if (first && isPdfDictionary(first)) {
        dictionary = first;
      }
    }

    if (!dictionary) {
      return undefined;
    }

    return {
      predictor: getNumber(
        getValue(dictionary, "Predictor"),
      ),

      colors: getNumber(
        getValue(dictionary, "Colors"),
      ),

      bitsPerComponent: getNumber(
        getValue(dictionary, "BitsPerComponent"),
      ),

      columns: getNumber(
        getValue(dictionary, "Columns"),
      ),
    };
  }

  // -----------------------------------
  // Soft masks
  // -----------------------------------

  private parseSoftMask(
    reference: PdfReference,
    name: string,
  ): PdfImageInfo | undefined {
    const objectKey =
      `${reference.objectNumber}:${reference.generationNumber}`;

    // Prevent circular soft-mask references.
    if (this.softMaskStack.has(objectKey)) {
      if (this.options.strict) {
        throw new PdfParseError(
          `Circular PDF soft-mask reference detected: ${name}.`,
        );
      }

      return undefined;
    }

    const object = this.resolver.getObject(reference);

    if (!object?.stream) {
      if (this.options.strict) {
        throw new PdfParseError(
          `PDF soft mask "${name}" is not a valid stream.`,
        );
      }

      return undefined;
    }

    const subtype = getName(
      getValue(
        object.stream.dictionary,
        "Subtype",
      ),
    );

    if (subtype !== "Image") {
      return undefined;
    }

    this.softMaskStack.add(objectKey);

    try {
      const dictionary = object.stream.dictionary;

      const maskDictionary = new Map(
        dictionary.entries,
      );

      // Avoid following another soft-mask chain
      // indefinitely through this object.
      maskDictionary.delete("SMask");

      const safeStream: PdfStream = {
        ...object.stream,

        dictionary: {
          type: "dictionary",
          entries: maskDictionary,
        },
      };

      const safeObject: PdfIndirectObject = {
        ...object,

        stream: safeStream,
      };

      return this.parseImage(
        name,
        safeObject,
        reference,
      );
    } finally {
      this.softMaskStack.delete(objectKey);
    }
  }
}

// =====================================
// Convenience API
// =====================================

export function parsePdfImages(
  xObjects: PdfDictionary,
  resolver: PdfImageResolver,
  decoder: PdfStreamDecoder,
  options: PdfImageOptions = {},
): Map<string, PdfImageInfo> {
  const parser = new PdfImagesParser(
    resolver,
    decoder,
    options,
  );

  return parser.parse(xObjects);
}
