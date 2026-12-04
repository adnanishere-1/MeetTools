
import type {
  PdfColor,
  PdfMatrix,
  PdfPoint,
  PdfRectangle,
} from "../shared/types.js";

import type { PdfCanvas } from "./canvas.js";

// ======================================================
// TYPES
// ======================================================

export type PdfPathCommand =
  | { type: "moveTo"; x: number; y: number }
  | { type: "lineTo"; x: number; y: number }
  | {
      type: "curveTo";
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      x3: number;
      y3: number;
    }
  | {
      type: "curveToInitial";
      x2: number;
      y2: number;
      x3: number;
      y3: number;
    }
  | {
      type: "curveToFinal";
      x1: number;
      y1: number;
      x3: number;
      y3: number;
    }
  | { type: "closePath" }
  | { type: "rectangle"; x: number; y: number; width: number; height: number };

export interface PdfPath {
  commands: PdfPathCommand[];
}

export interface PathRenderOptions {
  fill?: PdfColor;
  stroke?: PdfColor;

  lineWidth?: number;

  lineCap?: 0 | 1 | 2;
  lineJoin?: 0 | 1 | 2;

  miterLimit?: number;

  dashPattern?: number[];
  dashPhase?: number;

  fillRule?: "nonzero" | "evenodd";

  matrix?: PdfMatrix;

  clip?: PdfRectangle;

  curveSteps?: number;
}

export interface PathRenderResult {
  pathCount: number;
  segmentCount: number;
  pixelsDrawn: number;
}

interface FlattenedSubpath {
  points: PdfPoint[];
  closed: boolean;
}

// ======================================================
// HELPERS
// ======================================================

function clamp(
  value: number,
  min: number,
  max: number,
): number {
  return Math.max(min, Math.min(max, value));
}

function identityMatrix(): PdfMatrix {
  return {
    a: 1,
    b: 0,
    c: 0,
    d: 1,
    e: 0,
    f: 0,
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

function distance(
  first: PdfPoint,
  second: PdfPoint,
): number {
  return Math.hypot(
    second.x - first.x,
    second.y - first.y,
  );
}

function lerp(
  first: number,
  second: number,
  amount: number,
): number {
  return first + (second - first) * amount;
}

function lerpPoint(
  first: PdfPoint,
  second: PdfPoint,
  amount: number,
): PdfPoint {
  return {
    x: lerp(first.x, second.x, amount),
    y: lerp(first.y, second.y, amount),
  };
}

function normalizeColor(color: PdfColor): PdfColor {
  return {
    r: clamp(Math.round(color.r), 0, 255),
    g: clamp(Math.round(color.g), 0, 255),
    b: clamp(Math.round(color.b), 0, 255),
    a: clamp(Math.round(color.a ?? 255), 0, 255),
  };
}

// ======================================================
// CUBIC BEZIER
// ======================================================

function cubicBezier(
  p0: PdfPoint,
  p1: PdfPoint,
  p2: PdfPoint,
  p3: PdfPoint,
  t: number,
): PdfPoint {
  const inverse = 1 - t;

  const inverseSquared = inverse * inverse;
  const tSquared = t * t;

  const inverseCubed = inverseSquared * inverse;
  const tCubed = tSquared * t;

  return {
    x:
      inverseCubed * p0.x +
      3 * inverseSquared * t * p1.x +
      3 * inverse * tSquared * p2.x +
      tCubed * p3.x,

    y:
      inverseCubed * p0.y +
      3 * inverseSquared * t * p1.y +
      3 * inverse * tSquared * p2.y +
      tCubed * p3.y,
  };
}

// ======================================================
// PATH FLATTENER
// ======================================================

export class PdfPathFlattener {
  flatten(
    path: PdfPath,
    options: Pick<PathRenderOptions, "curveSteps"> = {},
  ): FlattenedSubpath[] {
    const curveSteps = clamp(
      Math.floor(options.curveSteps ?? 20),
      4,
      256,
    );

    const subpaths: FlattenedSubpath[] = [];

    let current: FlattenedSubpath | null = null;

    let currentPoint: PdfPoint | null = null;

    let subpathStart: PdfPoint | null = null;

    const ensureSubpath = (): FlattenedSubpath => {
      if (!current) {
        current = {
          points: [],
          closed: false,
        };

        subpaths.push(current);
      }

      return current;
    };

    const addPoint = (point: PdfPoint): void => {
      const subpath = ensureSubpath();

      subpath.points.push(point);

      currentPoint = point;
    };

    for (const command of path.commands) {
      switch (command.type) {
        case "moveTo": {
          current = {
            points: [],
            closed: false,
          };

          subpaths.push(current);

          const point = {
            x: command.x,
            y: command.y,
          };

          current.points.push(point);

          currentPoint = point;
          subpathStart = point;

          break;
        }

        case "lineTo": {
          const point = {
            x: command.x,
            y: command.y,
          };

          if (!currentPoint) {
            addPoint(point);
          } else {
            addPoint(point);
          }

          break;
        }

        case "curveTo": {
          if (!currentPoint) {
            throw new Error(
              "PDF curve requires a current point",
            );
          }

          const p0 = currentPoint;

          const p1 = {
            x: command.x1,
            y: command.y1,
          };

          const p2 = {
            x: command.x2,
            y: command.y2,
          };

          const p3 = {
            x: command.x3,
            y: command.y3,
          };

          for (let step = 1; step <= curveSteps; step++) {
            addPoint(
              cubicBezier(
                p0,
                p1,
                p2,
                p3,
                step / curveSteps,
              ),
            );
          }

          break;
        }

        case "curveToInitial": {
          if (!currentPoint) {
            throw new Error(
              "PDF curve requires a current point",
            );
          }

          const p0 = currentPoint;

          const p1 = p0;

          const p2 = {
            x: command.x2,
            y: command.y2,
          };

          const p3 = {
            x: command.x3,
            y: command.y3,
          };

          for (let step = 1; step <= curveSteps; step++) {
            addPoint(
              cubicBezier(
                p0,
                p1,
                p2,
                p3,
                step / curveSteps,
              ),
            );
          }

          break;
        }

        case "curveToFinal": {
          if (!currentPoint) {
            throw new Error(
              "PDF curve requires a current point",
            );
          }

          const p0 = currentPoint;

          const p1 = {
            x: command.x1,
            y: command.y1,
          };

          const p2 = {
            x: command.x3,
            y: command.y3,
          };

          const p3 = p2;

          for (let step = 1; step <= curveSteps; step++) {
            addPoint(
              cubicBezier(
                p0,
                p1,
                p2,
                p3,
                step / curveSteps,
              ),
            );
          }

          break;
        }

        case "closePath": {
          if (current && current.points.length > 0) {
            current.closed = true;

            const first = current.points[0];
            const last =
              current.points[current.points.length - 1];

            if (
              first.x !== last.x ||
              first.y !== last.y
            ) {
              current.points.push({
                x: first.x,
                y: first.y,
              });
            }

            currentPoint = subpathStart ?? first;
          }

          break;
        }

        case "rectangle": {
          const x = command.x;
          const y = command.y;

          const width = command.width;
          const height = command.height;

          const points: PdfPoint[] = [
            { x, y },
            { x: x + width, y },
            { x: x + width, y: y + height },
            { x, y: y + height },
            { x, y },
          ];

          current = {
            points,
            closed: true,
          };

          subpaths.push(current);

          currentPoint = points[0];
          subpathStart = points[0];

          break;
        }
      }
    }

    return subpaths;
  }
}

// ======================================================
// PATH RENDERER
// ======================================================

export class PdfPathRenderer {
  private readonly flattener = new PdfPathFlattener();

  constructor(
    private readonly canvas: PdfCanvas,
  ) {}

  // ====================================================
  // MAIN RENDER
  // ====================================================

  render(
    path: PdfPath,
    options: PathRenderOptions = {},
  ): PathRenderResult {
    const flattened = this.flattener.flatten(
      path,
      options,
    );

    const matrix = options.matrix ?? identityMatrix();

    const transformed = flattened.map((subpath) => ({
      closed: subpath.closed,

      points: subpath.points.map((point) =>
        transformPoint(matrix, point),
      ),
    }));

    let segmentCount = 0;
    let pixelsDrawn = 0;

    if (options.fill) {
      for (const subpath of transformed) {
        if (
          subpath.closed &&
          subpath.points.length >= 3
        ) {
          pixelsDrawn += this.fillSubpaths(
            transformed,
            options.fill,
            options.fillRule ?? "nonzero",
            options.clip,
          );

          break;
        }
      }
    }

    if (options.stroke) {
      for (const subpath of transformed) {
        if (subpath.points.length < 2) {
          continue;
        }

        const count = this.strokeSubpath(
          subpath.points,
          subpath.closed,
          options,
        );

        segmentCount += count;

        pixelsDrawn += count;
      }
    }

    return {
      pathCount: transformed.length,
      segmentCount,
      pixelsDrawn,
    };
  }

  // ====================================================
  // STROKE
  // ====================================================

  private strokeSubpath(
    points: PdfPoint[],
    closed: boolean,
    options: PathRenderOptions,
  ): number {
    const color = normalizeColor(
      options.stroke ?? {
        r: 0,
        g: 0,
        b: 0,
      },
    );

    const lineWidth = Math.max(
      0.5,
      options.lineWidth ?? 1,
    );

    const dashPattern =
      options.dashPattern ?? [];

    const dashPhase =
      options.dashPhase ?? 0;

    let segmentCount = 0;

    let dashPosition = 0;

    let dashIndex = 0;

    let dashRemaining =
      dashPattern.length > 0
        ? Math.max(0.001, dashPattern[0])
        : Infinity;

    let dashOn = true;

    if (dashPattern.length > 0) {
      const total = dashPattern.reduce(
        (sum, value) => sum + Math.max(0, value),
        0,
      );

      if (total > 0) {
        let phase = ((dashPhase % total) + total) % total;

        while (phase >= dashRemaining) {
          phase -= dashRemaining;

          dashIndex =
            (dashIndex + 1) % dashPattern.length;

          dashRemaining = Math.max(
            0.001,
            dashPattern[dashIndex],
          );

          dashOn = !dashOn;
        }

        dashRemaining -= phase;
      }
    }

    const segmentTotal =
      closed
        ? points.length
        : points.length - 1;

    for (let i = 0; i < segmentTotal; i++) {
      const first = points[i];

      const second =
        points[(i + 1) % points.length];

      const length = distance(first, second);

      if (length === 0) {
        continue;
      }

      let consumed = 0;

      while (consumed < length) {
        const available = Math.min(
          dashRemaining,
          length - consumed,
        );

        const startT = consumed / length;
        const endT = (consumed + available) / length;

        if (dashOn) {
          const start = lerpPoint(
            first,
            second,
            startT,
          );

          const end = lerpPoint(
            first,
            second,
            endT,
          );

          this.drawThickLine(
            start,
            end,
            color,
            lineWidth,
            options.clip,
          );
        }

        consumed += available;

        dashRemaining -= available;

        if (dashRemaining <= 0.0001) {
          if (dashPattern.length === 0) {
            dashRemaining = Infinity;
          } else {
            dashIndex =
              (dashIndex + 1) % dashPattern.length;

            dashRemaining = Math.max(
              0.001,
              dashPattern[dashIndex],
            );

            dashOn = !dashOn;
          }
        }
      }

      segmentCount++;
      dashPosition += length;
    }

    return segmentCount;
  }

  // ====================================================
  // THICK LINE
  // ====================================================

  private drawThickLine(
    start: PdfPoint,
    end: PdfPoint,
    color: PdfColor,
    lineWidth: number,
    clip?: PdfRectangle,
  ): void {
    const dx = end.x - start.x;
    const dy = end.y - start.y;

    const lengthSquared = dx * dx + dy * dy;

    if (lengthSquared === 0) {
      this.canvas.fillCircle(
        start.x,
        start.y,
        lineWidth / 2,
        color,
      );

      return;
    }

    const radius = lineWidth / 2;

    const minX = Math.max(
      0,
      Math.floor(Math.min(start.x, end.x) - radius),
    );

    const maxX = Math.min(
      this.canvas.width - 1,
      Math.ceil(Math.max(start.x, end.x) + radius),
    );

    const minY = Math.max(
      0,
      Math.floor(Math.min(start.y, end.y) - radius),
    );

    const maxY = Math.min(
      this.canvas.height - 1,
      Math.ceil(Math.max(start.y, end.y) + radius),
    );

    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        if (
          clip &&
          (
            x < clip.x ||
            y < clip.y ||
            x >= clip.x + clip.width ||
            y >= clip.y + clip.height
          )
        ) {
          continue;
        }

        const px = x - start.x;
        const py = y - start.y;

        const projection = clamp(
          (px * dx + py * dy) / lengthSquared,
          0,
          1,
        );

        const nearestX = start.x + projection * dx;
        const nearestY = start.y + projection * dy;

        const distanceToLine = Math.hypot(
          x - nearestX,
          y - nearestY,
        );

        if (distanceToLine <= radius) {
          this.canvas.setPixel(x, y, color);
        }
      }
    }
  }

  // ====================================================
  // FILL SUBPATHS
  // ====================================================

  private fillSubpaths(
    subpaths: FlattenedSubpath[],
    color: PdfColor,
    fillRule: "nonzero" | "evenodd",
    clip?: PdfRectangle,
  ): number {
    const closedPaths = subpaths.filter(
      (subpath) =>
        subpath.closed &&
        subpath.points.length >= 3,
    );

    if (closedPaths.length === 0) {
      return 0;
    }

    const allPoints = closedPaths.flatMap(
      (subpath) => subpath.points,
    );

    const minY = Math.max(
      0,
      Math.floor(
        Math.min(...allPoints.map((point) => point.y)),
      ),
    );

    const maxY = Math.min(
      this.canvas.height - 1,
      Math.ceil(
        Math.max(...allPoints.map((point) => point.y)),
      ),
    );

    let pixelsDrawn = 0;

    for (let y = minY; y <= maxY; y++) {
      const scanY = y + 0.5;

      const intersections: number[] = [];

      let windingNumber = 0;

      for (const subpath of closedPaths) {
        const points = subpath.points;

        for (let i = 0; i < points.length - 1; i++) {
          const first = points[i];
          const second = points[i + 1];

          const crosses =
            (first.y <= scanY && second.y > scanY) ||
            (first.y > scanY && second.y <= scanY);

          if (!crosses) {
            continue;
          }

          const t =
            (scanY - first.y) /
            (second.y - first.y);

          const intersectionX =
            first.x + t * (second.x - first.x);

          intersections.push(intersectionX);

          if (second.y > first.y) {
            windingNumber++;
          } else {
            windingNumber--;
          }
        }
      }

      intersections.sort((a, b) => a - b);

      if (fillRule === "evenodd") {
        for (
          let i = 0;
          i + 1 < intersections.length;
          i += 2
        ) {
          pixelsDrawn += this.fillHorizontalSpan(
            y,
            intersections[i],
            intersections[i + 1],
            color,
            clip,
          );
        }
      } else if (windingNumber !== 0) {
        // Basic nonzero fill fallback.
        // For complex nested contours, winding must be
        // evaluated at each pixel rather than globally.
        for (
          let i = 0;
          i + 1 < intersections.length;
          i += 2
        ) {
          pixelsDrawn += this.fillHorizontalSpan(
            y,
            intersections[i],
            intersections[i + 1],
            color,
            clip,
          );
        }
      }
    }

    return pixelsDrawn;
  }

  // ====================================================
  // HORIZONTAL SPAN
  // ====================================================

  private fillHorizontalSpan(
    y: number,
    startX: number,
    endX: number,
    color: PdfColor,
    clip?: PdfRectangle,
  ): number {
    const minX = Math.max(
      0,
      Math.floor(Math.min(startX, endX)),
    );

    const maxX = Math.min(
      this.canvas.width - 1,
      Math.ceil(Math.max(startX, endX)),
    );

    let count = 0;

    for (let x = minX; x <= maxX; x++) {
      if (x + 0.5 < Math.min(startX, endX)) {
        continue;
      }

      if (x + 0.5 > Math.max(startX, endX)) {
        continue;
      }

      if (
        clip &&
        (
          x < clip.x ||
          y < clip.y ||
          x >= clip.x + clip.width ||
          y >= clip.y + clip.height
        )
      ) {
        continue;
      }

      this.canvas.setPixel(x, y, color);

      count++;
    }

    return count;
  }
}

// ======================================================
// FACTORY
// ======================================================

export function createPdfPathRenderer(
  canvas: PdfCanvas,
): PdfPathRenderer {
  return new PdfPathRenderer(canvas);
}
