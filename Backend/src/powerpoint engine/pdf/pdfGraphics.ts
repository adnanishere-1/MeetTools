
import {
  MAX_PDF_NESTING_DEPTH,
  MAX_PDF_OBJECTS,
} from "../shared/limits.js";

// =====================================
// Types
// =====================================

export type PdfMatrix = [
  number,
  number,
  number,
  number,
  number,
  number,
];

export type PdfPoint = {
  x: number;
  y: number;
};

export type PdfColor =
  | {
      space: "gray";
      components: number[];
    }
  | {
      space: "rgb";
      components: number[];
    }
  | {
      space: "cmyk";
      components: number[];
    }
  | {
      space: "pattern";
      components: number[];
      patternName?: string;
    }
  | {
      space: "unknown";
      components: number[];
    };

export type PdfLineCap = 0 | 1 | 2;
export type PdfLineJoin = 0 | 1 | 2;

export interface PdfDashPattern {
  array: number[];
  phase: number;
}

export interface PdfGraphicsState {
  ctm: PdfMatrix;

  lineWidth: number;
  lineCap: PdfLineCap;
  lineJoin: PdfLineJoin;
  miterLimit: number;
  dashPattern: PdfDashPattern;

  renderingIntent: string;
  flatness: number;

  strokeColor: PdfColor;
  fillColor: PdfColor;

  strokeColorSpace: string;
  fillColorSpace: string;

  alphaConstant: number;
  fillAlphaConstant: number;
  strokeAlphaConstant: number;

  blendMode: string;
  softMask: unknown | null;

  clippingPath: PdfPathCommand[];
}

export type PdfPathCommand =
  | { type: "moveTo"; point: PdfPoint }
  | { type: "lineTo"; point: PdfPoint }
  | {
      type: "curveTo";
      control1: PdfPoint;
      control2: PdfPoint;
      point: PdfPoint;
    }
  | {
      type: "curveToInitial";
      control2: PdfPoint;
      point: PdfPoint;
    }
  | {
      type: "curveToFinal";
      control1: PdfPoint;
      point: PdfPoint;
    }
  | { type: "closePath" }
  | {
      type: "rectangle";
      x: number;
      y: number;
      width: number;
      height: number;
    };

export type PdfPathPaintMode =
  | "stroke"
  | "fill"
  | "fillEvenOdd"
  | "fillStroke"
  | "fillStrokeEvenOdd"
  | "closeStroke"
  | "closeFillStroke"
  | "closeFillStrokeEvenOdd"
  | "end";

export interface PdfGraphicsCommand {
  type:
    | "saveState"
    | "restoreState"
    | "transform"
    | "lineStyle"
    | "dashPattern"
    | "renderingIntent"
    | "flatness"
    | "strokeColor"
    | "fillColor"
    | "strokeColorSpace"
    | "fillColorSpace"
    | "path"
    | "clip"
    | "extGState"
    | "unknown";

  operator: string;
  state: PdfGraphicsState;

  matrix?: PdfMatrix;
  path?: PdfPathCommand[];
  paintMode?: PdfPathPaintMode;
  color?: PdfColor;
  value?: unknown;
}

export interface PdfGraphicsOperation {
  operator: string;
  operands: unknown[];
}

export interface PdfGraphicsOptions {
  initialMatrix?: PdfMatrix;
  maxOperations?: number;
  maxStateDepth?: number;
  strict?: boolean;
}

export interface PdfGraphicsResult {
  commands: PdfGraphicsCommand[];
  finalState: PdfGraphicsState;
  operationCount: number;
  warnings: string[];
}

// =====================================
// Constants
// =====================================

const IDENTITY_MATRIX: PdfMatrix = [
  1, 0, 0, 1, 0, 0,
];

const DEFAULT_MAX_OPERATIONS = MAX_PDF_OBJECTS;
const DEFAULT_MAX_STATE_DEPTH = MAX_PDF_NESTING_DEPTH;

const VALID_LINE_CAPS = new Set([0, 1, 2]);
const VALID_LINE_JOINS = new Set([0, 1, 2]);

// =====================================
// Default Graphics State
// =====================================

export function createDefaultGraphicsState(
  initialMatrix: PdfMatrix = IDENTITY_MATRIX,
): PdfGraphicsState {
  return {
    ctm: [...initialMatrix] as PdfMatrix,

    lineWidth: 1,
    lineCap: 0,
    lineJoin: 0,
    miterLimit: 10,

    dashPattern: {
      array: [],
      phase: 0,
    },

    renderingIntent: "RelativeColorimetric",
    flatness: 1,

    strokeColor: {
      space: "gray",
      components: [0],
    },

    fillColor: {
      space: "gray",
      components: [0],
    },

    strokeColorSpace: "DeviceGray",
    fillColorSpace: "DeviceGray",

    alphaConstant: 1,
    fillAlphaConstant: 1,
    strokeAlphaConstant: 1,

    blendMode: "Normal",
    softMask: null,

    clippingPath: [],
  };
}

// =====================================
// Value Helpers
// =====================================

function isNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function getNumber(
  operands: unknown[],
  index: number,
  fallback = 0,
): number {
  const value = operands[index];
  return isNumber(value) ? value : fallback;
}

function getNumbers(
  operands: unknown[],
  count: number,
): number[] | null {
  if (operands.length < count) {
    return null;
  }

  const values = operands.slice(0, count);

  if (!values.every(isNumber)) {
    return null;
  }

  return values as number[];
}

function getName(value: unknown): string | null {
  if (
    value &&
    typeof value === "object" &&
    "type" in value &&
    value.type === "name" &&
    "value" in value &&
    typeof value.value === "string"
  ) {
    return value.value;
  }

  if (typeof value === "string") {
    return value;
  }

  return null;
}

function getArray(value: unknown): unknown[] | null {
  if (Array.isArray(value)) {
    return value;
  }

  if (
    value &&
    typeof value === "object" &&
    "type" in value &&
    value.type === "array" &&
    "items" in value &&
    Array.isArray(value.items)
  ) {
    return value.items;
  }

  return null;
}

// =====================================
// Matrix Operations
// =====================================

/**
 * Multiplies two PDF transformation matrices.
 *
 * PDF matrix:
 * [a b c d e f]
 *
 * x' = ax + cy + e
 * y' = bx + dy + f
 */
export function multiplyPdfMatrices(
  first: PdfMatrix,
  second: PdfMatrix,
): PdfMatrix {
  const [a1, b1, c1, d1, e1, f1] = first;
  const [a2, b2, c2, d2, e2, f2] = second;

  return [
    a1 * a2 + c1 * b2,
    b1 * a2 + d1 * b2,
    a1 * c2 + c1 * d2,
    b1 * c2 + d1 * d2,
    a1 * e2 + c1 * f2 + e1,
    b1 * e2 + d1 * f2 + f1,
  ];
}

export function transformPdfPoint(
  matrix: PdfMatrix,
  point: PdfPoint,
): PdfPoint {
  const [a, b, c, d, e, f] = matrix;

  return {
    x: a * point.x + c * point.y + e,
    y: b * point.x + d * point.y + f,
  };
}

function isValidMatrix(values: number[]): values is PdfMatrix {
  return values.length === 6 && values.every(Number.isFinite);
}

// =====================================
// Color Helpers
// =====================================

function createColor(
  space: PdfColor["space"],
  components: number[],
  patternName?: string,
): PdfColor {
  return {
    space,
    components: components.map((component) =>
      Math.max(0, Math.min(1, component)),
    ),
    ...(patternName ? { patternName } : {}),
  };
}

function getColorFromOperator(
  operator: string,
  operands: unknown[],
): PdfColor | null {
  let values: number[];

  switch (operator) {
    case "G":
    case "g":
      values = getNumbers(operands, 1) ?? [];
      return values.length === 1
        ? createColor("gray", values)
        : null;

    case "RG":
    case "rg":
      values = getNumbers(operands, 3) ?? [];
      return values.length === 3
        ? createColor("rgb", values)
        : null;

    case "K":
    case "k":
      values = getNumbers(operands, 4) ?? [];
      return values.length === 4
        ? createColor("cmyk", values)
        : null;

    case "SC":
    case "sc":
    case "SCN":
    case "scn": {
      const numericValues = operands.filter(isNumber);

      if (numericValues.length === 0) {
        const patternName = getName(operands[operands.length - 1]);

        if (patternName) {
          return createColor("pattern", [], patternName);
        }

        return null;
      }

      return createColor("unknown", numericValues);
    }

    default:
      return null;
  }
}

// =====================================
// Path Helpers
// =====================================

function createPoint(
  operands: unknown[],
  xIndex: number,
  yIndex: number,
): PdfPoint | null {
  const x = operands[xIndex];
  const y = operands[yIndex];

  if (!isNumber(x) || !isNumber(y)) {
    return null;
  }

  return { x, y };
}

// =====================================
// Graphics Parser
// =====================================

export class PdfGraphicsParser {
  private state: PdfGraphicsState;

  private stateStack: PdfGraphicsState[] = [];

  private commands: PdfGraphicsCommand[] = [];

  private warnings: string[] = [];

  private currentPath: PdfPathCommand[] = [];

  private maxOperations: number;

  private maxStateDepth: number;

  private strict: boolean;

  private operationCount = 0;

  constructor(options: PdfGraphicsOptions = {}) {
    this.state = createDefaultGraphicsState(
      options.initialMatrix ?? IDENTITY_MATRIX,
    );

    this.maxOperations =
      options.maxOperations ?? DEFAULT_MAX_OPERATIONS;

    this.maxStateDepth =
      options.maxStateDepth ?? DEFAULT_MAX_STATE_DEPTH;

    this.strict = options.strict ?? false;
  }

  // -----------------------------------
  // Public API
  // -----------------------------------

  parse(
    operations: readonly PdfGraphicsOperation[],
  ): PdfGraphicsResult {
    if (operations.length > this.maxOperations) {
      throw new Error(
        `PDF graphics operation limit exceeded: ${operations.length}`,
      );
    }

    for (const operation of operations) {
      this.operationCount++;

      this.processOperation(operation);
    }

    if (this.stateStack.length > 0) {
      this.warnings.push(
        `PDF graphics state stack contains ${this.stateStack.length} unclosed state(s).`,
      );
    }

    return {
      commands: this.commands,
      finalState: this.cloneState(this.state),
      operationCount: this.operationCount,
      warnings: this.warnings,
    };
  }

  // -----------------------------------
  // Operator Dispatcher
  // -----------------------------------

  private processOperation(
    operation: PdfGraphicsOperation,
  ): void {
    const { operator, operands } = operation;

    switch (operator) {
      case "q":
        this.saveState();
        return;

      case "Q":
        this.restoreState();
        return;

      case "cm":
        this.applyMatrix(operands);
        return;

      case "w":
        this.setLineWidth(operands);
        return;

      case "J":
        this.setLineCap(operands);
        return;

      case "j":
        this.setLineJoin(operands);
        return;

      case "M":
        this.setMiterLimit(operands);
        return;

      case "d":
        this.setDashPattern(operands);
        return;

      case "ri":
        this.setRenderingIntent(operands);
        return;

      case "i":
        this.setFlatness(operands);
        return;

      case "G":
      case "g":
      case "RG":
      case "rg":
      case "K":
      case "k":
      case "SC":
      case "sc":
      case "SCN":
      case "scn":
        this.setColor(operator, operands);
        return;

      case "CS":
        this.setColorSpace("stroke", operands);
        return;

      case "cs":
        this.setColorSpace("fill", operands);
        return;

      case "m":
      case "l":
      case "c":
      case "v":
      case "y":
      case "h":
      case "re":
        this.addPathOperator(operator, operands);
        return;

      case "S":
      case "s":
      case "f":
      case "F":
      case "f*":
      case "B":
      case "B*":
      case "b":
      case "b*":
      case "n":
        this.paintPath(operator);
        return;

      case "W":
      case "W*":
        this.clipPath(operator);
        return;

      case "gs":
        this.applyExtendedGraphicsState(operands);
        return;

      default:
        this.addCommand({
          type: "unknown",
          operator,
          value: operands,
        });
    }
  }

  // -----------------------------------
  // State Stack
  // -----------------------------------

  private saveState(): void {
    if (this.stateStack.length >= this.maxStateDepth) {
      this.handleError("PDF graphics state nesting limit exceeded.");
      return;
    }

    this.stateStack.push(this.cloneState(this.state));

    this.addCommand({
      type: "saveState",
      operator: "q",
    });
  }

  private restoreState(): void {
    const previousState = this.stateStack.pop();

    if (!previousState) {
      this.handleError(
        "PDF graphics state restore operator Q has no matching q.",
      );
      return;
    }

    this.state = previousState;

    this.addCommand({
      type: "restoreState",
      operator: "Q",
    });
  }

  private cloneState(
    state: PdfGraphicsState,
  ): PdfGraphicsState {
    return {
      ...state,

      ctm: [...state.ctm] as PdfMatrix,

      dashPattern: {
        array: [...state.dashPattern.array],
        phase: state.dashPattern.phase,
      },

      strokeColor: {
        ...state.strokeColor,
        components: [...state.strokeColor.components],
      },

      fillColor: {
        ...state.fillColor,
        components: [...state.fillColor.components],
      },

      clippingPath: state.clippingPath.map((command) => ({
        ...command,
      })) as PdfPathCommand[],
    };
  }

  // -----------------------------------
  // Transformation
  // -----------------------------------

  private applyMatrix(operands: unknown[]): void {
    const values = getNumbers(operands, 6);

    if (!values || !isValidMatrix(values)) {
      this.handleError("Invalid cm transformation matrix.");
      return;
    }

    const matrix = values as PdfMatrix;

    this.state.ctm = multiplyPdfMatrices(
      this.state.ctm,
      matrix,
    );

    this.addCommand({
      type: "transform",
      operator: "cm",
      matrix: [...matrix] as PdfMatrix,
    });
  }

  // -----------------------------------
  // Line Style
  // -----------------------------------

  private setLineWidth(operands: unknown[]): void {
    const width = getNumber(operands, 0, NaN);

    if (!Number.isFinite(width) || width < 0) {
      this.handleError("Invalid PDF line width.");
      return;
    }

    this.state.lineWidth = width;

    this.addCommand({
      type: "lineStyle",
      operator: "w",
      value: width,
    });
  }

  private setLineCap(operands: unknown[]): void {
    const value = getNumber(operands, 0, NaN);

    if (!VALID_LINE_CAPS.has(value)) {
      this.handleError("Invalid PDF line cap value.");
      return;
    }

    this.state.lineCap = value as PdfLineCap;

    this.addCommand({
      type: "lineStyle",
      operator: "J",
      value,
    });
  }

  private setLineJoin(operands: unknown[]): void {
    const value = getNumber(operands, 0, NaN);

    if (!VALID_LINE_JOINS.has(value)) {
      this.handleError("Invalid PDF line join value.");
      return;
    }

    this.state.lineJoin = value as PdfLineJoin;

    this.addCommand({
      type: "lineStyle",
      operator: "j",
      value,
    });
  }

  private setMiterLimit(operands: unknown[]): void {
    const value = getNumber(operands, 0, NaN);

    if (!Number.isFinite(value) || value < 1) {
      this.handleError("Invalid PDF miter limit.");
      return;
    }

    this.state.miterLimit = value;

    this.addCommand({
      type: "lineStyle",
      operator: "M",
      value,
    });
  }

  private setDashPattern(operands: unknown[]): void {
    const dashArray = getArray(operands[0]);
    const phase = operands[1];

    if (
      !dashArray ||
      !isNumber(phase) ||
      !dashArray.every(
        (item) => isNumber(item) && item >= 0,
      )
    ) {
      this.handleError("Invalid PDF dash pattern.");
      return;
    }

    this.state.dashPattern = {
      array: dashArray as number[],
      phase,
    };

    this.addCommand({
      type: "dashPattern",
      operator: "d",
      value: {
        array: [...dashArray],
        phase,
      },
    });
  }

  private setRenderingIntent(
    operands: unknown[],
  ): void {
    const intent = getName(operands[0]);

    if (!intent) {
      this.handleError("Invalid PDF rendering intent.");
      return;
    }

    this.state.renderingIntent = intent;

    this.addCommand({
      type: "renderingIntent",
      operator: "ri",
      value: intent,
    });
  }

  private setFlatness(operands: unknown[]): void {
    const value = getNumber(operands, 0, NaN);

    if (
      !Number.isFinite(value) ||
      value < 0 ||
      value > 100
    ) {
      this.handleError("Invalid PDF flatness value.");
      return;
    }

    this.state.flatness = value;

    this.addCommand({
      type: "flatness",
      operator: "i",
      value,
    });
  }

  // -----------------------------------
  // Colors
  // -----------------------------------

  private setColor(
    operator: string,
    operands: unknown[],
  ): void {
    const color = getColorFromOperator(
      operator,
      operands,
    );

    if (!color) {
      this.handleError(
        `Invalid operands for PDF color operator ${operator}.`,
      );
      return;
    }

    const isStroke = [
      "G",
      "RG",
      "K",
      "SC",
      "SCN",
    ].includes(operator);

    if (isStroke) {
      this.state.strokeColor = color;
    } else {
      this.state.fillColor = color;
    }

    this.addCommand({
      type: isStroke ? "strokeColor" : "fillColor",
      operator,
      color,
    });
  }

  private setColorSpace(
    target: "stroke" | "fill",
    operands: unknown[],
  ): void {
    const colorSpace = getName(operands[0]);

    if (!colorSpace) {
      this.handleError("Invalid PDF color space.");
      return;
    }

    if (target === "stroke") {
      this.state.strokeColorSpace = colorSpace;
    } else {
      this.state.fillColorSpace = colorSpace;
    }

    this.addCommand({
      type:
        target === "stroke"
          ? "strokeColorSpace"
          : "fillColorSpace",
      operator: target === "stroke" ? "CS" : "cs",
      value: colorSpace,
    });
  }

  // -----------------------------------
  // Path Construction
  // -----------------------------------

  private addPathOperator(
    operator: string,
    operands: unknown[],
  ): void {
    switch (operator) {
      case "m": {
        const point = createPoint(operands, 0, 1);

        if (!point) {
          this.handleError("Invalid m path operands.");
          return;
        }

        this.currentPath.push({
          type: "moveTo",
          point,
        });
        break;
      }

      case "l": {
        const point = createPoint(operands, 0, 1);

        if (!point) {
          this.handleError("Invalid l path operands.");
          return;
        }

        this.currentPath.push({
          type: "lineTo",
          point,
        });
        break;
      }

      case "c": {
        const control1 = createPoint(operands, 0, 1);
        const control2 = createPoint(operands, 2, 3);
        const point = createPoint(operands, 4, 5);

        if (!control1 || !control2 || !point) {
          this.handleError("Invalid c path operands.");
          return;
        }

        this.currentPath.push({
          type: "curveTo",
          control1,
          control2,
          point,
        });
        break;
      }

      case "v": {
        const control2 = createPoint(operands, 0, 1);
        const point = createPoint(operands, 2, 3);

        if (!control2 || !point) {
          this.handleError("Invalid v path operands.");
          return;
        }

        this.currentPath.push({
          type: "curveToInitial",
          control2,
          point,
        });
        break;
      }

      case "y": {
        const control1 = createPoint(operands, 0, 1);
        const point = createPoint(operands, 2, 3);

        if (!control1 || !point) {
          this.handleError("Invalid y path operands.");
          return;
        }

        this.currentPath.push({
          type: "curveToFinal",
          control1,
          point,
        });
        break;
      }

      case "h":
        this.currentPath.push({
          type: "closePath",
        });
        break;

      case "re": {
        const values = getNumbers(operands, 4);

        if (!values) {
          this.handleError("Invalid re path operands.");
          return;
        }

        const [x, y, width, height] = values;

        this.currentPath.push({
          type: "rectangle",
          x,
          y,
          width,
          height,
        });
        break;
      }
    }

    this.addCommand({
      type: "path",
      operator,
      path: this.currentPath.map((command) => ({
        ...command,
      })) as PdfPathCommand[],
    });
  }

  // -----------------------------------
  // Path Painting
  // -----------------------------------

  private paintPath(operator: string): void {
    const paintModes: Record<
      string,
      PdfPathPaintMode
    > = {
      S: "stroke",
      s: "closeStroke",
      f: "fill",
      F: "fill",
      "f*": "fillEvenOdd",
      B: "fillStroke",
      "B*": "fillStrokeEvenOdd",
      b: "closeFillStroke",
      "b*": "closeFillStrokeEvenOdd",
      n: "end",
    };

    const mode = paintModes[operator];

    if (!mode) {
      return;
    }

    this.addCommand({
      type: "path",
      operator,
      path: this.currentPath.map((command) => ({
        ...command,
      })) as PdfPathCommand[],
      paintMode: mode,
    });

    this.currentPath = [];
  }

  // -----------------------------------
  // Clipping
  // -----------------------------------

  private clipPath(operator: string): void {
    this.state.clippingPath = this.currentPath.map(
      (command) => ({
        ...command,
      }),
    ) as PdfPathCommand[];

    this.addCommand({
      type: "clip",
      operator,
      path: this.state.clippingPath,
      value: operator === "W*" ? "evenOdd" : "nonZero",
    });

    // PDF clipping operators modify the clipping path
    // but do not end the current path. The following
    // path-painting operator normally ends it.
  }

  // -----------------------------------
  // Extended Graphics State
  // -----------------------------------

  private applyExtendedGraphicsState(
    operands: unknown[],
  ): void {
    const name = getName(operands[0]);

    if (!name) {
      this.handleError("Invalid gs graphics state name.");
      return;
    }

    // Actual ExtGState dictionary lookup is performed
    // by the resource resolver in the integration layer.
    this.addCommand({
      type: "extGState",
      operator: "gs",
      value: {
        resourceName: name,
      },
    });
  }

  // -----------------------------------
  // Output Helpers
  // -----------------------------------

  private addCommand(
    command: Omit<
      PdfGraphicsCommand,
      "state"
    >,
  ): void {
    this.commands.push({
      ...command,
      state: this.cloneState(this.state),
    });
  }

  private handleError(message: string): void {
    if (this.strict) {
      throw new Error(message);
    }

    this.warnings.push(message);
  }
}

// =====================================
// Public Helper
// =====================================

export function parsePdfGraphics(
  operations: readonly PdfGraphicsOperation[],
  options: PdfGraphicsOptions = {},
): PdfGraphicsResult {
  const parser = new PdfGraphicsParser(options);

  return parser.parse(operations);
}
