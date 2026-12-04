
import type {
  PdfPage,
  PdfColor,
  PdfMatrix,
  RenderOptions,
  RenderedPage,
} from "../shared/types.js";

import { PdfCanvas } from "./canvas.js";

import {
  PdfTextRenderer,
  createDefaultTextRenderState,
  type TextRenderOptions,
  type TextRenderState,
} from "./textRenderer.js";

import {
  PdfImageRenderer,
  type ImageRenderOptions,
} from "./imageRenderer.js";

import {
  PdfPathRenderer,
  type PdfPath,
  type PathRenderOptions,
} from "./pathRenderer.js";

// ======================================================
// PAGE RENDERER TYPES
// ======================================================

type PageRenderOptions = Partial<RenderOptions> & {
  channels?: 3 | 4;
};

export interface PageTextInstruction {
  text: string;
  x: number;
  y: number;
  state?: Partial<TextRenderState>;
  options?: Partial<TextRenderOptions>;
}

export interface PageImageInstruction {
  image: ImageRenderOptions;
}

export interface PagePathInstruction {
  path: PdfPath;
  options?: PathRenderOptions;
}

export interface PdfPageRenderInput {
  page: PdfPage;

  texts?: PageTextInstruction[];
  images?: PageImageInstruction[];
  paths?: PagePathInstruction[];

  options?: PageRenderOptions;

  background?: PdfColor;
}

export interface PdfPageRendererOptions {
  dpi?: number;
  scale?: number;

  maxWidth?: number;
  maxHeight?: number;

  channels?: 3 | 4;

  background?: PdfColor;

  antialias?: boolean;
}

export interface PdfPageRenderResult {
  pageNumber: number;

  width: number;
  height: number;

  scale: number;
  dpi: number;

  channels: 3 | 4;

  pixels: Uint8Array;

  renderedTexts: number;
  renderedImages: number;
  renderedPaths: number;
}

// ======================================================
// DEFAULTS
// ======================================================

const DEFAULT_DPI = 144;
const DEFAULT_SCALE = 2;

const DEFAULT_MAX_WIDTH = 12000;
const DEFAULT_MAX_HEIGHT = 12000;

const DEFAULT_CHANNELS: 3 | 4 = 4;

const DEFAULT_BACKGROUND: PdfColor = {
  r: 255,
  g: 255,
  b: 255,
  a: 255,
};

// ======================================================
// COLOR HELPERS
// ======================================================

function normalizeColor(color?: PdfColor): PdfColor {
  if (!color) {
    return { ...DEFAULT_BACKGROUND };
  }

  return {
    r: Math.max(0, Math.min(255, color.r)),
    g: Math.max(0, Math.min(255, color.g)),
    b: Math.max(0, Math.min(255, color.b)),
    a:
      color.a === undefined
        ? 255
        : Math.max(0, Math.min(255, color.a)),
  };
}

// ======================================================
// DIMENSION HELPERS
// ======================================================

function getPageDimensions(page: PdfPage): {
  width: number;
  height: number;
} {
  const width = Number(page.width);
  const height = Number(page.height);

  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    width <= 0 ||
    height <= 0
  ) {
    throw new Error(
      `Invalid PDF page dimensions: ${width} x ${height}`,
    );
  }

  return { width, height };
}

function calculateRenderDimensions(
  pageWidth: number,
  pageHeight: number,
  requestedScale: number,
  maxWidth: number,
  maxHeight: number,
): {
  width: number;
  height: number;
  scale: number;
} {
  if (
    !Number.isFinite(requestedScale) ||
    requestedScale <= 0
  ) {
    throw new Error("Render scale must be greater than zero.");
  }

  if (
    !Number.isFinite(maxWidth) ||
    !Number.isFinite(maxHeight) ||
    maxWidth <= 0 ||
    maxHeight <= 0
  ) {
    throw new Error("Maximum dimensions must be positive.");
  }

  const widthScale = maxWidth / pageWidth;
  const heightScale = maxHeight / pageHeight;

  const scale = Math.min(
    requestedScale,
    widthScale,
    heightScale,
  );

  if (!Number.isFinite(scale) || scale <= 0) {
    throw new Error(
      "Unable to calculate valid render dimensions.",
    );
  }

  return {
    width: Math.max(1, Math.ceil(pageWidth * scale)),
    height: Math.max(1, Math.ceil(pageHeight * scale)),
    scale,
  };
}

// ======================================================
// CANVAS FACTORY
// ======================================================

function createCanvas(
  width: number,
  height: number,
  channels: 3 | 4,
): PdfCanvas {
  return new PdfCanvas({
    width,
    height,
    channels,
  });
}

// ======================================================
// PAGE MATRIX
// PDF coordinates: bottom-left origin
// Canvas coordinates: top-left origin
// ======================================================

export function createPageMatrix(
  scale: number,
  canvasHeight: number,
): PdfMatrix {
  return {
    a: scale,
    b: 0,
    c: 0,
    d: -scale,
    e: 0,
    f: canvasHeight,
  };
}

function createIdentityMatrix(): PdfMatrix {
  return {
    a: 1,
    b: 0,
    c: 0,
    d: 1,
    e: 0,
    f: 0,
  };
}

// ======================================================
// PAGE RENDERER
// ======================================================

export class PdfPageRenderer {
  private readonly dpi: number;
  private readonly scale: number;

  private readonly maxWidth: number;
  private readonly maxHeight: number;

  private readonly channels: 3 | 4;

  private readonly background: PdfColor;

  constructor(options: PdfPageRendererOptions = {}) {
    this.dpi = options.dpi ?? DEFAULT_DPI;

    this.scale =
      options.scale ??
      (this.dpi / 72 || DEFAULT_SCALE);

    this.maxWidth = options.maxWidth ?? DEFAULT_MAX_WIDTH;
    this.maxHeight = options.maxHeight ?? DEFAULT_MAX_HEIGHT;

    this.channels = options.channels ?? DEFAULT_CHANNELS;

    this.background = normalizeColor(options.background);

    if (!Number.isFinite(this.dpi) || this.dpi <= 0) {
      throw new Error("DPI must be greater than zero.");
    }

    if (!Number.isFinite(this.scale) || this.scale <= 0) {
      throw new Error("Scale must be greater than zero.");
    }

    if (
      !Number.isInteger(this.maxWidth) ||
      !Number.isInteger(this.maxHeight) ||
      this.maxWidth <= 0 ||
      this.maxHeight <= 0
    ) {
      throw new Error(
        "Maximum render dimensions must be positive integers.",
      );
    }
  }

  // ====================================================
  // MAIN RENDER METHOD
  // ====================================================

  render(input: PdfPageRenderInput): PdfPageRenderResult {
    const { page } = input;

    const dimensions = getPageDimensions(page);

    const requestedScale =
      input.options?.scale ?? this.scale;

    const maxWidth =
      input.options?.maxWidth ?? this.maxWidth;

    const maxHeight =
      input.options?.maxHeight ?? this.maxHeight;

    const renderDimensions = calculateRenderDimensions(
      dimensions.width,
      dimensions.height,
      requestedScale,
      maxWidth,
      maxHeight,
    );

    const width = renderDimensions.width;
    const height = renderDimensions.height;
    const scale = renderDimensions.scale;

    const channels =
      input.options?.channels ?? this.channels;

    const background = normalizeColor(
      input.background ?? this.background,
    );

    const canvas = createCanvas(width, height, channels);

    canvas.clear(background);

    const pageMatrix = createPageMatrix(scale, height);

    // Render paths.
    let renderedPaths = 0;

    for (const instruction of input.paths ?? []) {
      this.renderPath(canvas, instruction, pageMatrix);
      renderedPaths++;
    }

    // Render images.
    let renderedImages = 0;

    for (const instruction of input.images ?? []) {
      this.renderImage(canvas, instruction, pageMatrix);
      renderedImages++;
    }

    // Render text.
    let renderedTexts = 0;

    for (const instruction of input.texts ?? []) {
      this.renderText(
        canvas,
        instruction,
        scale,
        height,
      );

      renderedTexts++;
    }

    const pixels = Uint8Array.from(canvas.getData());

    return {
      pageNumber: page.pageNumber,
      width,
      height,
      scale,
      dpi: scale * 72,
      channels,
      pixels,
      renderedTexts,
      renderedImages,
      renderedPaths,
    };
  }

  // ====================================================
  // PATH RENDERING
  // ====================================================

  private renderPath(
    canvas: PdfCanvas,
    instruction: PagePathInstruction,
    pageMatrix: PdfMatrix,
  ): void {
    const renderer = new PdfPathRenderer(canvas);

    renderer.render(
      instruction.path,
      {
        ...instruction.options,
        matrix: pageMatrix,
      },
    );
  }

  // ====================================================
  // IMAGE RENDERING
  // ====================================================

  private renderImage(
    canvas: PdfCanvas,
    instruction: PageImageInstruction,
    pageMatrix: PdfMatrix,
  ): void {
    const renderer = new PdfImageRenderer(canvas);

    const imageOptions = instruction.image;

    const originalMatrix =
      imageOptions.matrix ?? createIdentityMatrix();

    const combinedMatrix = multiplyMatrices(
      pageMatrix,
      originalMatrix,
    );

    renderer.render({
      ...imageOptions,
      matrix: combinedMatrix,
    });
  }

  // ====================================================
  // TEXT RENDERING
  // ====================================================

  private renderText(
    canvas: PdfCanvas,
    instruction: PageTextInstruction,
    scale: number,
    canvasHeight: number,
  ): void {
    const renderer = new PdfTextRenderer(canvas);

    const defaultState = createDefaultTextRenderState();

    const state: TextRenderState = {
      ...defaultState,
      ...instruction.state,
      fontSize:
        instruction.state?.fontSize ??
        defaultState.fontSize,
    };

    const transformedY =
      canvasHeight - instruction.y * scale;

    const textOptions: TextRenderOptions = {
      text: instruction.text,
      x: instruction.x * scale,
      y: transformedY,
      state: {
        ...state,
        fontSize: state.fontSize * scale,
      },
      rotation: instruction.options?.rotation,
      maxWidth:
        instruction.options?.maxWidth === undefined
          ? undefined
          : instruction.options.maxWidth * scale,
    };

    renderer.renderText(textOptions);
  }

  // ====================================================
  // RENDER PDF PAGE DIRECTLY
  // ====================================================

  renderPage(
    page: PdfPage,
    options: PageRenderOptions = {},
  ): PdfPageRenderResult {
    return this.render({
      page,
      options,
    });
  }

  // ====================================================
  // RENDER MULTIPLE PAGE INPUTS
  // ====================================================

  renderMany(
    inputs: PdfPageRenderInput[],
  ): PdfPageRenderResult[] {
    return inputs.map((input) => this.render(input));
  }

  // ====================================================
  // OUTPUT AS SHARED RENDERED PAGE
  // ====================================================

  renderToSharedPage(
    input: PdfPageRenderInput,
  ): RenderedPage {
    const result = this.render(input);

    return {
      pageNumber: result.pageNumber,
      width: result.width,
      height: result.height,
      pixels: result.pixels,
      channels: result.channels,
      resolution: result.dpi,
    };
  }
}

// ======================================================
// MATRIX MULTIPLICATION
// ======================================================

export function multiplyMatrices(
  first: PdfMatrix,
  second: PdfMatrix,
): PdfMatrix {
  return {
    a: first.a * second.a + first.c * second.b,
    b: first.b * second.a + first.d * second.b,

    c: first.a * second.c + first.c * second.d,
    d: first.b * second.c + first.d * second.d,

    e: first.a * second.e + first.c * second.f + first.e,
    f: first.b * second.e + first.d * second.f + first.f,
  };
}

// ======================================================
// FACTORY
// ======================================================

export function createPdfPageRenderer(
  options: PdfPageRendererOptions = {},
): PdfPageRenderer {
  return new PdfPageRenderer(options);
}

// ======================================================
// CONVENIENCE FUNCTION
// ======================================================

export function renderPdfPage(
  input: PdfPageRenderInput,
): PdfPageRenderResult {
  const renderer = createPdfPageRenderer({
    scale: input.options?.scale ?? DEFAULT_SCALE,
  });

  return renderer.render(input);
}
