
/**
 * MeetTools PowerPoint XML Utilities
 *
 * Generates reusable Office Open XML fragments
 * for PowerPoint presentations.
 *
 * No PptxGenJS or external XML dependency.
 */

// ======================================================
// TYPES
// ======================================================

export interface XmlAttribute {
  name: string;
  value: string | number | boolean | null | undefined;
}

export interface XmlElementOptions {
  attributes?: XmlAttribute[];
  selfClosing?: boolean;
}

export interface PptxXmlTransform {
  x: number;
  y: number;
  width: number;
  height: number;
  rotation?: number;
}

export interface PptxXmlColor {
  hex: string;
  alpha?: number;
}

export interface PptxXmlRelationship {
  id: string;
  type: string;
  target: string;
  targetMode?: "External" | "Internal";
}

export interface PptxXmlTextRun {
  text: string;
  fontFamily?: string;
  fontSize?: number;
  color?: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
}

export interface PptxXmlParagraph {
  runs: PptxXmlTextRun[];
  alignment?: "left" | "center" | "right" | "justify";
  level?: number;
}

export interface PptxXmlTextBodyOptions {
  marginLeft?: number;
  marginRight?: number;
  marginTop?: number;
  marginBottom?: number;
  verticalAlignment?: "top" | "middle" | "bottom";
  wrap?: boolean;
}

/**
 * Supported PowerPoint preset geometries.
 *
 * Keep this union aligned with PptxSlideShapeType
 * in pptxSlides.ts.
 */
export type PptxXmlGeometry =
  | "rect"
  | "roundRect"
  | "ellipse"
  | "line"
  | "triangle"
  | "rtTriangle"
  | "diamond"
  | "parallelogram"
  | "hexagon"
  | "pentagon"
  | "arc"
  | "pie"
  | "star5"
  | "cloud";

// ======================================================
// CONSTANTS
// ======================================================

export const PPTX_EMU_PER_POINT = 12700;

export const PPTX_XML_NAMESPACES = {
  presentation:
    "http://schemas.openxmlformats.org/presentationml/2006/main",

  drawing:
    "http://schemas.openxmlformats.org/drawingml/2006/main",

  relationships:
    "http://schemas.openxmlformats.org/officeDocument/2006/relationships",

  packageRelationships:
    "http://schemas.openxmlformats.org/package/2006/relationships",

  contentTypes:
    "http://schemas.openxmlformats.org/package/2006/content-types",
} as const;

// ======================================================
// XML ESCAPING
// ======================================================

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function escapeXmlAttribute(value: string): string {
  return escapeXml(value);
}

// ======================================================
// XML UNESCAPING
// ======================================================

export function unescapeXml(value: string): string {
  return value
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

// ======================================================
// XML ELEMENT BUILDER
// ======================================================

export function createXmlElement(
  name: string,
  content = "",
  options: XmlElementOptions = {},
): string {
  const attributes = (options.attributes ?? [])
    .filter(
      (attribute) =>
        attribute.value !== null &&
        attribute.value !== undefined,
    )
    .map((attribute) => {
      return `${attribute.name}="${escapeXmlAttribute(
        String(attribute.value),
      )}"`;
    })
    .join(" ");

  const opening = attributes
    ? `<${name} ${attributes}`
    : `<${name}`;

  if (options.selfClosing) {
    return `${opening}/>`;
  }

  return `${opening}>${content}</${name}>`;
}

// ======================================================
// NUMBER HELPERS
// ======================================================

export function pointsToEmu(points: number): number {
  if (!Number.isFinite(points)) {
    throw new Error("Invalid point value.");
  }

  return Math.round(points * PPTX_EMU_PER_POINT);
}

export function emuToPoints(emu: number): number {
  if (!Number.isFinite(emu)) {
    throw new Error("Invalid EMU value.");
  }

  return emu / PPTX_EMU_PER_POINT;
}

export function degreesToPowerPointRotation(
  degrees: number,
): number {
  if (!Number.isFinite(degrees)) {
    throw new Error("Invalid rotation angle.");
  }

  return Math.round(degrees * 60000);
}

export function clampNumber(
  value: number,
  min: number,
  max: number,
): number {
  if (!Number.isFinite(value)) {
    return min;
  }

  return Math.max(min, Math.min(max, value));
}

// ======================================================
// COLOR HELPERS
// ======================================================

export function normalizeHexColor(
  color: string,
  fallback = "000000",
): string {
  const normalized = color
    .trim()
    .replace(/^#/, "")
    .toUpperCase();

  return /^[0-9A-F]{6}$/.test(normalized)
    ? normalized
    : fallback;
}

export function createSolidFillXml(
  color: string,
  alpha?: number,
): string {
  const normalized = normalizeHexColor(color);

  const alphaXml =
    alpha === undefined
      ? ""
      : `<a:alpha val="${Math.round(
          clampNumber(alpha, 0, 100) * 1000,
        )}"/>`;

  return `
<a:solidFill>
  <a:srgbClr val="${normalized}">
    ${alphaXml}
  </a:srgbClr>
</a:solidFill>`;
}

export function createNoFillXml(): string {
  return "<a:noFill/>";
}

// ======================================================
// TRANSFORM XML
// ======================================================

export function createTransformXml(
  transform: PptxXmlTransform,
): string {
  const rotation =
    transform.rotation !== undefined &&
    transform.rotation !== 0
      ? ` rot="${degreesToPowerPointRotation(
          transform.rotation,
        )}"`
      : "";

  return `
<a:xfrm${rotation}>
  <a:off
    x="${pointsToEmu(transform.x)}"
    y="${pointsToEmu(transform.y)}"/>
  <a:ext
    cx="${pointsToEmu(transform.width)}"
    cy="${pointsToEmu(transform.height)}"/>
</a:xfrm>`;
}

// ======================================================
// GEOMETRY XML
// ======================================================

export function createPresetGeometryXml(
  geometry: PptxXmlGeometry,
): string {
  return `
<a:prstGeom prst="${geometry}">
  <a:avLst/>
</a:prstGeom>`;
}

export function createCustomGeometryXml(
  pathXml: string,
): string {
  return `
<a:custGeom>
  <a:avLst/>
  <a:gdLst/>
  <a:ahLst/>
  <a:cxnLst/>
  <a:rect l="0" t="0" r="100000" b="100000"/>
  <a:pathLst>
    ${pathXml}
  </a:pathLst>
</a:custGeom>`;
}

// ======================================================
// LINE XML
// ======================================================

export function createLineXml(
  color = "000000",
  width = 1,
  transparency?: number,
): string {
  const alpha =
    transparency === undefined
      ? undefined
      : 100 - clampNumber(transparency, 0, 100);

  const fill =
    alpha === undefined
      ? createSolidFillXml(color)
      : createSolidFillXml(color, alpha);

  return `
<a:ln w="${pointsToEmu(width)}">
  ${fill}
  <a:prstDash val="solid"/>
  <a:round/>
</a:ln>`;
}

export function createNoLineXml(): string {
  return "<a:ln><a:noFill/></a:ln>";
}

// ======================================================
// RELATIONSHIP XML
// ======================================================

export function createRelationshipXml(
  relationship: PptxXmlRelationship,
): string {
  const targetMode =
    relationship.targetMode === "External"
      ? ' TargetMode="External"'
      : "";

  return `
<Relationship
  Id="${escapeXml(relationship.id)}"
  Type="${escapeXml(relationship.type)}"
  Target="${escapeXml(relationship.target)}"${targetMode}/>`;
}

export function createRelationshipsXml(
  relationships: PptxXmlRelationship[],
): string {
  const body = relationships
    .map(createRelationshipXml)
    .join("");

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships
 xmlns="${PPTX_XML_NAMESPACES.packageRelationships}">
${body}
</Relationships>`;
}

// ======================================================
// TEXT RUN XML
// ======================================================

export function createTextRunXml(
  run: PptxXmlTextRun,
): string {
  const fontSize = Math.round(
    clampNumber(run.fontSize ?? 18, 1, 4000) * 100,
  );

  const font = escapeXml(run.fontFamily ?? "Arial");
  const color = normalizeHexColor(run.color ?? "000000");

  const bold = run.bold ? ' b="1"' : "";
  const italic = run.italic ? ' i="1"' : "";
  const underline = run.underline ? ' u="sng"' : "";

  return `
<a:r>
  <a:rPr
    lang="en-US"
    sz="${fontSize}"${bold}${italic}${underline}>
    <a:solidFill>
      <a:srgbClr val="${color}"/>
    </a:solidFill>
    <a:latin typeface="${font}"/>
  </a:rPr>
  <a:t xml:space="preserve">${escapeXml(run.text)}</a:t>
</a:r>`;
}

// ======================================================
// TEXT PARAGRAPH XML
// ======================================================

export function createTextParagraphXml(
  paragraph: PptxXmlParagraph,
): string {
  const alignment = {
    left: "l",
    center: "ctr",
    right: "r",
    justify: "just",
  }[paragraph.alignment ?? "left"];

  const level = clampNumber(paragraph.level ?? 0, 0, 8);

  const runs =
    paragraph.runs.length > 0
      ? paragraph.runs.map(createTextRunXml).join("")
      : '<a:r><a:rPr lang="en-US"/><a:t></a:t></a:r>';

  return `
<a:p>
  <a:pPr algn="${alignment}" lvl="${level}"/>
  ${runs}
  <a:endParaRPr lang="en-US"/>
</a:p>`;
}

// ======================================================
// TEXT BODY XML
// ======================================================

export function createTextBodyXml(
  paragraphs: PptxXmlParagraph[],
  options: PptxXmlTextBodyOptions = {},
): string {
  const marginLeft = pointsToEmu(options.marginLeft ?? 5);
  const marginRight = pointsToEmu(options.marginRight ?? 5);
  const marginTop = pointsToEmu(options.marginTop ?? 5);
  const marginBottom = pointsToEmu(options.marginBottom ?? 5);

  const anchor = {
    top: "t",
    middle: "ctr",
    bottom: "b",
  }[options.verticalAlignment ?? "top"];

  const wrap = options.wrap === false ? "none" : "square";

  const body = paragraphs
    .map(createTextParagraphXml)
    .join("");

  return `
<p:txBody>
  <a:bodyPr
    wrap="${wrap}"
    lIns="${marginLeft}"
    rIns="${marginRight}"
    tIns="${marginTop}"
    bIns="${marginBottom}"
    anchor="${anchor}"/>
  <a:lstStyle/>
  ${body}
</p:txBody>`;
}

// ======================================================
// SHAPE XML
// ======================================================

export interface PptxXmlShapeOptions {
  id: number;
  name?: string;
  transform: PptxXmlTransform;

  // FIX: Includes all shapes used by pptxSlides.ts.
  geometry?: PptxXmlGeometry;

  fill?: string;
  lineColor?: string;
  lineWidth?: number;
  textBody?: string;
}

export function createShapeXml(
  options: PptxXmlShapeOptions,
): string {
  const geometry = options.geometry ?? "rect";

  const fill = options.fill
    ? createSolidFillXml(options.fill)
    : createNoFillXml();

  const line = options.lineColor
    ? createLineXml(
        options.lineColor,
        options.lineWidth ?? 1,
      )
    : createNoLineXml();

  return `
<p:sp>
  <p:nvSpPr>
    <p:cNvPr
      id="${options.id}"
      name="${escapeXml(options.name ?? `Shape ${options.id}`)}"/>
    <p:cNvSpPr/>
    <p:nvPr/>
  </p:nvSpPr>
  <p:spPr>
    ${createTransformXml(options.transform)}
    ${createPresetGeometryXml(geometry)}
    ${fill}
    ${line}
  </p:spPr>
  ${options.textBody ?? ""}
</p:sp>`;
}

// ======================================================
// PICTURE XML
// ======================================================

export interface PptxXmlPictureOptions {
  id: number;
  name?: string;
  relationshipId: string;
  transform: PptxXmlTransform;
  lockAspectRatio?: boolean;
}

export function createPictureXml(
  options: PptxXmlPictureOptions,
): string {
  const lock =
    options.lockAspectRatio === false
      ? ""
      : ' noChangeAspect="1"';

  return `
<p:pic>
  <p:nvPicPr>
    <p:cNvPr
      id="${options.id}"
      name="${escapeXml(options.name ?? `Picture ${options.id}`)}"/>
    <p:cNvPicPr>
      <a:picLocks${lock}/>
    </p:cNvPicPr>
    <p:nvPr/>
  </p:nvPicPr>
  <p:blipFill>
    <a:blip r:embed="${escapeXml(options.relationshipId)}"/>
    <a:stretch>
      <a:fillRect/>
    </a:stretch>
  </p:blipFill>
  <p:spPr>
    ${createTransformXml(options.transform)}
    ${createPresetGeometryXml("rect")}
  </p:spPr>
</p:pic>`;
}

// ======================================================
// SLIDE ROOT XML
// ======================================================

export interface PptxXmlSlideOptions {
  shapes: string[];
  background?: string;
}

export function createSlideXml(
  options: PptxXmlSlideOptions,
): string {
  const background = normalizeHexColor(
    options.background ?? "FFFFFF",
  );

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld
 xmlns:a="${PPTX_XML_NAMESPACES.drawing}"
 xmlns:r="${PPTX_XML_NAMESPACES.relationships}"
 xmlns:p="${PPTX_XML_NAMESPACES.presentation}">
 <p:cSld>
  <p:bg>
   <p:bgPr>
    ${createSolidFillXml(background)}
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
   ${options.shapes.join("\n")}
  </p:spTree>
 </p:cSld>
 <p:clrMapOvr><a:masterClrMapping/></p:clrMapOvr>
</p:sld>`;
}

// ======================================================
// CONTENT TYPES XML
// ======================================================

export interface PptxContentTypeOverride {
  partName: string;
  contentType: string;
}

export function createContentTypesXml(
  overrides: PptxContentTypeOverride[] = [],
  imageExtensions: string[] = ["png", "jpg", "jpeg", "gif"],
): string {
  const contentTypes: Record<string, string> = {
    png: "image/png",
    jpg: "image/jpeg",
    jpeg: "image/jpeg",
    gif: "image/gif",
  };

  const uniqueExtensions = [...new Set(imageExtensions)];

  const defaults = [
    `<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>`,
    `<Default Extension="xml" ContentType="application/xml"/>`,
    ...uniqueExtensions.map((extension) => {
      const normalizedExtension = extension.toLowerCase();
      const contentType = contentTypes[normalizedExtension];

      if (!contentType) {
        throw new Error(
          `Unsupported image extension: ${extension}`,
        );
      }

      return `<Default Extension="${escapeXml(
        normalizedExtension,
      )}" ContentType="${contentType}"/>`;
    }),
  ].join("");

  const overrideXml = overrides
    .map(
      (item) => `
<Override
 PartName="${escapeXml(item.partName)}"
 ContentType="${escapeXml(item.contentType)}"/>`,
    )
    .join("");

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="${PPTX_XML_NAMESPACES.contentTypes}">
${defaults}
${overrideXml}
</Types>`;
}

// ======================================================
// XML DOCUMENT HEADER
// ======================================================

export function createXmlDocument(
  rootElement: string,
): string {
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
${rootElement}`;
}
