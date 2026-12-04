
import { PptxZipWriter } from "../pptx/pptxZip.js";

// ======================================================
// TYPES
// ======================================================

export type EditableColor = {
  r: number;
  g: number;
  b: number;
  /** Alpha range: 0 to 1 */
  a?: number;
};

export interface EditableRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface EditableTextRun {
  text: string;
  fontFamily?: string;
  fontSize?: number;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  color?: EditableColor;
}

export interface EditableTextElement {
  type: "text";
  bounds: EditableRect;
  text: string;
  fontFamily?: string;
  fontSize?: number;
  color?: EditableColor;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  alignment?: "left" | "center" | "right" | "justify";
  verticalAlignment?: "top" | "middle" | "bottom";
  rotation?: number;
  runs?: EditableTextRun[];
}

export interface EditableShapeElement {
  type: "shape";
  shape: "rect" | "roundRect" | "ellipse" | "line" | "triangle" | "diamond";
  bounds: EditableRect;
  fill?: EditableColor;
  stroke?: EditableColor;
  strokeWidth?: number;
  rotation?: number;
}

export interface EditableImageElement {
  type: "image";
  bounds: EditableRect;
  data: Uint8Array;
  format: "png" | "jpeg";
  rotation?: number;
  filename?: string;
}

export type EditablePdfElement =
  | EditableTextElement
  | EditableShapeElement
  | EditableImageElement;

export interface EditablePdfPage {
  widthPoints: number;
  heightPoints: number;
  elements: EditablePdfElement[];
}

export interface EditablePdfDocument {
  pages: EditablePdfPage[];
}

export interface EditablePdfParser {
  parse(input: Uint8Array): Promise<EditablePdfDocument>;
}

// ======================================================
// OPTIONS
// ======================================================

export interface PdfToEditablePptxOptions {
  slideWidthInches?: number;
  slideHeightInches?: number;
  maxPages?: number;
  maxElementsPerPage?: number;
  maxImages?: number;
  maxImageBytes?: number;
  maxTotalImageBytes?: number;
  maxOutputBytes?: number;
  preserveAspectRatio?: boolean;
  background?: [number, number, number];
}

export interface PdfToEditablePptxResult {
  data: Uint8Array;
  filename: string;
  pageCount: number;
  editableTextCount: number;
  editableShapeCount: number;
  imageCount: number;
  skippedElements: number;
  outputSize: number;
}

// ======================================================
// CONSTANTS
// ======================================================

const EMU_PER_INCH = 914400;
const EMU_PER_POINT = 12700;

const DEFAULT_SLIDE_WIDTH = 13.333333;
const DEFAULT_SLIDE_HEIGHT = 7.5;

const DEFAULT_MAX_PAGES = 500;
const DEFAULT_MAX_ELEMENTS = 20000;
const DEFAULT_MAX_IMAGES = 2000;
const DEFAULT_MAX_IMAGE_BYTES = 50 * 1024 * 1024;
const DEFAULT_MAX_TOTAL_IMAGE_BYTES = 500 * 1024 * 1024;
const DEFAULT_MAX_OUTPUT_BYTES = 1024 * 1024 * 1024;

const XML_NS = {
  drawing: "http://schemas.openxmlformats.org/drawingml/2006/main",
  relationships:
    "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
  presentation:
    "http://schemas.openxmlformats.org/presentationml/2006/main",
  package:
    "http://schemas.openxmlformats.org/package/2006/relationships",
};

// ======================================================
// ERRORS
// ======================================================

export class PdfToEditablePptxError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PdfToEditablePptxError";
  }
}

export class EditablePdfElementError extends PdfToEditablePptxError {
  constructor(message: string) {
    super(message);
    this.name = "EditablePdfElementError";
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

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function safeNumber(value: number, name: string): number {
  if (!Number.isFinite(value)) {
    throw new EditablePdfElementError(
      `Invalid numeric value: ${name}.`
    );
  }

  return value;
}

function pointsToEmu(value: number): number {
  return Math.round(safeNumber(value, "coordinate") * EMU_PER_POINT);
}

function inchesToEmu(value: number): number {
  return Math.round(safeNumber(value, "dimension") * EMU_PER_INCH);
}

function clampByte(value: number): number {
  return Math.max(0, Math.min(255, Math.round(value)));
}

function normalizeAlpha(value: number | undefined): number {
  if (value === undefined) return 1;

  if (!Number.isFinite(value)) {
    throw new EditablePdfElementError("Invalid color alpha value.");
  }

  return Math.max(0, Math.min(1, value));
}

// ======================================================
// COLOR
// ======================================================

function colorToHex(
  color: EditableColor | undefined,
  fallback = "000000"
): string {
  if (!color) return fallback;

  return [
    clampByte(color.r),
    clampByte(color.g),
    clampByte(color.b),
  ]
    .map((value) => value.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();
}

function createSolidFill(color?: EditableColor): string {
  if (!color) return "<a:noFill/>";

  const alpha = normalizeAlpha(color.a);

  const transparency =
    alpha < 1
      ? `<a:alpha val="${Math.round(alpha * 100000)}"/>`
      : "";

  return `
<a:solidFill>
  <a:srgbClr val="${colorToHex(color)}">
    ${transparency}
  </a:srgbClr>
</a:solidFill>`;
}

function createLineFill(color?: EditableColor): string {
  if (!color) return "<a:noFill/>";

  const alpha = normalizeAlpha(color.a);

  const transparency =
    alpha < 1
      ? `<a:alpha val="${Math.round(alpha * 100000)}"/>`
      : "";

  return `
<a:solidFill>
  <a:srgbClr val="${colorToHex(color)}">
    ${transparency}
  </a:srgbClr>
</a:solidFill>`;
}

// ======================================================
// OPTIONS
// ======================================================

function resolveOptions(
  options: PdfToEditablePptxOptions
): Required<PdfToEditablePptxOptions> {
  const result: Required<PdfToEditablePptxOptions> = {
    slideWidthInches:
      options.slideWidthInches ?? DEFAULT_SLIDE_WIDTH,
    slideHeightInches:
      options.slideHeightInches ?? DEFAULT_SLIDE_HEIGHT,
    maxPages: options.maxPages ?? DEFAULT_MAX_PAGES,
    maxElementsPerPage:
      options.maxElementsPerPage ?? DEFAULT_MAX_ELEMENTS,
    maxImages: options.maxImages ?? DEFAULT_MAX_IMAGES,
    maxImageBytes:
      options.maxImageBytes ?? DEFAULT_MAX_IMAGE_BYTES,
    maxTotalImageBytes:
      options.maxTotalImageBytes ?? DEFAULT_MAX_TOTAL_IMAGE_BYTES,
    maxOutputBytes:
      options.maxOutputBytes ?? DEFAULT_MAX_OUTPUT_BYTES,
    preserveAspectRatio:
      options.preserveAspectRatio ?? true,
    background: options.background ?? [255, 255, 255],
  };

  for (const [name, value] of [
    ["slideWidthInches", result.slideWidthInches],
    ["slideHeightInches", result.slideHeightInches],
  ] as const) {
    if (!Number.isFinite(value) || value <= 0) {
      throw new PdfToEditablePptxError(
        `Invalid ${name} setting.`
      );
    }
  }

  for (const [name, value] of [
    ["maxPages", result.maxPages],
    ["maxElementsPerPage", result.maxElementsPerPage],
    ["maxImages", result.maxImages],
    ["maxImageBytes", result.maxImageBytes],
    ["maxTotalImageBytes", result.maxTotalImageBytes],
    ["maxOutputBytes", result.maxOutputBytes],
  ] as const) {
    if (!Number.isSafeInteger(value) || value <= 0) {
      throw new PdfToEditablePptxError(
        `Invalid ${name} setting.`
      );
    }
  }

  if (
    !Array.isArray(result.background) ||
    result.background.length !== 3
  ) {
    throw new PdfToEditablePptxError(
      "Background must contain three RGB values."
    );
  }

  for (const value of result.background) {
    if (!Number.isInteger(value) || value < 0 || value > 255) {
      throw new PdfToEditablePptxError(
        "Background RGB values must be between 0 and 255."
      );
    }
  }

  return result;
}

// ======================================================
// RECTANGLE VALIDATION
// ======================================================

function validateBounds(bounds: EditableRect): void {
  if (
    !bounds ||
    !Number.isFinite(bounds.x) ||
    !Number.isFinite(bounds.y) ||
    !Number.isFinite(bounds.width) ||
    !Number.isFinite(bounds.height) ||
    bounds.width < 0 ||
    bounds.height < 0
  ) {
    throw new EditablePdfElementError(
      "Invalid PDF element bounds."
    );
  }
}

// ======================================================
// TRANSFORM
// ======================================================

function createTransform(
  bounds: EditableRect,
  rotation = 0
): string {
  validateBounds(bounds);

  const x = pointsToEmu(bounds.x);
  const y = pointsToEmu(bounds.y);
  const width = pointsToEmu(bounds.width);
  const height = pointsToEmu(bounds.height);

  const angle = safeNumber(rotation, "rotation");

  const normalizedAngle = ((angle % 360) + 360) % 360;
  const rotationValue = Math.round(normalizedAngle * 60000);

  const rotationAttribute =
    rotationValue === 0
      ? ""
      : ` rot="${rotationValue}"`;

  return `
<a:xfrm${rotationAttribute}>
  <a:off x="${x}" y="${y}"/>
  <a:ext cx="${width}" cy="${height}"/>
</a:xfrm>`;
}

// ======================================================
// TEXT RUN XML
// ======================================================

function createTextRunXml(run: EditableTextRun): string {
  const fontSize = run.fontSize ?? 12;

  if (!Number.isFinite(fontSize) || fontSize <= 0) {
    throw new EditablePdfElementError(
      "Invalid text font size."
    );
  }

  const properties = [
    `sz="${Math.round(fontSize * 100)}"`,
    run.bold ? 'b="1"' : "",
    run.italic ? 'i="1"' : "",
    run.underline ? 'u="sng"' : "",
  ]
    .filter(Boolean)
    .join(" ");

  const font = run.fontFamily
    ? `<a:latin typeface="${escapeXml(run.fontFamily)}"/>`
    : "";

  return `
<a:r>
  <a:rPr lang="en-US" ${properties}>
    ${createSolidFill(run.color ?? { r: 0, g: 0, b: 0 })}
    ${font}
  </a:rPr>
  <a:t xml:space="preserve">${escapeXml(run.text)}</a:t>
</a:r>`;
}

// ======================================================
// TEXT BODY
// ======================================================

function createTextBodyXml(
  element: EditableTextElement
): string {
  const runs: EditableTextRun[] =
    element.runs?.length
      ? element.runs
      : [{
          text: element.text,
          fontFamily: element.fontFamily,
          fontSize: element.fontSize,
          bold: element.bold,
          italic: element.italic,
          underline: element.underline,
          color: element.color,
        }];

  const paragraphs = runs
    .map((run) => createTextRunXml(run))
    .join("");

  const alignment = {
    left: "l",
    center: "ctr",
    right: "r",
    justify: "just",
  }[element.alignment ?? "left"];

  const verticalAnchor = {
    top: "t",
    middle: "ctr",
    bottom: "b",
  }[element.verticalAlignment ?? "top"];

  return `
<p:txBody>
  <a:bodyPr wrap="square" anchor="${verticalAnchor}">
    <a:spAutoFit/>
  </a:bodyPr>
  <a:lstStyle/>
  <a:p>
    <a:pPr algn="${alignment}"/>
    ${paragraphs}
    <a:endParaRPr lang="en-US"/>
  </a:p>
</p:txBody>`;
}

// ======================================================
// SHAPE GEOMETRY
// ======================================================

function getShapePreset(
  shape: EditableShapeElement["shape"]
): string {
  switch (shape) {
    case "rect":
      return "rect";
    case "roundRect":
      return "roundRect";
    case "ellipse":
      return "ellipse";
    case "line":
      return "line";
    case "triangle":
      return "triangle";
    case "diamond":
      return "diamond";
    default:
      return "rect";
  }
}

// ======================================================
// SHAPE XML
// ======================================================

function createShapeXml(
  element: EditableShapeElement,
  id: number
): string {
  const preset = getShapePreset(element.shape);

  const strokeWidth = element.strokeWidth ?? 1;

  if (!Number.isFinite(strokeWidth) || strokeWidth < 0) {
    throw new EditablePdfElementError(
      "Invalid shape stroke width."
    );
  }

  const lineXml = element.stroke
    ? `
<a:ln w="${Math.round(strokeWidth * EMU_PER_POINT)}">
  ${createLineFill(element.stroke)}
</a:ln>`
    : `<a:ln><a:noFill/></a:ln>`;

  return `
<p:sp>
  <p:nvSpPr>
    <p:cNvPr id="${id}" name="Editable Shape ${id}"/>
    <p:cNvSpPr/>
    <p:nvPr/>
  </p:nvSpPr>
  <p:spPr>
    ${createTransform(element.bounds, element.rotation)}
    <a:prstGeom prst="${preset}">
      <a:avLst/>
    </a:prstGeom>
    ${createSolidFill(element.fill)}
    ${lineXml}
  </p:spPr>
</p:sp>`;
}

// ======================================================
// TEXT SHAPE XML
// ======================================================

function createTextShapeXml(
  element: EditableTextElement,
  id: number
): string {
  return `
<p:sp>
  <p:nvSpPr>
    <p:cNvPr id="${id}" name="Editable Text ${id}"/>
    <p:cNvSpPr txBox="1"/>
    <p:nvPr/>
  </p:nvSpPr>
  <p:spPr>
    ${createTransform(element.bounds, element.rotation)}
    <a:prstGeom prst="rect">
      <a:avLst/>
    </a:prstGeom>
    <a:noFill/>
    <a:ln>
      <a:noFill/>
    </a:ln>
  </p:spPr>
  ${createTextBodyXml(element)}
</p:sp>`;
}

// ======================================================
// IMAGE VALIDATION
// ======================================================

function validateImage(
  image: EditableImageElement,
  maxImageBytes: number
): void {
  if (
    !(image.data instanceof Uint8Array) ||
    image.data.length === 0
  ) {
    throw new EditablePdfElementError(
      "Invalid image data."
    );
  }

  if (image.data.length > maxImageBytes) {
    throw new EditablePdfElementError(
      "Image exceeds the maximum allowed size."
    );
  }

  const bytes = image.data;

  if (image.format === "png") {
    const valid =
      bytes.length >= 8 &&
      bytes[0] === 0x89 &&
      bytes[1] === 0x50 &&
      bytes[2] === 0x4e &&
      bytes[3] === 0x47 &&
      bytes[4] === 0x0d &&
      bytes[5] === 0x0a &&
      bytes[6] === 0x1a &&
      bytes[7] === 0x0a;

    if (!valid) {
      throw new EditablePdfElementError(
        "Invalid PNG image signature."
      );
    }

    return;
  }

  if (image.format === "jpeg") {
    const valid =
      bytes.length >= 3 &&
      bytes[0] === 0xff &&
      bytes[1] === 0xd8 &&
      bytes[2] === 0xff;

    if (!valid) {
      throw new EditablePdfElementError(
        "Invalid JPEG image signature."
      );
    }

    return;
  }

  throw new EditablePdfElementError(
    "Unsupported image format."
  );
}

// ======================================================
// IMAGE XML
// ======================================================

function createImageXml(
  element: EditableImageElement,
  id: number,
  relationshipId: string
): string {
  return `
<p:pic>
  <p:nvPicPr>
    <p:cNvPr id="${id}" name="Editable Image ${id}"/>
    <p:cNvPicPr>
      <a:picLocks noChangeAspect="1"/>
    </p:cNvPicPr>
    <p:nvPr/>
  </p:nvPicPr>
  <p:blipFill>
    <a:blip r:embed="${relationshipId}"/>
    <a:stretch>
      <a:fillRect/>
    </a:stretch>
  </p:blipFill>
  <p:spPr>
    ${createTransform(element.bounds, element.rotation)}
    <a:prstGeom prst="rect">
      <a:avLst/>
    </a:prstGeom>
  </p:spPr>
</p:pic>`;
}

// ======================================================
// SHAPE TREE
// ======================================================

function createGroupShapeTree(elements: string[]): string {
  return `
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
  ${elements.join("\n")}
</p:spTree>`;
}

// ======================================================
// SLIDE XML
// ======================================================

function createSlideXml(
  elements: string[],
  background: [number, number, number]
): string {
  const color = background
    .map((value) => value.toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase();

  return xmlDocument(`
<p:sld
 xmlns:a="${XML_NS.drawing}"
 xmlns:r="${XML_NS.relationships}"
 xmlns:p="${XML_NS.presentation}">
  <p:cSld>
    <p:bg>
      <p:bgPr>
        <a:solidFill>
          <a:srgbClr val="${color}"/>
        </a:solidFill>
        <a:effectLst/>
      </p:bgPr>
    </p:bg>
    ${createGroupShapeTree(elements)}
  </p:cSld>
  <p:clrMapOvr>
    <a:masterClrMapping/>
  </p:clrMapOvr>
</p:sld>`);
}

// ======================================================
// SLIDE RELATIONSHIPS
// ======================================================

function createSlideRelationships(
  imageRelationships: Array<{
    id: string;
    target: string;
  }>
): string {
  const imageRels = imageRelationships
    .map(
      (item) => `
<Relationship
 Id="${item.id}"
 Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image"
 Target="${item.target}"/>`
    )
    .join("");

  return xmlDocument(`
<Relationships xmlns="${XML_NS.package}">
  <Relationship
    Id="rId1"
    Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout"
    Target="../slideLayouts/slideLayout1.xml"/>
  ${imageRels}
</Relationships>`);
}

// ======================================================
// PRESENTATION XML
// ======================================================

function createPresentationXml(
  slideCount: number,
  width: number,
  height: number
): string {
  const ids = Array.from(
    { length: slideCount },
    (_, index) =>
      `<p:sldId id="${256 + index}" r:id="rId${index + 2}"/>`
  ).join("");

  return xmlDocument(`
<p:presentation
 xmlns:a="${XML_NS.drawing}"
 xmlns:r="${XML_NS.relationships}"
 xmlns:p="${XML_NS.presentation}">
  <p:sldMasterIdLst>
    <p:sldMasterId id="2147483648" r:id="rId1"/>
  </p:sldMasterIdLst>
  <p:sldIdLst>${ids}</p:sldIdLst>
  <p:sldSz cx="${width}" cy="${height}" type="custom"/>
  <p:notesSz cx="6858000" cy="9144000"/>
</p:presentation>`);
}

// ======================================================
// PRESENTATION RELATIONSHIPS
// ======================================================

function createPresentationRels(slideCount: number): string {
  const slides = Array.from(
    { length: slideCount },
    (_, index) => `
<Relationship
 Id="rId${index + 2}"
 Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide"
 Target="slides/slide${index + 1}.xml"/>`
  ).join("");

  return xmlDocument(`
<Relationships xmlns="${XML_NS.package}">
  <Relationship
    Id="rId1"
    Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster"
    Target="slideMasters/slideMaster1.xml"/>
  ${slides}
</Relationships>`);
}

// ======================================================
// MASTER XML
// ======================================================

function createMasterXml(): string {
  return xmlDocument(`
<p:sldMaster
 xmlns:a="${XML_NS.drawing}"
 xmlns:r="${XML_NS.relationships}"
 xmlns:p="${XML_NS.presentation}">
  <p:cSld>
    ${createGroupShapeTree([])}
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
<Relationships xmlns="${XML_NS.package}">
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
// LAYOUT XML
// ======================================================

function createLayoutXml(): string {
  return xmlDocument(`
<p:sldLayout
 xmlns:a="${XML_NS.drawing}"
 xmlns:r="${XML_NS.relationships}"
 xmlns:p="${XML_NS.presentation}"
 type="blank"
 preserve="1">
  <p:cSld name="Blank">
    ${createGroupShapeTree([])}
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
<Relationships xmlns="${XML_NS.package}">
  <Relationship
    Id="rId1"
    Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster"
    Target="../slideMasters/slideMaster1.xml"/>
</Relationships>`);
}

// ======================================================
// THEME XML
// ======================================================

function createThemeXml(): string {
  return xmlDocument(`
<a:theme xmlns:a="${XML_NS.drawing}" name="MeetTools">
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
  const slideOverrides = Array.from(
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
  <Default Extension="jpeg" ContentType="image/jpeg"/>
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
  ${slideOverrides}
</Types>`);
}

// ======================================================
// PACKAGE RELATIONSHIPS
// ======================================================

function createPackageRels(): string {
  return xmlDocument(`
<Relationships xmlns="${XML_NS.package}">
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
  <dc:title>Editable PDF to PowerPoint</dc:title>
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
  <PresentationFormat>On-screen Show</PresentationFormat>
  <Slides>${slideCount}</Slides>
</Properties>`);
}

// ======================================================
// PAGE COORDINATE TRANSFORM
// ======================================================

interface PageScale {
  scaleX: number;
  scaleY: number;
  offsetXPoints: number;
  offsetYPoints: number;
}

function calculatePageScale(
  pageWidthPoints: number,
  pageHeightPoints: number,
  slideWidthEmu: number,
  slideHeightEmu: number,
  preserveAspectRatio: boolean
): PageScale {
  const pageWidthEmu = pointsToEmu(pageWidthPoints);
  const pageHeightEmu = pointsToEmu(pageHeightPoints);

  const scaleX = slideWidthEmu / pageWidthEmu;
  const scaleY = slideHeightEmu / pageHeightEmu;

  const scale = preserveAspectRatio
    ? Math.min(scaleX, scaleY)
    : undefined;

  const finalScaleX = scale ?? scaleX;
  const finalScaleY = scale ?? scaleY;

  const renderedWidthEmu = pageWidthEmu * finalScaleX;
  const renderedHeightEmu = pageHeightEmu * finalScaleY;

  return {
    scaleX: finalScaleX,
    scaleY: finalScaleY,
    offsetXPoints:
      (slideWidthEmu - renderedWidthEmu) / 2 / EMU_PER_POINT,
    offsetYPoints:
      (slideHeightEmu - renderedHeightEmu) / 2 / EMU_PER_POINT,
  };
}

function transformBounds(
  bounds: EditableRect,
  pageHeightPoints: number,
  scale: PageScale
): EditableRect {
  validateBounds(bounds);

  // PDF origin: bottom-left.
  // PowerPoint origin: top-left.

  return {
    x: bounds.x * scale.scaleX + scale.offsetXPoints,
    y:
      (pageHeightPoints - bounds.y - bounds.height) *
        scale.scaleY +
      scale.offsetYPoints,
    width: bounds.width * scale.scaleX,
    height: bounds.height * scale.scaleY,
  };
}

// ======================================================
// IMAGE EXTENSION
// ======================================================

function imageExtension(
  format: EditableImageElement["format"]
): string {
  return format === "jpeg" ? "jpeg" : "png";
}

// ======================================================
// MAIN CONVERTER
// ======================================================

export async function pdfToEditablePptx(
  pdfData: Uint8Array,
  parser: EditablePdfParser,
  options: PdfToEditablePptxOptions = {}
): Promise<PdfToEditablePptxResult> {
  if (!(pdfData instanceof Uint8Array) || pdfData.length === 0) {
    throw new PdfToEditablePptxError(
      "A valid PDF byte buffer is required."
    );
  }

  const config = resolveOptions(options);

  // ----------------------------------------------------
  // 1. Parse PDF
  // ----------------------------------------------------

  let document: EditablePdfDocument;

  try {
    document = await parser.parse(pdfData);
  } catch (error) {
    throw new PdfToEditablePptxError(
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
    throw new PdfToEditablePptxError(
      "PDF does not contain any pages."
    );
  }

  if (document.pages.length > config.maxPages) {
    throw new PdfToEditablePptxError(
      `PDF exceeds the maximum of ${config.maxPages} pages.`
    );
  }

  // ----------------------------------------------------
  // 2. Slide dimensions
  // ----------------------------------------------------

  const slideWidth = inchesToEmu(config.slideWidthInches);
  const slideHeight = inchesToEmu(config.slideHeightInches);

  // ----------------------------------------------------
  // 3. Create ZIP package
  // ----------------------------------------------------

  const zip = new PptxZipWriter({
    compression: "deflate",
    compressionLevel: 6,
    maxEntries: Math.min(
      65535,
      Math.max(100, document.pages.length * 3 + 30)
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
      slideWidth,
      slideHeight
    ),
  });

  zip.add({
    path: "ppt/_rels/presentation.xml.rels",
    data: createPresentationRels(document.pages.length),
  });

  zip.add({
    path: "ppt/slideMasters/slideMaster1.xml",
    data: createMasterXml(),
  });

  zip.add({
    path: "ppt/slideMasters/_rels/slideMaster1.xml.rels",
    data: createMasterRels(),
  });

  zip.add({
    path: "ppt/slideLayouts/slideLayout1.xml",
    data: createLayoutXml(),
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
  // 5. Counters
  // ----------------------------------------------------

  let editableTextCount = 0;
  let editableShapeCount = 0;
  let imageCount = 0;
  let skippedElements = 0;
  let totalImageBytes = 0;

  // ----------------------------------------------------
  // 6. Convert pages
  // ----------------------------------------------------

  for (
    let pageIndex = 0;
    pageIndex < document.pages.length;
    pageIndex++
  ) {
    const page = document.pages[pageIndex];
    const slideNumber = pageIndex + 1;

    if (
      !page ||
      !Number.isFinite(page.widthPoints) ||
      !Number.isFinite(page.heightPoints) ||
      page.widthPoints <= 0 ||
      page.heightPoints <= 0
    ) {
      throw new PdfToEditablePptxError(
        `Invalid page dimensions on page ${slideNumber}.`
      );
    }

    if (!Array.isArray(page.elements)) {
      throw new PdfToEditablePptxError(
        `Page ${slideNumber} has invalid elements.`
      );
    }

    if (page.elements.length > config.maxElementsPerPage) {
      throw new PdfToEditablePptxError(
        `Page ${slideNumber} exceeds the element limit.`
      );
    }

    const pageScale = calculatePageScale(
      page.widthPoints,
      page.heightPoints,
      slideWidth,
      slideHeight,
      config.preserveAspectRatio
    );

    const shapeXml: string[] = [];

    const imageRelationships: Array<{
      id: string;
      target: string;
    }> = [];

    let nextShapeId = 2;
    let nextImageRelationshipId = 2;

    // --------------------------------------------------
    // Convert elements
    // --------------------------------------------------

    for (const element of page.elements) {
      if (!element || typeof element !== "object") {
        skippedElements++;
        continue;
      }

      let convertedBounds: EditableRect;

      try {
        convertedBounds = transformBounds(
          element.bounds,
          page.heightPoints,
          pageScale
        );
      } catch {
        skippedElements++;
        continue;
      }

      // ----------------------------------------------
      // Text
      // ----------------------------------------------

      if (element.type === "text") {
        const textElement = element as EditableTextElement;

        if (
          typeof textElement.text !== "string" ||
          (textElement.runs !== undefined &&
            !Array.isArray(textElement.runs))
        ) {
          skippedElements++;
          continue;
        }

        if (
          textElement.runs?.some(
            (run) => !run || typeof run.text !== "string"
          )
        ) {
          skippedElements++;
          continue;
        }

        shapeXml.push(
          createTextShapeXml(
            {
              ...textElement,
              bounds: convertedBounds,
            },
            nextShapeId++
          )
        );

        editableTextCount++;
        continue;
      }

      // ----------------------------------------------
      // Vector shapes
      // ----------------------------------------------

      if (element.type === "shape") {
        const shapeElement = element as EditableShapeElement;

        shapeXml.push(
          createShapeXml(
            {
              ...shapeElement,
              bounds: convertedBounds,
            },
            nextShapeId++
          )
        );

        editableShapeCount++;
        continue;
      }

      // ----------------------------------------------
      // Images
      // ----------------------------------------------

      if (element.type === "image") {
        const image = element as EditableImageElement;

        if (imageCount >= config.maxImages) {
          throw new PdfToEditablePptxError(
            "Maximum image count exceeded."
          );
        }

        validateImage(image, config.maxImageBytes);

        totalImageBytes += image.data.length;

        if (
          !Number.isSafeInteger(totalImageBytes) ||
          totalImageBytes > config.maxTotalImageBytes
        ) {
          throw new PdfToEditablePptxError(
            "Maximum total image data size exceeded."
          );
        }

        const extension = imageExtension(image.format);
        const imageName = `image${imageCount + 1}.${extension}`;
        const imagePath = `ppt/media/${imageName}`;

        const relationshipId =
          `rId${nextImageRelationshipId++}`;

        zip.add({
          path: imagePath,
          data: image.data,
          compression: "store",
        });

        imageRelationships.push({
          id: relationshipId,
          target: `../media/${imageName}`,
        });

        shapeXml.push(
          createImageXml(
            {
              ...image,
              bounds: convertedBounds,
            },
            nextShapeId++,
            relationshipId
          )
        );

        imageCount++;
        continue;
      }

      skippedElements++;
    }

    // --------------------------------------------------
    // Add slide XML
    // --------------------------------------------------

    zip.add({
      path: `ppt/slides/slide${slideNumber}.xml`,
      data: createSlideXml(shapeXml, config.background),
    });

    // --------------------------------------------------
    // Add slide relationships
    // --------------------------------------------------

    zip.add({
      path: `ppt/slides/_rels/slide${slideNumber}.xml.rels`,
      data: createSlideRelationships(imageRelationships),
    });
  }

  // ----------------------------------------------------
  // 7. Build presentation
  // ----------------------------------------------------

  let zipResult: ReturnType<PptxZipWriter["build"]>;

  try {
    zipResult = zip.build();
  } catch (error) {
    throw new PdfToEditablePptxError(
      `PPTX package generation failed: ${
        error instanceof Error ? error.message : String(error)
      }`
    );
  }

  if (
    !(zipResult.data instanceof Uint8Array) ||
    zipResult.data.length === 0
  ) {
    throw new PdfToEditablePptxError(
      "PPTX ZIP writer returned an invalid output."
    );
  }

  if (zipResult.data.length > config.maxOutputBytes) {
    throw new PdfToEditablePptxError(
      "Generated PPTX exceeds the output size limit."
    );
  }

  // ----------------------------------------------------
  // 8. Return
  // ----------------------------------------------------

  return {
    data: zipResult.data,
    filename: "editable-presentation.pptx",
    pageCount: document.pages.length,
    editableTextCount,
    editableShapeCount,
    imageCount,
    skippedElements,
    outputSize: zipResult.data.length,
  };
}
