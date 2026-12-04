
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

export type ImagePixelFormat =
  | "RGB"
  | "RGBA"
  | "GRAY"
  | "GRAYA";

export type ImageInterpolation =
  | "nearest"
  | "bilinear";

export interface DecodedImage {
  width: number;
  height: number;

  data: Uint8Array;

  channels: 1 | 2 | 3 | 4;

  format?: ImagePixelFormat;

  alphaData?: Uint8Array;
}

export interface ImageRenderOptions {
  image: DecodedImage;

  x: number;
  y: number;

  width: number;
  height: number;

  matrix?: PdfMatrix;

  rotation?: number;

  opacity?: number;

  interpolation?: ImageInterpolation;

  clip?: PdfRectangle;

  softMask?: DecodedImage;
}

export interface ImageRenderResult {
  x: number;
  y: number;

  width: number;
  height: number;

  pixelsDrawn: number;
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

function createRotationMatrix(
  degrees: number,
  centerX: number,
  centerY: number,
): PdfMatrix {
  const radians = (degrees * Math.PI) / 180;

  const cosine = Math.cos(radians);
  const sine = Math.sin(radians);

  return {
    a: cosine,
    b: sine,
    c: -sine,
    d: cosine,

    e:
      centerX -
      cosine * centerX +
      sine * centerY,

    f:
      centerY -
      sine * centerX -
      cosine * centerY,
  };
}

function validateImage(image: DecodedImage): void {
  if (
    !Number.isInteger(image.width) ||
    !Number.isInteger(image.height) ||
    image.width <= 0 ||
    image.height <= 0
  ) {
    throw new Error("Invalid image dimensions");
  }

  const expectedLength =
    image.width * image.height * image.channels;

  if (
    !Number.isSafeInteger(expectedLength) ||
    image.data.length !== expectedLength
  ) {
    throw new Error("Invalid image pixel buffer");
  }

  if (
    image.alphaData &&
    image.alphaData.length !==
      image.width * image.height
  ) {
    throw new Error("Invalid image alpha buffer");
  }
}

function isInsideClip(
  x: number,
  y: number,
  clip?: PdfRectangle,
): boolean {
  if (!clip) {
    return true;
  }

  return (
    x >= clip.x &&
    y >= clip.y &&
    x < clip.x + clip.width &&
    y < clip.y + clip.height
  );
}

// ======================================================
// IMAGE PIXEL ACCESS
// ======================================================

function getImagePixel(
  image: DecodedImage,
  x: number,
  y: number,
): PdfColor {
  const px = clamp(
    Math.floor(x),
    0,
    image.width - 1,
  );

  const py = clamp(
    Math.floor(y),
    0,
    image.height - 1,
  );

  const index =
    (py * image.width + px) * image.channels;

  const values = image.data;

  let r = 0;
  let g = 0;
  let b = 0;
  let a = 255;

  switch (image.channels) {
    case 1: {
      const gray = values[index];

      r = gray;
      g = gray;
      b = gray;

      break;
    }

    case 2: {
      const gray = values[index];

      r = gray;
      g = gray;
      b = gray;

      a = values[index + 1];

      break;
    }

    case 3: {
      r = values[index];
      g = values[index + 1];
      b = values[index + 2];

      break;
    }

    case 4: {
      r = values[index];
      g = values[index + 1];
      b = values[index + 2];
      a = values[index + 3];

      break;
    }
  }

  if (image.alphaData) {
    const alphaIndex =
      py * image.width + px;

    a = Math.round(
      (a * image.alphaData[alphaIndex]) / 255,
    );
  }

  return {
    r,
    g,
    b,
    a,
  };
}

// ======================================================
// NEAREST NEIGHBOR
// ======================================================

function sampleNearest(
  image: DecodedImage,
  x: number,
  y: number,
): PdfColor {
  return getImagePixel(image, x, y);
}

// ======================================================
// BILINEAR INTERPOLATION
// ======================================================

function interpolate(
  first: number,
  second: number,
  amount: number,
): number {
  return first + (second - first) * amount;
}

function sampleBilinear(
  image: DecodedImage,
  x: number,
  y: number,
): PdfColor {
  const x0 = clamp(
    Math.floor(x),
    0,
    image.width - 1,
  );

  const y0 = clamp(
    Math.floor(y),
    0,
    image.height - 1,
  );

  const x1 = Math.min(
    x0 + 1,
    image.width - 1,
  );

  const y1 = Math.min(
    y0 + 1,
    image.height - 1,
  );

  const tx = clamp(x - x0, 0, 1);
  const ty = clamp(y - y0, 0, 1);

  const topLeft = getImagePixel(image, x0, y0);
  const topRight = getImagePixel(image, x1, y0);
  const bottomLeft = getImagePixel(image, x0, y1);
  const bottomRight = getImagePixel(image, x1, y1);

  const interpolateChannel = (
    channel: "r" | "g" | "b" | "a",
  ): number => {
    const top = interpolate(
      topLeft[channel] ?? 255,
      topRight[channel] ?? 255,
      tx,
    );

    const bottom = interpolate(
      bottomLeft[channel] ?? 255,
      bottomRight[channel] ?? 255,
      tx,
    );

    return clamp(
      Math.round(interpolate(top, bottom, ty)),
      0,
      255,
    );
  };

  return {
    r: interpolateChannel("r"),
    g: interpolateChannel("g"),
    b: interpolateChannel("b"),
    a: interpolateChannel("a"),
  };
}

// ======================================================
// IMAGE RENDERER
// ======================================================

export class PdfImageRenderer {
  constructor(
    private readonly canvas: PdfCanvas,
  ) {}

  // ====================================================
  // RENDER IMAGE
  // ====================================================

  render(
    options: ImageRenderOptions,
  ): ImageRenderResult {
    const {
      image,
      x,
      y,
      width,
      height,
    } = options;

    validateImage(image);

    if (
      !Number.isFinite(x) ||
      !Number.isFinite(y) ||
      !Number.isFinite(width) ||
      !Number.isFinite(height) ||
      width <= 0 ||
      height <= 0
    ) {
      throw new Error("Invalid image destination");
    }

    const opacity = clamp(
      options.opacity ?? 1,
      0,
      1,
    );

    const baseMatrix =
      options.matrix ?? identityMatrix();

    const rotationMatrix =
      options.rotation
        ? createRotationMatrix(
            options.rotation,
            x + width / 2,
            y + height / 2,
          )
        : identityMatrix();

    const matrix = multiplyMatrix(
      rotationMatrix,
      baseMatrix,
    );

    const corners = [
      transformPoint(matrix, { x, y }),
      transformPoint(matrix, { x: x + width, y }),
      transformPoint(matrix, { x, y: y + height }),
      transformPoint(matrix, {
        x: x + width,
        y: y + height,
      }),
    ];

    const minX = Math.floor(
      Math.min(...corners.map((point) => point.x)),
    );

    const maxX = Math.ceil(
      Math.max(...corners.map((point) => point.x)),
    );

    const minY = Math.floor(
      Math.min(...corners.map((point) => point.y)),
    );

    const maxY = Math.ceil(
      Math.max(...corners.map((point) => point.y)),
    );

    const inverse = this.invertMatrix(matrix);

    let pixelsDrawn = 0;

    for (
      let targetY = Math.max(0, minY);
      targetY < Math.min(this.canvas.height, maxY);
      targetY++
    ) {
      for (
        let targetX = Math.max(0, minX);
        targetX < Math.min(this.canvas.width, maxX);
        targetX++
      ) {
        if (
          !isInsideClip(
            targetX,
            targetY,
            options.clip,
          )
        ) {
          continue;
        }

        const sourcePoint = transformPoint(
          inverse,
          {
            x: targetX + 0.5,
            y: targetY + 0.5,
          },
        );

        const relativeX =
          (sourcePoint.x - x) / width;

        const relativeY =
          (sourcePoint.y - y) / height;

        if (
          relativeX < 0 ||
          relativeY < 0 ||
          relativeX >= 1 ||
          relativeY >= 1
        ) {
          continue;
        }

        const sourceX =
          relativeX * image.width;

        const sourceY =
          relativeY * image.height;

        let color =
          options.interpolation === "bilinear"
            ? sampleBilinear(
                image,
                sourceX,
                sourceY,
              )
            : sampleNearest(
                image,
                sourceX,
                sourceY,
              );

        if (options.softMask) {
          const mask = options.softMask;

          validateImage(mask);

          const maskX =
            relativeX * mask.width;

          const maskY =
            relativeY * mask.height;

          const maskPixel = sampleBilinear(
            mask,
            maskX,
            maskY,
          );

          const maskAlpha =
            maskPixel.r / 255;

          color = {
            ...color,
            a: Math.round(
              (color.a ?? 255) * maskAlpha,
            ),
          };
        }

        color = {
          ...color,
          a: Math.round(
            (color.a ?? 255) * opacity,
          ),
        };

        this.canvas.setPixel(
          targetX,
          targetY,
          color,
        );

        pixelsDrawn++;
      }
    }

    return {
      x,
      y,
      width,
      height,
      pixelsDrawn,
    };
  }

  // ====================================================
  // MATRIX INVERSION
  // ====================================================

  private invertMatrix(
    matrix: PdfMatrix,
  ): PdfMatrix {
    const determinant =
      matrix.a * matrix.d -
      matrix.b * matrix.c;

    if (
      !Number.isFinite(determinant) ||
      Math.abs(determinant) < 1e-12
    ) {
      throw new Error(
        "Cannot invert singular image transformation matrix",
      );
    }

    const inverse = 1 / determinant;

    const a = matrix.d * inverse;
    const b = -matrix.b * inverse;
    const c = -matrix.c * inverse;
    const d = matrix.a * inverse;

    return {
      a,
      b,
      c,
      d,

      e: -(a * matrix.e + c * matrix.f),
      f: -(b * matrix.e + d * matrix.f),
    };
  }

  // ====================================================
  // RENDER SIMPLE IMAGE
  // ====================================================

  renderSimple(
    image: DecodedImage,
    destination: PdfRectangle,
  ): ImageRenderResult {
    return this.render({
      image,

      x: destination.x,
      y: destination.y,

      width: destination.width,
      height: destination.height,

      interpolation: "nearest",
    });
  }
}

// ======================================================
// FACTORY
// ======================================================

export function createPdfImageRenderer(
  canvas: PdfCanvas,
): PdfImageRenderer {
  return new PdfImageRenderer(canvas);
}
