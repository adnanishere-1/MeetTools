
/**
 * MeetTools Document Engine
 * Shared Type Definitions
 *
 * Custom PDF parser, renderer and PowerPoint Open XML engine.
 * No PDF.js, PDFium, Poppler or PptxGenJS.
 */

// ======================================================
// PDF BASIC TYPES
// ======================================================

export interface PdfObjectId {
  objectNumber: number;
  generationNumber: number;
}

export interface PdfNumber {
  type: "number";
  value: number;
}

export interface PdfBoolean {
  type: "boolean";
  value: boolean;
}

export interface PdfName {
  type: "name";
  value: string;
}

export interface PdfReference {
  type: "reference";
  objectNumber: number;
  generationNumber: number;
}

export interface PdfString {
  type: "string";
  value: Uint8Array;
  encoding?: "literal" | "hex";
}

export interface PdfArray {
  type: "array";
  items: PdfValue[];
}

export interface PdfDictionary {
  type: "dictionary";
  entries: Map<string, PdfValue>;
}

export interface PdfNull {
  type: "null";
}

export interface PdfStream {
  dictionary: PdfDictionary;
  data: Uint8Array;
  decodedData?: Uint8Array;
}

export type PdfPrimitive =
  | null
  | PdfNumber
  | PdfBoolean
  | PdfName
  | PdfReference
  | PdfString
  | PdfArray
  | PdfDictionary;

export type PdfValue = PdfPrimitive;

// ======================================================
// PDF INDIRECT OBJECTS
// ======================================================

export interface PdfIndirectObject {
  id: PdfObjectId;
  value: PdfValue;
  stream?: PdfStream;
  offset?: number;
  endOffset?: number;
}

export interface PdfCrossReferenceEntry {
  objectNumber: number;
  generationNumber: number;
  offset: number;
  inUse: boolean;
  objectStreamNumber?: number;
  objectStreamIndex?: number;
}

export interface PdfTrailer {
  dictionary: PdfDictionary;
  root?: PdfReference;
  info?: PdfReference;
  encrypt?: PdfReference;
  size?: number;
  previousXrefOffset?: number;
}

// ======================================================
// PDF DOCUMENT
// ======================================================

export interface PdfDocument {
  version: string;

  objects: Map<string, PdfIndirectObject>;

  crossReferences: Map<number, PdfCrossReferenceEntry>;

  trailer: PdfTrailer;

  catalog?: PdfDictionary;

  pages: PdfPage[];

  pageCount: number;

  sourceSize: number;

  isEncrypted: boolean;
}

export interface PdfPage {
  pageNumber: number;

  objectId?: PdfObjectId;

  width: number;
  height: number;

  mediaBox: PdfRectangle;
  cropBox?: PdfRectangle;
  bleedBox?: PdfRectangle;
  trimBox?: PdfRectangle;
  artBox?: PdfRectangle;

  rotation: number;

  resources?: PdfDictionary;

  contents: Uint8Array[];

  annotations?: PdfValue[];
}

// ======================================================
// PDF GEOMETRY
// ======================================================

export interface PdfPoint {
  x: number;
  y: number;
}

export interface PdfRectangle {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PdfMatrix {
  a: number;
  b: number;
  c: number;
  d: number;
  e: number;
  f: number;
}

export interface PdfColor {
  r: number;
  g: number;
  b: number;
  a?: number;
}

export interface PdfBoundingBox {
  xMin: number;
  yMin: number;
  xMax: number;
  yMax: number;
}

// ======================================================
// PDF CONTENT OPERATORS
// ======================================================

export interface PdfContentOperation {
  operator: string;
  operands: PdfValue[];
}

export interface PdfTextState {
  fontName?: string;
  fontSize: number;

  characterSpacing: number;
  wordSpacing: number;

  horizontalScaling: number;
  leading: number;

  rise: number;

  renderingMode: number;
}

export interface PdfGraphicsState {
  ctm: PdfMatrix;

  fillColor: PdfColor;
  strokeColor: PdfColor;

  lineWidth: number;
  lineCap: number;
  lineJoin: number;
  miterLimit: number;

  dashPattern: number[];
  dashPhase: number;

  fillAlpha: number;
  strokeAlpha: number;

  blendMode?: string;

  textState: PdfTextState;
}

// ======================================================
// PDF FONT TYPES
// ======================================================

export interface PdfFont {
  name: string;

  subtype?: string;

  baseFont?: string;

  encoding?: string;

  firstChar?: number;
  lastChar?: number;

  widths: number[];

  defaultWidth: number;

  toUnicodeMap?: Map<number, string>;

  isEmbedded: boolean;

  fontFile?: Uint8Array;
}

export interface PdfGlyph {
  characterCode: number;

  unicode: string;

  width: number;

  x: number;
  y: number;

  fontSize: number;
}

// ======================================================
// PDF IMAGE TYPES
// ======================================================

export type PdfImageColorSpace =
  | "DeviceGray"
  | "DeviceRGB"
  | "DeviceCMYK"
  | "CalGray"
  | "CalRGB"
  | "Lab"
  | "Indexed"
  | "ICCBased"
  | "Separation"
  | "DeviceN"
  | "Pattern"
  | "Unknown";

export type PdfImageFilter =
  | "FlateDecode"
  | "DCTDecode"
  | "JPXDecode"
  | "CCITTFaxDecode"
  | "JBIG2Decode"
  | "RunLengthDecode"
  | "LZWDecode"
  | "ASCII85Decode"
  | "ASCIIHexDecode"
  | "Unknown";

export interface PdfImage {
  width: number;
  height: number;

  bitsPerComponent: number;

  colorSpace: PdfImageColorSpace;

  filters: PdfImageFilter[];

  data: Uint8Array;

  decodedData?: Uint8Array;

  mimeType?: string;

  softMask?: PdfImage;
}

// ======================================================
// RENDERER TYPES
// ======================================================

export interface RenderedPage {
  pageNumber: number;

  width: number;
  height: number;

  pixels: Uint8Array;

  channels: 1 | 3 | 4;

  resolution: number;
}

export interface RenderOptions {
  scale?: number;

  dpi?: number;

  backgroundColor?: PdfColor;

  antialiasing?: boolean;

  maxWidth?: number;

  maxHeight?: number;
}

export interface RenderPath {
  points: PdfPoint[];

  closed: boolean;

  fill?: PdfColor;

  stroke?: PdfColor;

  lineWidth?: number;

  fillRule?: "nonzero" | "evenodd";
}

export interface RenderText {
  text: string;

  x: number;
  y: number;

  fontName: string;
  fontSize: number;

  color: PdfColor;

  rotation?: number;

  bold?: boolean;
  italic?: boolean;
}

export interface RenderImage {
  data: Uint8Array;

  mimeType: string;

  x: number;
  y: number;

  width: number;
  height: number;

  rotation?: number;
}

// ======================================================
// POWERPOINT ELEMENT TYPES
// ======================================================

export type PptxElement =
  | PptxTextElement
  | PptxImageElement
  | PptxShapeElement;

export interface PptxSlide {
  slideNumber: number;

  width: number;
  height: number;

  elements: PptxElement[];

  backgroundColor?: string;
}

export interface PptxTextElement {
  type: "text";

  text: string;

  x: number;
  y: number;

  width: number;
  height: number;

  fontSize: number;

  fontFace?: string;

  color?: string;

  bold?: boolean;
  italic?: boolean;
  underline?: boolean;

  alignment?: "left" | "center" | "right" | "justify";

  verticalAlignment?: "top" | "middle" | "bottom";

  rotation?: number;

  transparency?: number;
}

export interface PptxImageElement {
  type: "image";

  data: Uint8Array;

  mimeType: string;

  x: number;
  y: number;

  width: number;
  height: number;

  rotation?: number;

  transparency?: number;
}

export type PptxShapeType =
  | "rectangle"
  | "roundedRectangle"
  | "ellipse"
  | "line"
  | "triangle"
  | "polygon"
  | "freeform";

export interface PptxShapeElement {
  type: "shape";

  shapeType: PptxShapeType;

  x: number;
  y: number;

  width: number;
  height: number;

  fillColor?: string;

  lineColor?: string;

  lineWidth?: number;

  rotation?: number;

  points?: PdfPoint[];

  transparency?: number;
}

// ======================================================
// POWERPOINT PRESENTATION
// ======================================================

export interface PptxPresentation {
  width: number;
  height: number;

  slides: PptxSlide[];

  title?: string;
  subject?: string;
  author?: string;

  company?: string;

  language?: string;
}

// ======================================================
// CONVERSION TYPES
// ======================================================

export type PdfToPptxMode = "visual" | "editable";

export interface PdfToPptxOptions {
  mode: PdfToPptxMode;

  scale?: number;

  dpi?: number;

  preserveText?: boolean;

  preserveImages?: boolean;

  preserveShapes?: boolean;
}

export interface DocumentConversionResult {
  outputPath: string;

  outputFormat: "pdf" | "pptx";

  pageCount: number;

  fileSize: number;
}

// ======================================================
// INTERNAL ENGINE CONTEXT
// ======================================================

export interface PdfParserContext {
  buffer: Uint8Array;

  position: number;

  objects: Map<string, PdfIndirectObject>;

  crossReferences: Map<number, PdfCrossReferenceEntry>;

  maxNestingDepth: number;

  maxObjects: number;
}

export interface PdfStreamDecodeOptions {
  filters: PdfImageFilter[];

  decodeParms?: PdfDictionary;

  maxOutputSize: number;
}

export interface PdfResourceDictionary {
  fonts: Map<string, PdfFont>;

  images: Map<string, PdfImage>;

  colorSpaces: Map<string, PdfColor>;

  xObjects: Map<string, PdfValue>;
}
