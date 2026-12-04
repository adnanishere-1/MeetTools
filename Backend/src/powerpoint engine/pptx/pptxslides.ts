
/**
 * MeetTools PowerPoint Slide Builder
 *
 * Converts structured slide elements into PowerPoint
 * Open XML slide documents and relationships.
 *
 * Uses pptxXml.ts for XML generation.
 */

import {
  createSlideXml,
  createShapeXml,
  createPictureXml,
  createTextBodyXml,
  createRelationshipsXml,
  type PptxXmlRelationship,
  type PptxXmlParagraph,
  type PptxXmlTransform,
} from "./pptxXml.js";

// ======================================================
// TYPES
// ======================================================

export type PptxSlideShapeType =
  | "rect"
  | "roundRect"
  | "ellipse"
  | "line"
  | "triangle"
  | "diamond";

export type PptxSlideImageFormat =
  | "png"
  | "jpg"
  | "jpeg"
  | "gif";

export interface PptxSlideTextStyle {
  fontFamily?: string;
  fontSize?: number;
  color?: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  alignment?: "left" | "center" | "right" | "justify";
  verticalAlignment?: "top" | "middle" | "bottom";
  marginLeft?: number;
  marginRight?: number;
  marginTop?: number;
  marginBottom?: number;
}

export interface PptxSlideText {
  type: "text";
  id?: string;
  text: string;
  x: number;
  y: number;
  width: number;
  height: number;
  style?: PptxSlideTextStyle;
}

export interface PptxSlideShape {
  type: "shape";
  id?: string;
  shape: PptxSlideShapeType;
  x: number;
  y: number;
  width: number;
  height: number;
  fill?: string;
  lineColor?: string;
  lineWidth?: number;
  rotation?: number;
}

export interface PptxSlideImage {
  type: "image";
  id?: string;
  data: Uint8Array;
  format: PptxSlideImageFormat;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation?: number;
  altText?: string;
}

export type PptxSlideElement =
  | PptxSlideText
  | PptxSlideShape
  | PptxSlideImage;

export interface PptxSlideDefinition {
  id?: string;
  name?: string;
  width: number;
  height: number;
  background?: string;
  elements: PptxSlideElement[];
}

export interface PptxSlideBuildOptions {
  defaultFont?: string;
  defaultFontSize?: number;
  includeBackground?: boolean;
  maxElements?: number;
  maxImageBytes?: number;
}

export interface PptxSlideImageAsset {
  relationshipId: string;
  fileName: string;
  format: PptxSlideImageFormat;
  data: Uint8Array;
}

export interface PptxBuiltSlide {
  slideNumber: number;
  xml: string;
  relationshipsXml: string;
  relationships: PptxXmlRelationship[];
  images: PptxSlideImageAsset[];
  width: number;
  height: number;
  elementCount: number;
}

// ======================================================
// CONSTANTS
// ======================================================

const DEFAULT_FONT = "Arial";
const DEFAULT_FONT_SIZE = 18;

const DEFAULT_BACKGROUND = "FFFFFF";

const DEFAULT_MAX_ELEMENTS = 10000;
const DEFAULT_MAX_IMAGE_BYTES = 50 * 1024 * 1024;

const IMAGE_RELATIONSHIP_TYPE =
  "http://schemas.openxmlformats.org/officeDocument/2006/relationships/image";

const LAYOUT_RELATIONSHIP_TYPE =
  "http://schemas.openxmlformats.org/officeDocument/2006/relationships/slideLayout";

const SUPPORTED_IMAGE_FORMATS = new Set<PptxSlideImageFormat>([
  "png",
  "jpg",
  "jpeg",
  "gif",
]);

const SUPPORTED_SHAPES = new Set<PptxSlideShapeType>([
  "rect",
  "roundRect",
  "ellipse",
  "line",
  "triangle",
  "diamond",
]);

// ======================================================
// VALIDATION HELPERS
// ======================================================

function assertFiniteNumber(
  value: number,
  label: string,
): void {
  if (!Number.isFinite(value)) {
    throw new Error(`Invalid ${label}.`);
  }
}

function assertPositiveDimension(
  value: number,
  label: string,
): void {
  assertFiniteNumber(value, label);

  if (value <= 0) {
    throw new Error(`${label} must be greater than zero.`);
  }
}

function validateColor(
  color: string | undefined,
  label: string,
): void {
  if (color === undefined) {
    return;
  }

  if (!/^[0-9a-fA-F]{6}$/.test(color)) {
    throw new Error(
      `${label} must be a six-character hexadecimal color.`,
    );
  }
}

function validateElementPosition(
  element: PptxSlideElement,
): void {
  assertFiniteNumber(element.x, "element x");
  assertFiniteNumber(element.y, "element y");

  assertPositiveDimension(element.width, "element width");
  assertPositiveDimension(element.height, "element height");

  if (
    "rotation" in element &&
    element.rotation !== undefined &&
    !Number.isFinite(element.rotation)
  ) {
    throw new Error("Element rotation must be finite.");
  }
}

function validateTextElement(
  element: PptxSlideText,
): void {
  if (typeof element.text !== "string") {
    throw new Error("Text element must contain a string.");
  }

  const style = element.style;

  if (!style) {
    return;
  }

  if (
    style.fontSize !== undefined &&
    (!Number.isFinite(style.fontSize) || style.fontSize <= 0)
  ) {
    throw new Error("Text font size must be greater than zero.");
  }

  validateColor(style.color, "Text color");

  for (const [label, value] of [
    ["marginLeft", style.marginLeft],
    ["marginRight", style.marginRight],
    ["marginTop", style.marginTop],
    ["marginBottom", style.marginBottom],
  ] as const) {
    if (value !== undefined && !Number.isFinite(value)) {
      throw new Error(`Text ${label} must be finite.`);
    }
  }
}

function validateShape(
  element: PptxSlideShape,
): void {
  if (!SUPPORTED_SHAPES.has(element.shape)) {
    throw new Error(`Unsupported shape type: ${element.shape}`);
  }

  validateColor(element.fill, "Shape fill");
  validateColor(element.lineColor, "Shape line color");

  if (
    element.lineWidth !== undefined &&
    (!Number.isFinite(element.lineWidth) || element.lineWidth < 0)
  ) {
    throw new Error("Shape line width cannot be negative.");
  }
}

function validateImage(
  image: PptxSlideImage,
  maxImageBytes: number,
): void {
  if (!(image.data instanceof Uint8Array)) {
    throw new Error("Image data must be a Uint8Array.");
  }

  if (image.data.length === 0) {
    throw new Error("Image data is empty.");
  }

  if (image.data.length > maxImageBytes) {
    throw new Error("Image exceeds the configured size limit.");
  }

  if (!SUPPORTED_IMAGE_FORMATS.has(image.format)) {
    throw new Error(`Unsupported image format: ${image.format}`);
  }
}

function validateSlide(
  slide: PptxSlideDefinition,
  options: PptxSlideBuildOptions,
): void {
  if (!slide || typeof slide !== "object") {
    throw new Error("Invalid slide definition.");
  }

  if (!Array.isArray(slide.elements)) {
    throw new Error("Slide elements must be an array.");
  }

  assertPositiveDimension(slide.width, "slide width");
  assertPositiveDimension(slide.height, "slide height");

  validateColor(slide.background, "Slide background");

  const maxElements =
    options.maxElements ?? DEFAULT_MAX_ELEMENTS;

  const maxImageBytes =
    options.maxImageBytes ?? DEFAULT_MAX_IMAGE_BYTES;

  if (!Number.isInteger(maxElements) || maxElements < 1) {
    throw new Error("Maximum element count must be a positive integer.");
  }

  if (!Number.isInteger(maxImageBytes) || maxImageBytes < 1) {
    throw new Error("Maximum image size must be a positive integer.");
  }

  if (slide.elements.length > maxElements) {
    throw new Error(
      `Slide exceeds maximum element count (${maxElements}).`,
    );
  }

  for (const element of slide.elements) {
    if (!element || typeof element !== "object") {
      throw new Error("Invalid slide element.");
    }

    validateElementPosition(element);

    switch (element.type) {
      case "text":
        validateTextElement(element);
        break;

      case "shape":
        validateShape(element);
        break;

      case "image":
        validateImage(element, maxImageBytes);
        break;

      default:
        throw new Error(
          `Unsupported slide element type: ${
            (element as { type?: unknown }).type
          }`,
        );
    }
  }
}

// ======================================================
// IMAGE FORMAT HELPERS
// ======================================================

function normalizeImageExtension(
  format: PptxSlideImageFormat,
): string {
  return format === "jpeg" ? "jpg" : format;
}

// ======================================================
// TRANSFORM HELPERS
// ======================================================

function createElementTransform(
  element: {
    x: number;
    y: number;
    width: number;
    height: number;
    rotation?: number;
  },
): PptxXmlTransform {
  return {
    x: element.x,
    y: element.y,
    width: element.width,
    height: element.height,
    rotation: element.rotation,
  };
}

// ======================================================
// TEXT PARAGRAPH BUILDER
// ======================================================

function createStyledParagraphs(
  element: PptxSlideText,
  options: PptxSlideBuildOptions,
): PptxXmlParagraph[] {
  const style = element.style ?? {};

  const lines = element.text.split(/\r\n|\r|\n/);

  return lines.map((line) => ({
    alignment: style.alignment ?? "left",
    runs: [
      {
        text: line,
        fontFamily:
          style.fontFamily ??
          options.defaultFont ??
          DEFAULT_FONT,
        fontSize:
          style.fontSize ??
          options.defaultFontSize ??
          DEFAULT_FONT_SIZE,
        color: style.color ?? "000000",
        bold: style.bold ?? false,
        italic: style.italic ?? false,
        underline: style.underline ?? false,
      },
    ],
  }));
}

// ======================================================
// TEXT ELEMENT BUILDER
// ======================================================

function buildTextElement(
  element: PptxSlideText,
  elementId: number,
  options: PptxSlideBuildOptions,
): string {
  const style = element.style ?? {};

  const paragraphs = createStyledParagraphs(
    element,
    options,
  );

  const textBody = createTextBodyXml(paragraphs, {
    marginLeft: style.marginLeft ?? 5,
    marginRight: style.marginRight ?? 5,
    marginTop: style.marginTop ?? 5,
    marginBottom: style.marginBottom ?? 5,
    verticalAlignment: style.verticalAlignment ?? "top",
  });

  return createShapeXml({
    id: elementId,
    name: element.id ?? `Text ${elementId}`,
    transform: createElementTransform(element),
    geometry: "rect",
    textBody,
  });
}

// ======================================================
// SHAPE ELEMENT BUILDER
// ======================================================

function buildShapeElement(
  element: PptxSlideShape,
  elementId: number,
): string {
  return createShapeXml({
    id: elementId,
    name: element.id ?? `Shape ${elementId}`,
    transform: createElementTransform(element),
    geometry: element.shape,
    fill: element.fill,
    lineColor: element.lineColor,
    lineWidth: element.lineWidth ?? 1,
  });
}

// ======================================================
// IMAGE ELEMENT BUILDER
// ======================================================

function buildImageElement(
  element: PptxSlideImage,
  elementId: number,
  relationshipId: string,
): string {
  return createPictureXml({
    id: elementId,
    name: element.id ?? element.altText ?? `Image ${elementId}`,
    relationshipId,
    transform: createElementTransform(element),
    lockAspectRatio: true,
  });
}

// ======================================================
// SLIDE BUILDER CLASS
// ======================================================

export class PptxSlideBuilder {
  private readonly options: PptxSlideBuildOptions;

  constructor(options: PptxSlideBuildOptions = {}) {
    const defaultFontSize =
      options.defaultFontSize ?? DEFAULT_FONT_SIZE;

    const maxElements =
      options.maxElements ?? DEFAULT_MAX_ELEMENTS;

    const maxImageBytes =
      options.maxImageBytes ?? DEFAULT_MAX_IMAGE_BYTES;

    if (
      !Number.isFinite(defaultFontSize) ||
      defaultFontSize <= 0
    ) {
      throw new Error("Default font size must be greater than zero.");
    }

    if (!Number.isInteger(maxElements) || maxElements < 1) {
      throw new Error("Maximum elements must be a positive integer.");
    }

    if (!Number.isInteger(maxImageBytes) || maxImageBytes < 1) {
      throw new Error("Maximum image bytes must be a positive integer.");
    }

    this.options = {
      defaultFont: options.defaultFont ?? DEFAULT_FONT,
      defaultFontSize,
      includeBackground: options.includeBackground ?? true,
      maxElements,
      maxImageBytes,
    };
  }

  build(
    slide: PptxSlideDefinition,
    slideNumber: number,
  ): PptxBuiltSlide {
    if (!Number.isInteger(slideNumber) || slideNumber < 1) {
      throw new Error("Slide number must be a positive integer.");
    }

    validateSlide(slide, this.options);

    const shapeXml: string[] = [];
    const images: PptxSlideImageAsset[] = [];
    const relationships: PptxXmlRelationship[] = [];

    let elementId = 2;
    let imageIndex = 1;

    // Every slide needs a relationship to its layout.
    relationships.push({
      id: "rIdLayout",
      type: LAYOUT_RELATIONSHIP_TYPE,
      target: "../slideLayouts/slideLayout1.xml",
    });

    for (const element of slide.elements) {
      if (element.type === "text") {
        shapeXml.push(
          buildTextElement(
            element,
            elementId++,
            this.options,
          ),
        );

        continue;
      }

      if (element.type === "shape") {
        shapeXml.push(
          buildShapeElement(element, elementId++),
        );

        continue;
      }

      const extension = normalizeImageExtension(element.format);

      const fileName =
        `slide${slideNumber}_image${imageIndex}.${extension}`;

      const relationshipId = `rId${imageIndex}`;

      relationships.push({
        id: relationshipId,
        type: IMAGE_RELATIONSHIP_TYPE,
        target: `../media/${fileName}`,
      });

      images.push({
        relationshipId,
        fileName,
        format: element.format,
        data: Uint8Array.from(element.data),
      });

      shapeXml.push(
        buildImageElement(
          element,
          elementId++,
          relationshipId,
        ),
      );

      imageIndex++;
    }

    const background = this.options.includeBackground
      ? slide.background ?? DEFAULT_BACKGROUND
      : DEFAULT_BACKGROUND;

    const xml = createSlideXml({
      shapes: shapeXml,
      background,
    });

    const relationshipsXml = createRelationshipsXml(
      relationships,
    );

    return {
      slideNumber,
      xml,
      relationshipsXml,
      relationships,
      images,
      width: slide.width,
      height: slide.height,
      elementCount: slide.elements.length,
    };
  }

  buildMany(
    slides: PptxSlideDefinition[],
  ): PptxBuiltSlide[] {
    if (!Array.isArray(slides)) {
      throw new Error("Slides must be an array.");
    }

    return slides.map((slide, index) =>
      this.build(slide, index + 1),
    );
  }
}

// ======================================================
// FACTORY
// ======================================================

export function createPptxSlideBuilder(
  options: PptxSlideBuildOptions = {},
): PptxSlideBuilder {
  return new PptxSlideBuilder(options);
}

// ======================================================
// CONVENIENCE FUNCTIONS
// ======================================================

export function buildPptxSlide(
  slide: PptxSlideDefinition,
  slideNumber = 1,
  options: PptxSlideBuildOptions = {},
): PptxBuiltSlide {
  return createPptxSlideBuilder(options).build(
    slide,
    slideNumber,
  );
}

export function buildPptxSlides(
  slides: PptxSlideDefinition[],
  options: PptxSlideBuildOptions = {},
): PptxBuiltSlide[] {
  return createPptxSlideBuilder(options).buildMany(slides);
}
