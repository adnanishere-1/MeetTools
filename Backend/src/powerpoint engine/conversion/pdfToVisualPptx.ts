
import { deflateSync } from "node:zlib";
import { PptxZipWriter } from "../pptx/pptxZip.js";

// ======================================================
// TYPES
// ======================================================

export interface PdfVisualPage {
  widthPoints: number;
  heightPoints: number;
  [key: string]: unknown;
}

export interface PdfVisualDocument<TPage extends PdfVisualPage> {
  pages: TPage[];
}

export interface PdfRasterPage {
  width: number;
  height: number;
  data: Uint8Array;
  channels: 1 | 3 | 4;
}

export interface PdfVisualParser<TPage extends PdfVisualPage> {
  parse(input: Uint8Array): Promise<PdfVisualDocument<TPage>>;
}

export interface PdfVisualRenderer<TPage extends PdfVisualPage> {
  render(
    page: TPage,
    options: {
      dpi: number;
      scale: number;
      background: [number, number, number, number];
    }
  ): Promise<PdfRasterPage>;
}

export interface PdfToVisualPptxAdapters<TPage extends PdfVisualPage> {
  parser: PdfVisualParser<TPage>;
  renderer: PdfVisualRenderer<TPage>;
}

export interface PdfToVisualPptxOptions {
  dpi?: number;
  maxPages?: number;
  maxPixelsPerPage?: number;
  maxOutputBytes?: number;
  slideWidthInches?: number;
  slideHeightInches?: number;
  preserveAspectRatio?: boolean;
  background?: [number, number, number];
}

export interface PdfToVisualPptxResult {
  data: Uint8Array;
  filename: string;
  pageCount: number;
  renderedPages: number;
  slideWidthEmu: number;
  slideHeightEmu: number;
  outputSize: number;
}

// ======================================================
// CONSTANTS
// ======================================================

const EMU_PER_INCH = 914400;

const DEFAULT_DPI = 144;
const DEFAULT_MAX_PAGES = 500;
const DEFAULT_MAX_PIXELS_PER_PAGE = 80_000_000;
const DEFAULT_MAX_OUTPUT_BYTES = 1024 * 1024 * 1024;

const DEFAULT_SLIDE_WIDTH = 13.333333;
const DEFAULT_SLIDE_HEIGHT = 7.5;

const PNG_SIGNATURE = Buffer.from([
  0x89, 0x50, 0x4e, 0x47,
  0x0d, 0x0a, 0x1a, 0x0a,
]);

// ======================================================
// ERRORS
// ======================================================

export class PdfToVisualPptxError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PdfToVisualPptxError";
  }
}

export class PdfVisualPageError extends PdfToVisualPptxError {
  constructor(message: string) {
    super(message);
    this.name = "PdfVisualPageError";
  }
}

export class PdfVisualRenderError extends PdfToVisualPptxError {
  constructor(message: string) {
    super(message);
    this.name = "PdfVisualRenderError";
  }
}

// ======================================================
// XML HELPERS
// ======================================================

function xmlDocument(content: string): string {
  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    content
  );
}

// ======================================================
// VALIDATION
// ======================================================

function positiveNumber(value: number, name: string): void {
  if (!Number.isFinite(value) || value <= 0) {
    throw new PdfToVisualPptxError(
      `${name} must be a positive number.`
    );
  }
}

function resolveOptions(
  options: PdfToVisualPptxOptions
): Required<PdfToVisualPptxOptions> {
  const resolved: Required<PdfToVisualPptxOptions> = {
    dpi: options.dpi ?? DEFAULT_DPI,
    maxPages: options.maxPages ?? DEFAULT_MAX_PAGES,
    maxPixelsPerPage:
      options.maxPixelsPerPage ?? DEFAULT_MAX_PIXELS_PER_PAGE,
    maxOutputBytes:
      options.maxOutputBytes ?? DEFAULT_MAX_OUTPUT_BYTES,
    slideWidthInches:
      options.slideWidthInches ?? DEFAULT_SLIDE_WIDTH,
    slideHeightInches:
      options.slideHeightInches ?? DEFAULT_SLIDE_HEIGHT,
    preserveAspectRatio: options.preserveAspectRatio ?? true,
    background: options.background ?? [255, 255, 255],
  };

  positiveNumber(resolved.dpi, "DPI");
  positiveNumber(resolved.slideWidthInches, "Slide width");
  positiveNumber(resolved.slideHeightInches, "Slide height");

  if (!Number.isInteger(resolved.maxPages) || resolved.maxPages < 1) {
    throw new PdfToVisualPptxError("Invalid maximum page count.");
  }

  if (
    !Number.isSafeInteger(resolved.maxPixelsPerPage) ||
    resolved.maxPixelsPerPage < 1
  ) {
    throw new PdfToVisualPptxError(
      "Invalid maximum pixels per page."
    );
  }

  if (
    !Number.isSafeInteger(resolved.maxOutputBytes) ||
    resolved.maxOutputBytes < 1
  ) {
    throw new PdfToVisualPptxError(
      "Invalid maximum output size."
    );
  }

  if (
    !Array.isArray(resolved.background) ||
    resolved.background.length !== 3
  ) {
    throw new PdfToVisualPptxError(
      "Background must contain exactly three RGB values."
    );
  }

  for (const value of resolved.background) {
    if (
      !Number.isInteger(value) ||
      value < 0 ||
      value > 255
    ) {
      throw new PdfToVisualPptxError(
        "Background color values must be between 0 and 255."
      );
    }
  }

  return resolved;
}

// ======================================================
// PNG CRC32
// ======================================================

const PNG_CRC_TABLE = new Uint32Array(256);

function initializePngCrcTable(): void {
  for (let i = 0; i < 256; i++) {
    let value = i;

    for (let j = 0; j < 8; j++) {
      value =
        value & 1
          ? 0xedb88320 ^ (value >>> 1)
          : value >>> 1;
    }

    PNG_CRC_TABLE[i] = value >>> 0;
  }
}

initializePngCrcTable();

function pngCrc32(data: Buffer): number {
  let crc = 0xffffffff;

  for (const byte of data) {
    crc = PNG_CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  }

  return (crc ^ 0xffffffff) >>> 0;
}

// ======================================================
// PNG CHUNK
// ======================================================

function createPngChunk(type: string, data: Buffer): Buffer {
  const typeBuffer = Buffer.from(type, "ascii");

  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);

  const crcInput = Buffer.concat([typeBuffer, data]);

  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(pngCrc32(crcInput), 0);

  return Buffer.concat([length, typeBuffer, data, crc]);
}

// ======================================================
// RASTER VALIDATION
// ======================================================

function validateRaster(
  raster: PdfRasterPage,
  maxPixels: number
): void {
  if (
    !raster ||
    !Number.isInteger(raster.width) ||
    !Number.isInteger(raster.height) ||
    raster.width <= 0 ||
    raster.height <= 0
  ) {
    throw new PdfVisualRenderError(
      "Renderer returned invalid image dimensions."
    );
  }

  if (![1, 3, 4].includes(raster.channels)) {
    throw new PdfVisualRenderError(
      "Unsupported renderer pixel format."
    );
  }

  if (!(raster.data instanceof Uint8Array)) {
    throw new PdfVisualRenderError(
      "Renderer returned invalid pixel data."
    );
  }

  const pixels = raster.width * raster.height;

  if (!Number.isSafeInteger(pixels) || pixels > maxPixels) {
    throw new PdfVisualRenderError(
      "Rendered image exceeds the pixel limit."
    );
  }

  const expectedLength = pixels * raster.channels;

  if (
    !Number.isSafeInteger(expectedLength) ||
    raster.data.length !== expectedLength
  ) {
    throw new PdfVisualRenderError(
      "Renderer returned an invalid pixel buffer."
    );
  }
}

// ======================================================
// RGBA CONVERSION
// ======================================================

function convertToRgba(raster: PdfRasterPage): Buffer {
  const pixels = raster.width * raster.height;
  const output = Buffer.allocUnsafe(pixels * 4);

  for (
    let source = 0, target = 0;
    source < raster.data.length;
    source += raster.channels, target += 4
  ) {
    if (raster.channels === 1) {
      const gray = raster.data[source];

      output[target] = gray;
      output[target + 1] = gray;
      output[target + 2] = gray;
      output[target + 3] = 255;
    } else {
      output[target] = raster.data[source];
      output[target + 1] = raster.data[source + 1];
      output[target + 2] = raster.data[source + 2];
      output[target + 3] =
        raster.channels === 4 ? raster.data[source + 3] : 255;
    }
  }

  return output;
}

// ======================================================
// PNG GENERATOR
// ======================================================

function createPng(raster: PdfRasterPage): Buffer {
  const rgba = convertToRgba(raster);
  const rowBytes = raster.width * 4;

  const scanlines = Buffer.allocUnsafe(
    raster.height * (rowBytes + 1)
  );

  for (let y = 0; y < raster.height; y++) {
    const sourceOffset = y * rowBytes;
    const targetOffset = y * (rowBytes + 1);

    scanlines[targetOffset] = 0;

    rgba.copy(
      scanlines,
      targetOffset + 1,
      sourceOffset,
      sourceOffset + rowBytes
    );
  }

  const header = Buffer.alloc(13);

  header.writeUInt32BE(raster.width, 0);
  header.writeUInt32BE(raster.height, 4);

  header[8] = 8;
  header[9] = 6;
  header[10] = 0;
  header[11] = 0;
  header[12] = 0;

  const compressed = deflateSync(scanlines, { level: 6 });

  return Buffer.concat([
    PNG_SIGNATURE,
    createPngChunk("IHDR", header),
    createPngChunk("IDAT", compressed),
    createPngChunk("IEND", Buffer.alloc(0)),
  ]);
}

// ======================================================
// SLIDE PLACEMENT
// ======================================================

interface SlidePlacement {
  x: number;
  y: number;
  width: number;
  height: number;
}

function calculatePlacement(
  pageWidth: number,
  pageHeight: number,
  slideWidth: number,
  slideHeight: number,
  preserveAspectRatio: boolean
): SlidePlacement {
  if (!preserveAspectRatio) {
    return {
      x: 0,
      y: 0,
      width: slideWidth,
      height: slideHeight,
    };
  }

  const scale = Math.min(
    slideWidth / pageWidth,
    slideHeight / pageHeight
  );

  const width = pageWidth * scale;
  const height = pageHeight * scale;

  return {
    x: (slideWidth - width) / 2,
    y: (slideHeight - height) / 2,
    width,
    height,
  };
}

// ======================================================
// COLOR XML
// ======================================================

function rgbHex(color: [number, number, number]): string {
  return color
    .map((value) => value.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();
}

// ======================================================
// PRESENTATION XML
// ======================================================

function createPresentationXml(
  slideCount: number,
  slideWidth: number,
  slideHeight: number
): string {
  const slideIds = Array.from(
    { length: slideCount },
    (_, index) =>
      `<p:sldId id="${256 + index}" r:id="rId${index + 2}"/>`
  ).join("");

  return xmlDocument(`
<p:presentation
 xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
 xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
 xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:sldMasterIdLst>
    <p:sldMasterId id="2147483648" r:id="rId1"/>
  </p:sldMasterIdLst>
  <p:sldIdLst>${slideIds}</p:sldIdLst>
  <p:sldSz cx="${slideWidth}" cy="${slideHeight}" type="custom"/>
  <p:notesSz cx="6858000" cy="9144000"/>
</p:presentation>`);
}

// ======================================================
// PRESENTATION RELATIONSHIPS
// ======================================================

function createPresentationRels(slideCount: number): string {
  const relationships = Array.from(
    { length: slideCount },
    (_, index) => `
<Relationship
 Id="rId${index + 2}"
 Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide"
 Target="slides/slide${index + 1}.xml"/>`
  ).join("");

  return xmlDocument(`
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship
    Id="rId1"
    Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster"
    Target="slideMasters/slideMaster1.xml"/>
  ${relationships}
</Relationships>`);
}

// ======================================================
// SLIDE XML
// ======================================================

function createSlideXml(
  placement: SlidePlacement,
  background: [number, number, number]
): string {
  const color = rgbHex(background);

  return xmlDocument(`
<p:sld
 xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
 xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
 xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld>
    <p:bg>
      <p:bgPr>
        <a:solidFill>
          <a:srgbClr val="${color}"/>
        </a:solidFill>
        <a:effectLst/>
      </p:bgPr>
    </p:bg>
    <p:spTree>
      <p:nvGrpSpPr>
        <p:cNvPr id="1" name=""/>
        <p:cNvGrpSpPr/>
        <p:nvPr/>
      </p:nvGrpSpPr>
      <p:grpSpPr>
        <a:xfrm>
          <a:off x="0" y="0"/>
          <a:ext cx="0" cy="0"/>
          <a:chOff x="0" y="0"/>
          <a:chExt cx="0" cy="0"/>
        </a:xfrm>
      </p:grpSpPr>
      <p:pic>
        <p:nvPicPr>
          <p:cNvPr id="2" name="PDF Page"/>
          <p:cNvPicPr>
            <a:picLocks noChangeAspect="1"/>
          </p:cNvPicPr>
          <p:nvPr/>
        </p:nvPicPr>
        <p:blipFill>
          <a:blip r:embed="rId2"/>
          <a:stretch>
            <a:fillRect/>
          </a:stretch>
        </p:blipFill>
        <p:spPr>
          <a:xfrm>
            <a:off x="${placement.x}" y="${placement.y}"/>
            <a:ext cx="${placement.width}" cy="${placement.height}"/>
          </a:xfrm>
          <a:prstGeom prst="rect">
            <a:avLst/>
          </a:prstGeom>
        </p:spPr>
      </p:pic>
    </p:spTree>
  </p:cSld>
  <p:clrMapOvr>
    <a:masterClrMapping/>
  </p:clrMapOvr>
</p:sld>`);
}

// ======================================================
// SLIDE RELATIONSHIPS
// ======================================================

function createSlideRels(slideNumber: number): string {
  return xmlDocument(`
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship
    Id="rId1"
    Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout"
    Target="../slideLayouts/slideLayout1.xml"/>
  <Relationship
    Id="rId2"
    Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image"
    Target="../media/image${slideNumber}.png"/>
</Relationships>`);
}

// ======================================================
// SLIDE MASTER
// ======================================================

function createSlideMasterXml(): string {
  return xmlDocument(`
<p:sldMaster
 xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
 xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
 xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
  <p:cSld>
    <p:spTree>
      <p:nvGrpSpPr>
        <p:cNvPr id="1" name=""/>
        <p:cNvGrpSpPr/>
        <p:nvPr/>
      </p:nvGrpSpPr>
      <p:grpSpPr>
        <a:xfrm>
          <a:off x="0" y="0"/>
          <a:ext cx="0" cy="0"/>
          <a:chOff x="0" y="0"/>
          <a:chExt cx="0" cy="0"/>
        </a:xfrm>
      </p:grpSpPr>
    </p:spTree>
  </p:cSld>
  <p:clrMap
    bg1="lt1"
    tx1="dk1"
    bg2="lt2"
    tx2="dk2"
    accent1="accent1"
    accent2="accent2"
    accent3="accent3"
    accent4="accent4"
    accent5="accent5"
    accent6="accent6"
    hlink="hlink"
    folHlink="folHlink"/>
  <p:sldLayoutIdLst>
    <p:sldLayoutId id="1" r:id="rId1"/>
  </p:sldLayoutIdLst>
  <p:txStyles>
    <p:titleStyle/>
    <p:bodyStyle/>
    <p:otherStyle/>
  </p:txStyles>
</p:sldMaster>`);
}

// ======================================================
// MASTER RELATIONSHIPS
// ======================================================

function createMasterRels(): string {
  return xmlDocument(`
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship
    Id="rId1"
    Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout"
    Target="../slideLayouts/slideLayout1.xml"/>
  <Relationship
    Id="rId2"
    Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme"
    Target="../theme/theme1.xml"/>
</Relationships>`);
}

// ======================================================
// SLIDE LAYOUT
// ======================================================

function createSlideLayoutXml(): string {
  return xmlDocument(`
<p:sldLayout
 xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
 xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
 xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"
 type="blank"
 preserve="1">
  <p:cSld name="Blank">
    <p:spTree>
      <p:nvGrpSpPr>
        <p:cNvPr id="1" name=""/>
        <p:cNvGrpSpPr/>
        <p:nvPr/>
      </p:nvGrpSpPr>
      <p:grpSpPr>
        <a:xfrm>
          <a:off x="0" y="0"/>
          <a:ext cx="0" cy="0"/>
          <a:chOff x="0" y="0"/>
          <a:chExt cx="0" cy="0"/>
        </a:xfrm>
      </p:grpSpPr>
    </p:spTree>
  </p:cSld>
  <p:clrMapOvr>
    <a:masterClrMapping/>
  </p:clrMapOvr>
</p:sldLayout>`);
}

// ======================================================
// LAYOUT RELATIONSHIPS
// ======================================================

function createLayoutRels(): string {
  return xmlDocument(`
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship
    Id="rId1"
    Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster"
    Target="../slideMasters/slideMaster1.xml"/>
</Relationships>`);
}

// ======================================================
// THEME
// ======================================================

function createThemeXml(): string {
  return xmlDocument(`
<a:theme
 xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
 name="MeetTools">
  <a:themeElements>
    <a:clrScheme name="MeetTools">
      <a:dk1><a:srgbClr val="000000"/></a:dk1>
      <a:lt1><a:srgbClr val="FFFFFF"/></a:lt1>
      <a:dk2><a:srgbClr val="1F1F1F"/></a:dk2>
      <a:lt2><a:srgbClr val="F2F2F2"/></a:lt2>
      <a:accent1><a:srgbClr val="FB8500"/></a:accent1>
      <a:accent2><a:srgbClr val="219EBC"/></a:accent2>
      <a:accent3><a:srgbClr val="023047"/></a:accent3>
      <a:accent4><a:srgbClr val="8ECAE6"/></a:accent4>
      <a:accent5><a:srgbClr val="FFB703"/></a:accent5>
      <a:accent6><a:srgbClr val="606060"/></a:accent6>
      <a:hlink><a:srgbClr val="0563C1"/></a:hlink>
      <a:folHlink><a:srgbClr val="954F72"/></a:folHlink>
    </a:clrScheme>
    <a:fontScheme name="MeetTools">
      <a:majorFont>
        <a:latin typeface="Aptos Display"/>
      </a:majorFont>
      <a:minorFont>
        <a:latin typeface="Aptos"/>
      </a:minorFont>
    </a:fontScheme>
    <a:fmtScheme name="MeetTools">
      <a:fillStyleLst>
        <a:solidFill><a:schemeClr val="phClr"/></a:solidFill>
      </a:fillStyleLst>
      <a:lnStyleLst>
        <a:ln w="6350">
          <a:solidFill><a:schemeClr val="phClr"/></a:solidFill>
        </a:ln>
      </a:lnStyleLst>
      <a:effectStyleLst>
        <a:effectStyle><a:effectLst/></a:effectStyle>
      </a:effectStyleLst>
      <a:bgFillStyleLst>
        <a:solidFill><a:schemeClr val="phClr"/></a:solidFill>
      </a:bgFillStyleLst>
    </a:fmtScheme>
  </a:themeElements>
</a:theme>`);
}

// ======================================================
// CONTENT TYPES
// ======================================================

function createContentTypesXml(slideCount: number): string {
  const slides = Array.from(
    { length: slideCount },
    (_, index) => `
<Override
 PartName="/ppt/slides/slide${index + 1}.xml"
 ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`
  ).join("");

  return xmlDocument(`
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Default Extension="png" ContentType="image/png"/>
  <Override
    PartName="/ppt/presentation.xml"
    ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>
  <Override
    PartName="/ppt/slideMasters/slideMaster1.xml"
    ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/>
  <Override
    PartName="/ppt/slideLayouts/slideLayout1.xml"
    ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>
  <Override
    PartName="/ppt/theme/theme1.xml"
    ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>
  <Override
    PartName="/docProps/core.xml"
    ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
  <Override
    PartName="/docProps/app.xml"
    ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>
  ${slides}
</Types>`);
}

// ======================================================
// PACKAGE RELATIONSHIPS
// ======================================================

function createPackageRels(): string {
  return xmlDocument(`
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship
    Id="rId1"
    Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument"
    Target="ppt/presentation.xml"/>
  <Relationship
    Id="rId2"
    Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties"
    Target="docProps/core.xml"/>
  <Relationship
    Id="rId3"
    Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties"
    Target="docProps/app.xml"/>
</Relationships>`);
}

// ======================================================
// DOCUMENT PROPERTIES
// ======================================================

function createCorePropertiesXml(): string {
  const now = new Date().toISOString();

  return xmlDocument(`
<cp:coreProperties
 xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties"
 xmlns:dc="http://purl.org/dc/elements/1.1/"
 xmlns:dcterms="http://purl.org/dc/terms/"
 xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
  <dc:title>PDF to PowerPoint</dc:title>
  <dc:creator>MeetTools</dc:creator>
  <cp:lastModifiedBy>MeetTools</cp:lastModifiedBy>
  <dcterms:created xsi:type="dcterms:W3CDTF">${now}</dcterms:created>
  <dcterms:modified xsi:type="dcterms:W3CDTF">${now}</dcterms:modified>
</cp:coreProperties>`);
}

function createAppPropertiesXml(slideCount: number): string {
  return xmlDocument(`
<Properties
 xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties"
 xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes">
  <Application>MeetTools</Application>
  <PresentationFormat>On-screen Show (16:9)</PresentationFormat>
  <Slides>${slideCount}</Slides>
</Properties>`);
}

// ======================================================
// MAIN CONVERTER
// ======================================================

export async function pdfToVisualPptx<
  TPage extends PdfVisualPage
>(
  pdfData: Uint8Array,
  adapters: PdfToVisualPptxAdapters<TPage>,
  options: PdfToVisualPptxOptions = {}
): Promise<PdfToVisualPptxResult> {
  if (!(pdfData instanceof Uint8Array) || pdfData.length === 0) {
    throw new PdfToVisualPptxError(
      "A valid PDF byte buffer is required."
    );
  }

  const config = resolveOptions(options);

  // ----------------------------------------------------
  // 1. Parse PDF
  // ----------------------------------------------------

  let document: PdfVisualDocument<TPage>;

  try {
    document = await adapters.parser.parse(pdfData);
  } catch (error) {
    throw new PdfToVisualPptxError(
      `PDF parsing failed: ${
        error instanceof Error ? error.message : String(error)
      }`
    );
  }

  if (
    !document ||
    !Array.isArray(document.pages) ||
    document.pages.length === 0
  ) {
    throw new PdfToVisualPptxError("PDF contains no pages.");
  }

  if (document.pages.length > config.maxPages) {
    throw new PdfToVisualPptxError(
      `PDF exceeds the maximum of ${config.maxPages} pages.`
    );
  }

  // ----------------------------------------------------
  // 2. Slide dimensions
  // ----------------------------------------------------

  const slideWidthEmu = Math.round(
    config.slideWidthInches * EMU_PER_INCH
  );

  const slideHeightEmu = Math.round(
    config.slideHeightInches * EMU_PER_INCH
  );

  if (
    !Number.isSafeInteger(slideWidthEmu) ||
    !Number.isSafeInteger(slideHeightEmu) ||
    slideWidthEmu <= 0 ||
    slideHeightEmu <= 0
  ) {
    throw new PdfToVisualPptxError(
      "Invalid PowerPoint slide dimensions."
    );
  }

  // ----------------------------------------------------
  // 3. Create ZIP
  // ----------------------------------------------------

  const zip = new PptxZipWriter({
    compression: "deflate",
    compressionLevel: 6,
    maxEntries: Math.min(
      65535,
      Math.max(100, document.pages.length * 3 + 20)
    ),
    maxTotalSize: config.maxOutputBytes,
  });

  // ----------------------------------------------------
  // 4. Package XML
  // ----------------------------------------------------

  zip.add({
    path: "[Content_Types].xml",
    data: createContentTypesXml(document.pages.length),
  });

  zip.add({
    path: "_rels/.rels",
    data: createPackageRels(),
  });

  zip.add({
    path: "docProps/core.xml",
    data: createCorePropertiesXml(),
  });

  zip.add({
    path: "docProps/app.xml",
    data: createAppPropertiesXml(document.pages.length),
  });

  zip.add({
    path: "ppt/presentation.xml",
    data: createPresentationXml(
      document.pages.length,
      slideWidthEmu,
      slideHeightEmu
    ),
  });

  zip.add({
    path: "ppt/_rels/presentation.xml.rels",
    data: createPresentationRels(document.pages.length),
  });

  zip.add({
    path: "ppt/slideMasters/slideMaster1.xml",
    data: createSlideMasterXml(),
  });

  zip.add({
    path: "ppt/slideMasters/_rels/slideMaster1.xml.rels",
    data: createMasterRels(),
  });

  zip.add({
    path: "ppt/slideLayouts/slideLayout1.xml",
    data: createSlideLayoutXml(),
  });

  zip.add({
    path: "ppt/slideLayouts/_rels/slideLayout1.xml.rels",
    data: createLayoutRels(),
  });

  zip.add({
    path: "ppt/theme/theme1.xml",
    data: createThemeXml(),
  });

  // ----------------------------------------------------
  // 5. Render PDF pages
  // ----------------------------------------------------

  let renderedPages = 0;
  const scale = config.dpi / 72;

  for (let index = 0; index < document.pages.length; index++) {
    const page = document.pages[index];
    const pageNumber = index + 1;

    if (!page) {
      throw new PdfVisualPageError(
        `Page ${pageNumber} is missing from the parsed document.`
      );
    }

    positiveNumber(page.widthPoints, `Page ${pageNumber} width`);
    positiveNumber(page.heightPoints, `Page ${pageNumber} height`);

    const expectedWidth = Math.ceil(page.widthPoints * scale);
    const expectedHeight = Math.ceil(page.heightPoints * scale);
    const expectedPixels = expectedWidth * expectedHeight;

    if (
      !Number.isSafeInteger(expectedPixels) ||
      expectedPixels > config.maxPixelsPerPage
    ) {
      throw new PdfVisualPageError(
        `Page ${pageNumber} exceeds the pixel limit.`
      );
    }

    let raster: PdfRasterPage;

    try {
      raster = await adapters.renderer.render(page, {
        dpi: config.dpi,
        scale,
        background: [
          config.background[0],
          config.background[1],
          config.background[2],
          255,
        ],
      });
    } catch (error) {
      throw new PdfVisualRenderError(
        `Page ${pageNumber} rendering failed: ${
          error instanceof Error ? error.message : String(error)
        }`
      );
    }

    validateRaster(raster, config.maxPixelsPerPage);

    const png = createPng(raster);

    const imagePath = `ppt/media/image${pageNumber}.png`;
    const slidePath = `ppt/slides/slide${pageNumber}.xml`;
    const slideRelsPath =
      `ppt/slides/_rels/slide${pageNumber}.xml.rels`;

    zip.add({
      path: imagePath,
      data: png,
      compression: "store",
    });

    const placement = calculatePlacement(
      page.widthPoints,
      page.heightPoints,
      slideWidthEmu,
      slideHeightEmu,
      config.preserveAspectRatio
    );

    zip.add({
      path: slidePath,
      data: createSlideXml(placement, config.background),
    });

    zip.add({
      path: slideRelsPath,
      data: createSlideRels(pageNumber),
    });

    renderedPages++;
  }

  // ----------------------------------------------------
  // 6. Build final PPTX
  // ----------------------------------------------------

  let result: ReturnType<PptxZipWriter["build"]>;

  try {
    result = zip.build();
  } catch (error) {
    throw new PdfToVisualPptxError(
      `PPTX packaging failed: ${
        error instanceof Error ? error.message : String(error)
      }`
    );
  }

  if (result.data.length > config.maxOutputBytes) {
    throw new PdfToVisualPptxError(
      "Generated PowerPoint exceeds the output size limit."
    );
  }

  return {
    data: result.data,
    filename: "converted-presentation.pptx",
    pageCount: document.pages.length,
    renderedPages,
    slideWidthEmu,
    slideHeightEmu,
    outputSize: result.data.length,
  };
}
