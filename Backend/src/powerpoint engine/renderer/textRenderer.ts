
import type {
  PdfColor,
  PdfMatrix,
  PdfPoint,
} from "../shared/types.js";

import type { PdfCanvas } from "./canvas.js";

// ======================================================
// TYPES
// ======================================================

export interface TextFont {
  name: string;
  unitsPerEm: number;
  ascent: number;
  descent: number;
  widths?: Map<number, number>;
  defaultWidth?: number;
}

export interface TextRenderState {
  font: TextFont;

  fontSize: number;

  characterSpacing: number;
  wordSpacing: number;

  horizontalScaling: number;
  leading: number;

  rise: number;

  renderingMode: number;

  fillColor: PdfColor;
  strokeColor: PdfColor;

  lineWidth: number;

  textMatrix: PdfMatrix;
  ctm: PdfMatrix;
}

export interface TextRenderOptions {
  x: number;
  y: number;

  text: string;

  state: TextRenderState;

  rotation?: number;

  maxWidth?: number;
}

export interface TextRenderResult {
  x: number;
  y: number;

  endX: number;
  endY: number;

  width: number;
  height: number;

  characterCount: number;
}

export interface TextGlyph {
  character: string;
  codePoint: number;

  x: number;
  y: number;

  advance: number;

  width: number;
}

// ======================================================
// CONSTANTS
// ======================================================

const DEFAULT_FONT_UNITS = 1000;

const DEFAULT_FONT_ASCENT = 800;

const DEFAULT_FONT_DESCENT = -200;

// ======================================================
// MATRIX HELPERS
// ======================================================

function multiplyMatrix(
  first: PdfMatrix,
  second: PdfMatrix,
): PdfMatrix {
  return {
    a:
      first.a * second.a +
      first.c * second.b,

    b:
      first.b * second.a +
      first.d * second.b,

    c:
      first.a * second.c +
      first.c * second.d,

    d:
      first.b * second.c +
      first.d * second.d,

    e:
      first.a * second.e +
      first.c * second.f +
      first.e,

    f:
      first.b * second.e +
      first.d * second.f +
      first.f,
  };
}

function transformPoint(
  matrix: PdfMatrix,
  point: PdfPoint,
): PdfPoint {
  return {
    x:
      matrix.a * point.x +
      matrix.c * point.y +
      matrix.e,

    y:
      matrix.b * point.x +
      matrix.d * point.y +
      matrix.f,
  };
}

function rotationMatrix(
  angle: number,
): PdfMatrix {
  const radians = (angle * Math.PI) / 180;

  const cosine = Math.cos(radians);
  const sine = Math.sin(radians);

  return {
    a: cosine,
    b: sine,
    c: -sine,
    d: cosine,
    e: 0,
    f: 0,
  };
}

// ======================================================
// COLOR HELPERS
// ======================================================

function clampColor(value: number): number {
  return Math.max(
    0,
    Math.min(255, Math.round(value)),
  );
}

function normalizeColor(color: PdfColor): PdfColor {
  return {
    r: clampColor(color.r),
    g: clampColor(color.g),
    b: clampColor(color.b),
    a: clampColor(color.a ?? 255),
  };
}

// ======================================================
// FONT HELPERS
// ======================================================

function getFontUnits(font: TextFont): number {
  return font.unitsPerEm > 0
    ? font.unitsPerEm
    : DEFAULT_FONT_UNITS;
}

function getGlyphWidth(
  font: TextFont,
  codePoint: number,
): number {
  const width = font.widths?.get(codePoint);

  if (width !== undefined && Number.isFinite(width)) {
    return width;
  }

  return font.defaultWidth ?? 500;
}

function getGlyphAdvance(
  character: string,
  codePoint: number,
  state: TextRenderState,
): number {
  const units = getFontUnits(state.font);

  const glyphWidth = getGlyphWidth(
    state.font,
    codePoint,
  );

  const fontWidth =
    (glyphWidth / units) * state.fontSize;

  const characterSpacing = state.characterSpacing;

  const wordSpacing =
    character === " "
      ? state.wordSpacing
      : 0;

  const horizontalScaling =
    state.horizontalScaling / 100;

  return (
    fontWidth +
    characterSpacing +
    wordSpacing
  ) * horizontalScaling;
}

// ======================================================
// GLYPH POSITIONING
// ======================================================

export function calculateTextGlyphs(
  text: string,
  state: TextRenderState,
  startX = 0,
  startY = 0,
): TextGlyph[] {
  const glyphs: TextGlyph[] = [];

  let currentX = startX;

  for (const character of text) {
    const codePoint = character.codePointAt(0) ?? 0;

    const advance = getGlyphAdvance(
      character,
      codePoint,
      state,
    );

    const units = getFontUnits(state.font);

    const width =
      (getGlyphWidth(state.font, codePoint) / units) *
      state.fontSize;

    glyphs.push({
      character,
      codePoint,
      x: currentX,
      y: startY + state.rise,
      advance,
      width,
    });

    currentX += advance;
  }

  return glyphs;
}

// ======================================================
// BASIC VECTOR GLYPH RENDERER
// ======================================================

/**
 * This is a fallback renderer, not a complete font engine.
 *
 * It draws simplified glyph boxes. Real font outlines,
 * TrueType/CFF parsing and hinting will be handled by
 * a future font-outline renderer.
 */

function drawFallbackGlyph(
  canvas: PdfCanvas,
  glyph: TextGlyph,
  state: TextRenderState,
  matrix: PdfMatrix,
): void {
  if (
    glyph.character === " " ||
    glyph.character === "\t" ||
    glyph.character === "\n" ||
    glyph.character === "\r"
  ) {
    return;
  }

  const font = state.font;

  const units = getFontUnits(font);

  const ascent =
    ((font.ascent ?? DEFAULT_FONT_ASCENT) / units) *
    state.fontSize;

  const descent =
    ((font.descent ?? DEFAULT_FONT_DESCENT) / units) *
    state.fontSize;

  const glyphWidth = Math.max(
    0.5,
    glyph.width * 0.85,
  );

  const glyphHeight = Math.max(
    0.5,
    ascent - descent,
  );

  const topLeft = transformPoint(matrix, {
    x: glyph.x,
    y: glyph.y + ascent,
  });

  const bottomRight = transformPoint(matrix, {
    x: glyph.x + glyphWidth,
    y: glyph.y + descent,
  });

  const x = Math.min(
    topLeft.x,
    bottomRight.x,
  );

  const y = Math.min(
    topLeft.y,
    bottomRight.y,
  );

  const width = Math.abs(
    bottomRight.x - topLeft.x,
  );

  const height = Math.abs(
    bottomRight.y - topLeft.y,
  );

  const mode = state.renderingMode;

  const fillEnabled =
    mode === 0 ||
    mode === 2 ||
    mode === 4 ||
    mode === 6;

  const strokeEnabled =
    mode === 1 ||
    mode === 2 ||
    mode === 5 ||
    mode === 6;

  if (fillEnabled) {
    canvas.fillRect(
      {
        x,
        y,
        width,
        height,
      },
      normalizeColor(state.fillColor),
    );
  }

  if (strokeEnabled) {
    canvas.strokeRect(
      {
        x,
        y,
        width,
        height,
      },
      normalizeColor(state.strokeColor),
      state.lineWidth,
    );
  }
}

// ======================================================
// TEXT RENDERER
// ======================================================

export class PdfTextRenderer {
  constructor(
    private readonly canvas: PdfCanvas,
  ) {}

  // ====================================================
  // RENDER TEXT
  // ====================================================

  renderText(
    options: TextRenderOptions,
  ): TextRenderResult {
    const {
      text,
      state,
      rotation = 0,
    } = options;

    if (!text) {
      return {
        x: options.x,
        y: options.y,
        endX: options.x,
        endY: options.y,
        width: 0,
        height: 0,
        characterCount: 0,
      };
    }

    const glyphs = calculateTextGlyphs(
      text,
      state,
      options.x,
      options.y,
    );

    const textRotation = rotationMatrix(rotation);

    const matrix = multiplyMatrix(
      state.ctm,
      multiplyMatrix(
        state.textMatrix,
        textRotation,
      ),
    );

    for (const glyph of glyphs) {
      if (
        options.maxWidth !== undefined &&
        glyph.x - options.x > options.maxWidth
      ) {
        break;
      }

      drawFallbackGlyph(
        this.canvas,
        glyph,
        state,
        matrix,
      );
    }

    const totalWidth = glyphs.reduce(
      (total, glyph) => total + glyph.advance,
      0,
    );

    const fontUnits = getFontUnits(state.font);

    const fontHeight =
      ((state.font.ascent - state.font.descent) /
        fontUnits) *
      state.fontSize;

    const endPoint = transformPoint(matrix, {
      x: options.x + totalWidth,
      y: options.y,
    });

    return {
      x: options.x,
      y: options.y,

      endX: endPoint.x,
      endY: endPoint.y,

      width: totalWidth,
      height: fontHeight,

      characterCount: glyphs.length,
    };
  }

  // ====================================================
  // RENDER TEXT WITH MATRIX
  // ====================================================

  renderTextAt(
    text: string,
    x: number,
    y: number,
    state: TextRenderState,
  ): TextRenderResult {
    return this.renderText({
      text,
      x,
      y,
      state,
    });
  }

  // ====================================================
  // MEASURE TEXT
  // ====================================================

  measureText(
    text: string,
    state: TextRenderState,
  ): number {
    const glyphs = calculateTextGlyphs(
      text,
      state,
    );

    return glyphs.reduce(
      (total, glyph) => total + glyph.advance,
      0,
    );
  }

  // ====================================================
  // RENDER MULTIPLE LINES
  // ====================================================

  renderLines(
    lines: string[],
    x: number,
    y: number,
    state: TextRenderState,
  ): TextRenderResult[] {
    const results: TextRenderResult[] = [];

    let currentY = y;

    const leading =
      state.leading > 0
        ? state.leading
        : state.fontSize * 1.2;

    for (const line of lines) {
      const result = this.renderText({
        text: line,
        x,
        y: currentY,
        state,
      });

      results.push(result);

      currentY -= leading;
    }

    return results;
  }

  // ====================================================
  // RENDER CHARACTER SPACING
  // ====================================================

  renderCharacterSpacedText(
    text: string,
    x: number,
    y: number,
    state: TextRenderState,
  ): TextRenderResult {
    return this.renderText({
      text,
      x,
      y,
      state,
    });
  }

  // ====================================================
  // RENDER WORD SPACING
  // ====================================================

  renderWordSpacedText(
    text: string,
    x: number,
    y: number,
    state: TextRenderState,
  ): TextRenderResult {
    return this.renderText({
      text,
      x,
      y,
      state,
    });
  }
}

// ======================================================
// FACTORY
// ======================================================

export function createPdfTextRenderer(
  canvas: PdfCanvas,
): PdfTextRenderer {
  return new PdfTextRenderer(canvas);
}

// ======================================================
// DEFAULT STATE
// ======================================================

export function createDefaultTextRenderState(): TextRenderState {
  return {
    font: {
      name: "Helvetica",
      unitsPerEm: DEFAULT_FONT_UNITS,
      ascent: DEFAULT_FONT_ASCENT,
      descent: DEFAULT_FONT_DESCENT,
      defaultWidth: 500,
    },

    fontSize: 12,

    characterSpacing: 0,
    wordSpacing: 0,

    horizontalScaling: 100,
    leading: 14,

    rise: 0,

    renderingMode: 0,

    fillColor: {
      r: 0,
      g: 0,
      b: 0,
      a: 255,
    },

    strokeColor: {
      r: 0,
      g: 0,
      b: 0,
      a: 255,
    },

    lineWidth: 1,

    textMatrix: {
      a: 1,
      b: 0,
      c: 0,
      d: 1,
      e: 0,
      f: 0,
    },

    ctm: {
      a: 1,
      b: 0,
      c: 0,
      d: 1,
      e: 0,
      f: 0,
    },
  };
}
