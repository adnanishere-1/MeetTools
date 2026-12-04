
import { deflateRawSync } from "node:zlib";

// ======================================================
// MEETTOOLS - CUSTOM PPTX GENERATOR
// PowerPoint Open XML + ZIP
// ======================================================

// ======================================================
// TYPES
// ======================================================

export type PptxShapeKind =
  | "rect"
  | "roundRect"
  | "ellipse"
  | "line";

export type PptxImageFormat =
  | "png"
  | "jpg"
  | "jpeg"
  | "gif";

export interface PptxTextStyle {
  fontFamily?: string;
  fontSize?: number;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  color?: string;
  alignment?: "left" | "center" | "right" | "justify";
  verticalAlignment?: "top" | "middle" | "bottom";
  margin?: number;
}

export interface PptxTextElement {
  type: "text";
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  style?: PptxTextStyle;
}

export interface PptxShapeElement {
  type: "shape";
  shape: PptxShapeKind;
  x: number;
  y: number;
  width: number;
  height: number;
  fill?: string;
  lineColor?: string;
  lineWidth?: number;
  rotation?: number;
}

export interface PptxImageElement {
  type: "image";
  data: Uint8Array;
  format: PptxImageFormat;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation?: number;
}

export type PptxGeneratorElement =
  | PptxTextElement
  | PptxShapeElement
  | PptxImageElement;

export interface PptxGeneratorSlide {
  elements: PptxGeneratorElement[];
  background?: string;
}

export interface PptxGeneratorPresentation {
  title?: string;
  subject?: string;
  author?: string;
  company?: string;
  slideWidth?: number;
  slideHeight?: number;
  slides: PptxGeneratorSlide[];
}

export interface PptxGeneratorOptions {
  compressionLevel?: number;
  defaultFont?: string;
  defaultFontSize?: number;
}

export interface PptxGeneratorResult {
  data: Uint8Array;
  size: number;
  slideCount: number;
  fileName: string;
}

// ======================================================
// CONSTANTS
// ======================================================

// Coordinates are in points.
// 1 point = 12,700 EMU.

const EMU_PER_POINT = 12700;

const DEFAULT_SLIDE_WIDTH = 960;
const DEFAULT_SLIDE_HEIGHT = 540;

const DEFAULT_FONT = "Arial";
const DEFAULT_FONT_SIZE = 18;

const MAX_SLIDES = 500;
const MAX_ELEMENTS_PER_SLIDE = 10000;
const MAX_IMAGE_SIZE = 50 * 1024 * 1024;

// ======================================================
// XML HELPERS
// ======================================================

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function toEmu(value: number): number {
  return Math.round(value * EMU_PER_POINT);
}

function normalizeColor(
  value?: string,
  fallback = "FFFFFF",
): string {
  if (!value) return fallback;

  const color = value.replace(/^#/, "").toUpperCase();

  return /^[0-9A-F]{6}$/.test(color)
    ? color
    : fallback;
}

function alignmentValue(
  alignment?: PptxTextStyle["alignment"],
): string {
  switch (alignment) {
    case "center":
      return "ctr";
    case "right":
      return "r";
    case "justify":
      return "just";
    default:
      return "l";
  }
}

function verticalAlignmentValue(
  alignment?: PptxTextStyle["verticalAlignment"],
): string {
  switch (alignment) {
    case "middle":
      return "ctr";
    case "bottom":
      return "b";
    default:
      return "t";
  }
}

// ======================================================
// VALIDATION
// ======================================================

function validateDimension(
  value: number,
  label: string,
): void {
  if (!Number.isFinite(value) || value < 0 || value > 100000) {
    throw new Error(`Invalid ${label}: ${value}`);
  }
}

function validatePresentation(
  presentation: PptxGeneratorPresentation,
): void {
  if (!presentation || !Array.isArray(presentation.slides)) {
    throw new Error("Invalid presentation.");
  }

  if (
    presentation.slides.length === 0 ||
    presentation.slides.length > MAX_SLIDES
  ) {
    throw new Error(
      `Presentation must contain between 1 and ${MAX_SLIDES} slides.`,
    );
  }

  validateDimension(
    presentation.slideWidth ?? DEFAULT_SLIDE_WIDTH,
    "slide width",
  );

  validateDimension(
    presentation.slideHeight ?? DEFAULT_SLIDE_HEIGHT,
    "slide height",
  );

  for (const [slideIndex, slide] of presentation.slides.entries()) {
    if (!Array.isArray(slide.elements)) {
      throw new Error(`Invalid elements on slide ${slideIndex + 1}.`);
    }

    if (slide.elements.length > MAX_ELEMENTS_PER_SLIDE) {
      throw new Error(
        `Too many elements on slide ${slideIndex + 1}.`,
      );
    }

    for (const [elementIndex, element] of slide.elements.entries()) {
      const label = `slide ${slideIndex + 1}, element ${elementIndex + 1}`;

      validateDimension(element.x, `${label} x`);
      validateDimension(element.y, `${label} y`);
      validateDimension(element.width, `${label} width`);
      validateDimension(element.height, `${label} height`);

      if (
        element.type === "text" &&
        typeof element.text !== "string"
      ) {
        throw new Error(`${label}: invalid text.`);
      }

      if (element.type === "image") {
        if (!(element.data instanceof Uint8Array) || element.data.length === 0) {
          throw new Error(`${label}: image data is empty.`);
        }

        if (element.data.length > MAX_IMAGE_SIZE) {
          throw new Error(`${label}: image exceeds size limit.`);
        }

        if (
          !["png", "jpg", "jpeg", "gif"].includes(element.format)
        ) {
          throw new Error(`${label}: unsupported image format.`);
        }
      }
    }
  }
}

// ======================================================
// RELATIONSHIPS
// ======================================================

interface Relationship {
  id: string;
  type: string;
  target: string;
}

function relationshipsXml(
  relationships: Relationship[],
): string {
  const body = relationships.map((item) => `
    <Relationship
      Id="${escapeXml(item.id)}"
      Type="${escapeXml(item.type)}"
      Target="${escapeXml(item.target)}"/>`).join("");

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
${body}
</Relationships>`;
}

// ======================================================
// TEXT ELEMENT
// ======================================================

function createTextXml(
  element: PptxTextElement,
  id: number,
  options: PptxGeneratorOptions,
): string {
  const style = element.style ?? {};

  const font = escapeXml(
    style.fontFamily ?? options.defaultFont ?? DEFAULT_FONT,
  );

  const fontSize = Math.max(
    100,
    Math.min(
      400000,
      Math.round(
        (style.fontSize ?? options.defaultFontSize ?? DEFAULT_FONT_SIZE) * 100,
      ),
    ),
  );

  const color = normalizeColor(style.color, "000000");
  const margin = toEmu(style.margin ?? 5);

  const bold = style.bold ? ' b="1"' : "";
  const italic = style.italic ? ' i="1"' : "";
  const underline = style.underline ? ' u="sng"' : "";

  const lines = element.text.split(/\r?\n/);

  const paragraphs = lines.map((line) => `
    <a:p>
      <a:pPr algn="${alignmentValue(style.alignment)}"/>
      <a:r>
        <a:rPr lang="en-US" sz="${fontSize}"${bold}${italic}${underline}>
          <a:solidFill>
            <a:srgbClr val="${color}"/>
          </a:solidFill>
          <a:latin typeface="${font}"/>
        </a:rPr>
        <a:t xml:space="preserve">${escapeXml(line)}</a:t>
      </a:r>
      <a:endParaRPr lang="en-US" sz="${fontSize}"/>
    </a:p>`).join("");

  return `
  <p:sp>
    <p:nvSpPr>
      <p:cNvPr id="${id}" name="Text ${id}"/>
      <p:cNvSpPr txBox="1"/>
      <p:nvPr/>
    </p:nvSpPr>
    <p:spPr>
      <a:xfrm>
        <a:off x="${toEmu(element.x)}" y="${toEmu(element.y)}"/>
        <a:ext cx="${toEmu(element.width)}" cy="${toEmu(element.height)}"/>
      </a:xfrm>
      <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
      <a:noFill/>
      <a:ln><a:noFill/></a:ln>
    </p:spPr>
    <p:txBody>
      <a:bodyPr
        wrap="square"
        lIns="${margin}"
        rIns="${margin}"
        tIns="${margin}"
        bIns="${margin}"
        anchor="${verticalAlignmentValue(style.verticalAlignment)}"/>
      <a:lstStyle/>
      ${paragraphs}
    </p:txBody>
  </p:sp>`;
}

// ======================================================
// SHAPE ELEMENT
// ======================================================

function createShapeXml(
  element: PptxShapeElement,
  id: number,
): string {
  const geometry: Record<PptxShapeKind, string> = {
    rect: "rect",
    roundRect: "roundRect",
    ellipse: "ellipse",
    line: "line",
  };

  const fill = element.fill
    ? `<a:solidFill><a:srgbClr val="${normalizeColor(element.fill)}"/></a:solidFill>`
    : "<a:noFill/>";

  const line = element.lineColor
    ? `<a:ln w="${toEmu(element.lineWidth ?? 1)}">
         <a:solidFill>
           <a:srgbClr val="${normalizeColor(element.lineColor)}"/>
         </a:solidFill>
       </a:ln>`
    : "<a:ln><a:noFill/></a:ln>";

  const rotation = element.rotation
    ? ` rot="${Math.round(element.rotation * 60000)}"`
    : "";

  return `
  <p:sp>
    <p:nvSpPr>
      <p:cNvPr id="${id}" name="Shape ${id}"/>
      <p:cNvSpPr/>
      <p:nvPr/>
    </p:nvSpPr>
    <p:spPr>
      <a:xfrm${rotation}>
        <a:off x="${toEmu(element.x)}" y="${toEmu(element.y)}"/>
        <a:ext cx="${toEmu(element.width)}" cy="${toEmu(element.height)}"/>
      </a:xfrm>
      <a:prstGeom prst="${geometry[element.shape]}">
        <a:avLst/>
      </a:prstGeom>
      ${fill}
      ${line}
    </p:spPr>
  </p:sp>`;
}

// ======================================================
// IMAGE ELEMENT
// ======================================================

interface GeneratedImage {
  relationshipId: string;
  fileName: string;
  data: Uint8Array;
}

function createImageXml(
  element: PptxImageElement,
  id: number,
  relationshipId: string,
): string {
  const rotation = element.rotation
    ? ` rot="${Math.round(element.rotation * 60000)}"`
    : "";

  return `
  <p:pic>
    <p:nvPicPr>
      <p:cNvPr id="${id}" name="Image ${id}"/>
      <p:cNvPicPr>
        <a:picLocks noChangeAspect="1"/>
      </p:cNvPicPr>
      <p:nvPr/>
    </p:nvPicPr>
    <p:blipFill>
      <a:blip r:embed="${relationshipId}"/>
      <a:stretch><a:fillRect/></a:stretch>
    </p:blipFill>
    <p:spPr>
      <a:xfrm${rotation}>
        <a:off x="${toEmu(element.x)}" y="${toEmu(element.y)}"/>
        <a:ext cx="${toEmu(element.width)}" cy="${toEmu(element.height)}"/>
      </a:xfrm>
      <a:prstGeom prst="rect"><a:avLst/></a:prstGeom>
    </p:spPr>
  </p:pic>`;
}

// ======================================================
// SLIDE
// ======================================================

interface GeneratedSlide {
  xml: string;
  relationships: string;
  images: GeneratedImage[];
}

function createSlide(
  slide: PptxGeneratorSlide,
  slideIndex: number,
  options: PptxGeneratorOptions,
): GeneratedSlide {
  const shapes: string[] = [];
  const images: GeneratedImage[] = [];
  const relationships: Relationship[] = [];

  let elementId = 2;
  let imageIndex = 1;

  for (const element of slide.elements) {
    if (element.type === "text") {
      shapes.push(createTextXml(element, elementId++, options));
      continue;
    }

    if (element.type === "shape") {
      shapes.push(createShapeXml(element, elementId++));
      continue;
    }

    const extension = element.format === "jpeg"
      ? "jpg"
      : element.format;

    const fileName =
      `image${slideIndex + 1}_${imageIndex}.${extension}`;

    const relationshipId = `rId${imageIndex}`;

    relationships.push({
      id: relationshipId,
      type: "http://schemas.openxmlformats.org/officeDocument/2006/relationships/image",
      target: `../media/${fileName}`,
    });

    images.push({
      relationshipId,
      fileName,
      data: Uint8Array.from(element.data),
    });

    shapes.push(
      createImageXml(element, elementId++, relationshipId),
    );

    imageIndex++;
  }

  const background = normalizeColor(slide.background);

  const xml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld
 xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
 xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
 xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
 <p:cSld>
  <p:bg>
   <p:bgPr>
    <a:solidFill><a:srgbClr val="${background}"/></a:solidFill>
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
   ${shapes.join("\n")}
  </p:spTree>
 </p:cSld>
 <p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>
</p:sld>`;

  relationships.unshift({
    id: "rIdLayout",
    type: "http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout",
    target: "../slideLayouts/slideLayout1.xml",
  });

  return {
    xml,
    relationships: relationshipsXml(relationships),
    images,
  };
}

// ======================================================
// PRESENTATION XML
// ======================================================

function createPresentationXml(
  presentation: PptxGeneratorPresentation,
): string {
  const width = toEmu(
    presentation.slideWidth ?? DEFAULT_SLIDE_WIDTH,
  );

  const height = toEmu(
    presentation.slideHeight ?? DEFAULT_SLIDE_HEIGHT,
  );

  const slideIds = presentation.slides.map((_, index) => `
    <p:sldId id="${256 + index}" r:id="rId${index + 2}"/>`).join("");

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:presentation
 xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
 xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
 xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main">
 <p:sldMasterIdLst>
  <p:sldMasterId id="2147483648" r:id="rId1"/>
 </p:sldMasterIdLst>
 <p:sldIdLst>${slideIds}</p:sldIdLst>
 <p:sldSz cx="${width}" cy="${height}" type="custom"/>
 <p:notesSz cx="6858000" cy="9144000"/>
 <p:defaultTextStyle>
  <a:defPPr><a:defRPr lang="en-US"/></a:defPPr>
 </p:defaultTextStyle>
</p:presentation>`;
}

// ======================================================
// MASTER XML
// ======================================================

function createMasterXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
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
  bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2"
  accent1="accent1" accent2="accent2"
  accent3="accent3" accent4="accent4"
  accent5="accent5" accent6="accent6"
  hlink="hlink" folHlink="folHlink"/>
 <p:sldLayoutIdLst>
  <p:sldLayoutId id="1" r:id="rId1"/>
 </p:sldLayoutIdLst>
 <p:txStyles>
  <p:titleStyle/>
  <p:bodyStyle/>
  <p:otherStyle/>
 </p:txStyles>
</p:sldMaster>`;
}

// ======================================================
// LAYOUT XML
// ======================================================

function createLayoutXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sldLayout
 xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
 xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"
 xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"
 type="blank" preserve="1">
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
 <p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>
</p:sldLayout>`;
}

// ======================================================
// THEME XML
// ======================================================

function createThemeXml(): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<a:theme
 xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"
 name="MeetTools">
 <a:themeElements>
  <a:clrScheme name="MeetTools">
   <a:dk1><a:srgbClr val="000000"/></a:dk1>
   <a:lt1><a:srgbClr val="FFFFFF"/></a:lt1>
   <a:dk2><a:srgbClr val="44546A"/></a:dk2>
   <a:lt2><a:srgbClr val="E7E6E6"/></a:lt2>
   <a:accent1><a:srgbClr val="FB8500"/></a:accent1>
   <a:accent2><a:srgbClr val="219EBC"/></a:accent2>
   <a:accent3><a:srgbClr val="8ECAE6"/></a:accent3>
   <a:accent4><a:srgbClr val="023047"/></a:accent4>
   <a:accent5><a:srgbClr val="FFB703"/></a:accent5>
   <a:accent6><a:srgbClr val="6C757D"/></a:accent6>
   <a:hlink><a:srgbClr val="0563C1"/></a:hlink>
   <a:folHlink><a:srgbClr val="954F72"/></a:folHlink>
  </a:clrScheme>
  <a:fontScheme name="MeetTools">
   <a:majorFont><a:latin typeface="Arial"/></a:majorFont>
   <a:minorFont><a:latin typeface="Arial"/></a:minorFont>
  </a:fontScheme>
  <a:fmtScheme name="MeetTools">
   <a:fillStyleLst>
    <a:solidFill><a:schemeClr val="phClr"/></a:solidFill>
   </a:fillStyleLst>
   <a:lnStyleLst>
    <a:ln w="6350"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln>
    <a:ln w="12700"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln>
    <a:ln w="19050"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln>
   </a:lnStyleLst>
   <a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst>
   <a:bgFillStyleLst>
    <a:solidFill><a:schemeClr val="phClr"/></a:solidFill>
   </a:bgFillStyleLst>
  </a:fmtScheme>
 </a:themeElements>
</a:theme>`;
}

// ======================================================
// CONTENT TYPES
// ======================================================

function createContentTypesXml(
  slideCount: number,
): string {
  const slides = Array.from(
    { length: slideCount },
    (_, index) => `
 <Override PartName="/ppt/slides/slide${index + 1}.xml"
  ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`,
  ).join("");

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
 <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
 <Default Extension="xml" ContentType="application/xml"/>
 <Default Extension="png" ContentType="image/png"/>
 <Default Extension="jpg" ContentType="image/jpeg"/>
 <Default Extension="jpeg" ContentType="image/jpeg"/>
 <Default Extension="gif" ContentType="image/gif"/>
 <Override PartName="/ppt/presentation.xml"
  ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/>
 <Override PartName="/ppt/slideMasters/slideMaster1.xml"
  ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/>
 <Override PartName="/ppt/slideLayouts/slideLayout1.xml"
  ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/>
 <Override PartName="/ppt/theme/theme1.xml"
  ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>
 <Override PartName="/docProps/core.xml"
  ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>
 <Override PartName="/docProps/app.xml"
  ContentType="application/vnd.openxmlformats-officedocument.extended-properties+xml"/>
 ${slides}
</Types>`;
}

// ======================================================
// PACKAGE PROPERTIES
// ======================================================

function createCorePropertiesXml(
  presentation: PptxGeneratorPresentation,
): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<cp:coreProperties
 xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties"
 xmlns:dc="http://purl.org/dc/elements/1.1/">
 <dc:title>${escapeXml(presentation.title ?? "MeetTools Presentation")}</dc:title>
 <dc:subject>${escapeXml(presentation.subject ?? "")}</dc:subject>
 <dc:creator>${escapeXml(presentation.author ?? "MeetTools")}</dc:creator>
 <cp:lastModifiedBy>${escapeXml(presentation.author ?? "MeetTools")}</cp:lastModifiedBy>
 <dc:description>Created with MeetTools PDF Converter</dc:description>
</cp:coreProperties>`;
}

function createAppPropertiesXml(
  presentation: PptxGeneratorPresentation,
): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Properties
 xmlns="http://schemas.openxmlformats.org/officeDocument/2006/extended-properties">
 <Application>MeetTools PDF Converter</Application>
 <PresentationFormat>On-screen Show (16:9)</PresentationFormat>
 <Slides>${presentation.slides.length}</Slides>
 <Company>${escapeXml(presentation.company ?? "MeetTools")}</Company>
</Properties>`;
}

// ======================================================
// PACKAGE RELATIONSHIPS
// ======================================================

function createRootRelationshipsXml(): string {
  return relationshipsXml([
    {
      id: "rId1",
      type: "http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument",
      target: "ppt/presentation.xml",
    },
    {
      id: "rId2",
      type: "http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties",
      target: "docProps/core.xml",
    },
    {
      id: "rId3",
      type: "http://schemas.openxmlformats.org/officeDocument/2006/relationships/extended-properties",
      target: "docProps/app.xml",
    },
  ]);
}

function createPresentationRelationshipsXml(
  slideCount: number,
): string {
  const relationships: Relationship[] = [
    {
      id: "rId1",
      type: "http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster",
      target: "slideMasters/slideMaster1.xml",
    },
  ];

  for (let index = 0; index < slideCount; index++) {
    relationships.push({
      id: `rId${index + 2}`,
      type: "http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide",
      target: `slides/slide${index + 1}.xml`,
    });
  }

  return relationshipsXml(relationships);
}

// ======================================================
// ZIP WRITER
// ======================================================

interface ZipEntry {
  name: string;
  data: Uint8Array;
}

function crc32(data: Uint8Array): number {
  let crc = 0xFFFFFFFF;

  for (let index = 0; index < data.length; index++) {
    crc ^= data[index];

    for (let bit = 0; bit < 8; bit++) {
      crc = (crc >>> 1) ^ (
        (crc & 1) !== 0 ? 0xEDB88320 : 0
      );
    }
  }

  return (crc ^ 0xFFFFFFFF) >>> 0;
}

function createZip(
  entries: ZipEntry[],
  compressionLevel = 6,
): Uint8Array {
  if (entries.length > 65535) {
    throw new Error("Too many ZIP entries.");
  }

  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];

  let localOffset = 0;

  for (const entry of entries) {
    const name = Buffer.from(entry.name, "utf8");
    const original = Buffer.from(entry.data);

    const compressed = deflateRawSync(original, {
      level: compressionLevel,
    });

    const checksum = crc32(original);

    if (
      compressed.length > 0xFFFFFFFF ||
      original.length > 0xFFFFFFFF ||
      localOffset > 0xFFFFFFFF
    ) {
      throw new Error("ZIP64 is not supported by this generator.");
    }

    const local = Buffer.alloc(30);

    local.writeUInt32LE(0x04034B50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(8, 8);
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0, 12);
    local.writeUInt32LE(checksum, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(original.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);

    localParts.push(local, name, compressed);

    const central = Buffer.alloc(46);

    central.writeUInt32LE(0x02014B50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt16LE(0, 12);
    central.writeUInt16LE(0, 14);
    central.writeUInt32LE(checksum, 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(original.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt16LE(0, 30);
    central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34);
    central.writeUInt16LE(0, 36);
    central.writeUInt32LE(0, 38);
    central.writeUInt32LE(localOffset, 42);

    centralParts.push(central, name);

    localOffset += 30 + name.length + compressed.length;
  }

  const localData = Buffer.concat(localParts);
  const centralData = Buffer.concat(centralParts);

  const end = Buffer.alloc(22);

  end.writeUInt32LE(0x06054B50, 0);
  end.writeUInt16LE(0, 4);
  end.writeUInt16LE(0, 6);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(centralData.length, 12);
  end.writeUInt32LE(localData.length, 16);
  end.writeUInt16LE(0, 20);

  return Uint8Array.from(
    Buffer.concat([localData, centralData, end]),
  );
}

// ======================================================
// PPTX GENERATOR CLASS
// ======================================================

export class PptxGenerator {
  private readonly options: PptxGeneratorOptions;

  constructor(options: PptxGeneratorOptions = {}) {
    const compressionLevel = options.compressionLevel ?? 6;

    if (
      !Number.isInteger(compressionLevel) ||
      compressionLevel < 0 ||
      compressionLevel > 9
    ) {
      throw new Error("Compression level must be between 0 and 9.");
    }

    this.options = {
      compressionLevel,
      defaultFont: options.defaultFont ?? DEFAULT_FONT,
      defaultFontSize: options.defaultFontSize ?? DEFAULT_FONT_SIZE,
    };
  }

  generate(
    presentation: PptxGeneratorPresentation,
  ): PptxGeneratorResult {
    validatePresentation(presentation);

    const entries: ZipEntry[] = [];

    const addXml = (name: string, content: string): void => {
      entries.push({
        name,
        data: Buffer.from(content, "utf8"),
      });
    };

    // Root files.
    addXml(
      "[Content_Types].xml",
      createContentTypesXml(presentation.slides.length),
    );

    addXml("_rels/.rels", createRootRelationshipsXml());

    addXml(
      "docProps/core.xml",
      createCorePropertiesXml(presentation),
    );

    addXml(
      "docProps/app.xml",
      createAppPropertiesXml(presentation),
    );

    // Presentation.
    addXml(
      "ppt/presentation.xml",
      createPresentationXml(presentation),
    );

    addXml(
      "ppt/_rels/presentation.xml.rels",
      createPresentationRelationshipsXml(presentation.slides.length),
    );

    // Master.
    addXml(
      "ppt/slideMasters/slideMaster1.xml",
      createMasterXml(),
    );

    addXml(
      "ppt/slideMasters/_rels/slideMaster1.xml.rels",
      relationshipsXml([
        {
          id: "rId1",
          type: "http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout",
          target: "../slideLayouts/slideLayout1.xml",
        },
        {
          id: "rId2",
          type: "http://schemas.openxmlformats.org/officeDocument/2006/relationships/theme",
          target: "../theme/theme1.xml",
        },
      ]),
    );

    // Layout.
    addXml(
      "ppt/slideLayouts/slideLayout1.xml",
      createLayoutXml(),
    );

    addXml(
      "ppt/slideLayouts/_rels/slideLayout1.xml.rels",
      relationshipsXml([
        {
          id: "rId1",
          type: "http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideMaster",
          target: "../slideMasters/slideMaster1.xml",
        },
      ]),
    );

    // Theme.
    addXml(
      "ppt/theme/theme1.xml",
      createThemeXml(),
    );

    // Slides and media.
    presentation.slides.forEach((slide, index) => {
      const number = index + 1;

      const generated = createSlide(
        slide,
        index,
        this.options,
      );

      addXml(
        `ppt/slides/slide${number}.xml`,
        generated.xml,
      );

      addXml(
        `ppt/slides/_rels/slide${number}.xml.rels`,
        generated.relationships,
      );

      for (const image of generated.images) {
        entries.push({
          name: `ppt/media/${image.fileName}`,
          data: image.data,
        });
      }
    });

    const data = createZip(
      entries,
      this.options.compressionLevel,
    );

    return {
      data,
      size: data.length,
      slideCount: presentation.slides.length,
      fileName: "meettools-converted.pptx",
    };
  }
}

// ======================================================
// FACTORY
// ======================================================

export function createPptxGenerator(
  options: PptxGeneratorOptions = {},
): PptxGenerator {
  return new PptxGenerator(options);
}

// ======================================================
// CONVENIENCE FUNCTION
// ======================================================

export function generatePptx(
  presentation: PptxGeneratorPresentation,
  options: PptxGeneratorOptions = {},
): PptxGeneratorResult {
  return createPptxGenerator(options).generate(presentation);
}
