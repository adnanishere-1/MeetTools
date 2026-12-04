
import type {
  PdfColor,
  PdfPoint,
  PdfRectangle,
} from "../shared/types.js";

// ======================================================
// TYPES
// ======================================================

export interface CanvasOptions {
  width: number;
  height: number;
  backgroundColor?: PdfColor;
  channels?: 3 | 4;
}

export interface CanvasImageData {
  width: number;
  height: number;
  channels: 3 | 4;
  data: Uint8Array;
}

export interface CanvasLineOptions {
  color: PdfColor;
  lineWidth?: number;
}

export interface CanvasRectOptions {
  fill?: PdfColor;
  stroke?: PdfColor;
  lineWidth?: number;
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

function normalizeColor(color: PdfColor): PdfColor {
  return {
    r: clamp(Math.round(color.r), 0, 255),
    g: clamp(Math.round(color.g), 0, 255),
    b: clamp(Math.round(color.b), 0, 255),
    a: clamp(Math.round(color.a ?? 255), 0, 255),
  };
}

// ======================================================
// PDF CANVAS
// ======================================================

export class PdfCanvas {
  readonly width: number;
  readonly height: number;
  readonly channels: 3 | 4;

  private pixels: Uint8Array;

  constructor(options: CanvasOptions) {
    if (
      !Number.isInteger(options.width) ||
      !Number.isInteger(options.height) ||
      options.width <= 0 ||
      options.height <= 0
    ) {
      throw new Error("Invalid canvas dimensions");
    }

    this.width = options.width;
    this.height = options.height;
    this.channels = options.channels ?? 4;

    const totalPixels =
      this.width * this.height * this.channels;

    if (!Number.isSafeInteger(totalPixels)) {
      throw new Error("Canvas dimensions are too large");
    }

    this.pixels = new Uint8Array(totalPixels);

    this.clear(
      options.backgroundColor ?? {
        r: 255,
        g: 255,
        b: 255,
        a: 255,
      },
    );
  }

  // ====================================================
  // PIXEL BUFFER
  // ====================================================

  getData(): Uint8Array {
    return Uint8Array.from(this.pixels);
  }

  getImageData(): CanvasImageData {
    return {
      width: this.width,
      height: this.height,
      channels: this.channels,
      data: this.getData(),
    };
  }

  getByteLength(): number {
    return this.pixels.length;
  }

  // ====================================================
  // CLEAR CANVAS
  // ====================================================

  clear(color: PdfColor): void {
    const normalized = normalizeColor(color);

    for (
      let index = 0;
      index < this.pixels.length;
      index += this.channels
    ) {
      this.pixels[index] = normalized.r;
      this.pixels[index + 1] = normalized.g;
      this.pixels[index + 2] = normalized.b;

      if (this.channels === 4) {
        this.pixels[index + 3] = normalized.a ?? 255;
      }
    }
  }

  // ====================================================
  // PIXEL ACCESS
  // ====================================================

  setPixel(
    x: number,
    y: number,
    color: PdfColor,
  ): void {
    const px = Math.floor(x);
    const py = Math.floor(y);

    if (
      px < 0 ||
      py < 0 ||
      px >= this.width ||
      py >= this.height
    ) {
      return;
    }

    const index =
      (py * this.width + px) * this.channels;

    this.blendPixel(index, color);
  }

  getPixel(
    x: number,
    y: number,
  ): PdfColor | null {
    const px = Math.floor(x);
    const py = Math.floor(y);

    if (
      px < 0 ||
      py < 0 ||
      px >= this.width ||
      py >= this.height
    ) {
      return null;
    }

    const index =
      (py * this.width + px) * this.channels;

    return {
      r: this.pixels[index],
      g: this.pixels[index + 1],
      b: this.pixels[index + 2],
      a:
        this.channels === 4
          ? this.pixels[index + 3]
          : 255,
    };
  }

  private blendPixel(
    index: number,
    color: PdfColor,
  ): void {
    const source = normalizeColor(color);
    const alpha = (source.a ?? 255) / 255;

    if (alpha >= 1) {
      this.pixels[index] = source.r;
      this.pixels[index + 1] = source.g;
      this.pixels[index + 2] = source.b;

      if (this.channels === 4) {
        this.pixels[index + 3] = 255;
      }

      return;
    }

    if (alpha <= 0) {
      return;
    }

    const inverse = 1 - alpha;

    this.pixels[index] = Math.round(
      source.r * alpha +
        this.pixels[index] * inverse,
    );

    this.pixels[index + 1] = Math.round(
      source.g * alpha +
        this.pixels[index + 1] * inverse,
    );

    this.pixels[index + 2] = Math.round(
      source.b * alpha +
        this.pixels[index + 2] * inverse,
    );

    if (this.channels === 4) {
      this.pixels[index + 3] = 255;
    }
  }

  // ====================================================
  // RECTANGLE
  // ====================================================

  fillRect(
    rect: PdfRectangle,
    color: PdfColor,
  ): void {
    const x1 = clamp(
      Math.floor(rect.x),
      0,
      this.width,
    );

    const y1 = clamp(
      Math.floor(rect.y),
      0,
      this.height,
    );

    const x2 = clamp(
      Math.ceil(rect.x + rect.width),
      0,
      this.width,
    );

    const y2 = clamp(
      Math.ceil(rect.y + rect.height),
      0,
      this.height,
    );

    for (let y = y1; y < y2; y++) {
      for (let x = x1; x < x2; x++) {
        this.setPixel(x, y, color);
      }
    }
  }

  strokeRect(
    rect: PdfRectangle,
    color: PdfColor,
    lineWidth = 1,
  ): void {
    const width = Math.max(1, Math.floor(lineWidth));

    this.fillRect(
      {
        x: rect.x,
        y: rect.y,
        width: rect.width,
        height: width,
      },
      color,
    );

    this.fillRect(
      {
        x: rect.x,
        y: rect.y + rect.height - width,
        width: rect.width,
        height: width,
      },
      color,
    );

    this.fillRect(
      {
        x: rect.x,
        y: rect.y,
        width,
        height: rect.height,
      },
      color,
    );

    this.fillRect(
      {
        x: rect.x + rect.width - width,
        y: rect.y,
        width,
        height: rect.height,
      },
      color,
    );
  }

  // ====================================================
  // LINE
  // ====================================================

  drawLine(
    start: PdfPoint,
    end: PdfPoint,
    options: CanvasLineOptions,
  ): void {
    const dx = end.x - start.x;
    const dy = end.y - start.y;

    const steps = Math.max(
      Math.abs(dx),
      Math.abs(dy),
      1,
    );

    const radius = Math.max(
      0,
      (options.lineWidth ?? 1) / 2,
    );

    for (let i = 0; i <= steps; i++) {
      const t = i / steps;

      const x = start.x + dx * t;
      const y = start.y + dy * t;

      if (radius <= 0.5) {
        this.setPixel(x, y, options.color);
      } else {
        this.fillCircle(
          x,
          y,
          radius,
          options.color,
        );
      }
    }
  }

  // ====================================================
  // CIRCLE
  // ====================================================

  fillCircle(
    centerX: number,
    centerY: number,
    radius: number,
    color: PdfColor,
  ): void {
    const r = Math.max(0, radius);
    const squaredRadius = r * r;

    const minX = Math.max(
      0,
      Math.floor(centerX - r),
    );

    const maxX = Math.min(
      this.width - 1,
      Math.ceil(centerX + r),
    );

    const minY = Math.max(
      0,
      Math.floor(centerY - r),
    );

    const maxY = Math.min(
      this.height - 1,
      Math.ceil(centerY + r),
    );

    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const dx = x - centerX;
        const dy = y - centerY;

        if (
          dx * dx + dy * dy <= squaredRadius
        ) {
          this.setPixel(x, y, color);
        }
      }
    }
  }

  // ====================================================
  // IMAGE DRAWING
  // ====================================================

  drawImage(
    image: CanvasImageData,
    destination: PdfRectangle,
  ): void {
    if (
      image.width <= 0 ||
      image.height <= 0 ||
      ![3, 4].includes(image.channels)
    ) {
      throw new Error("Invalid source image");
    }

    const expectedLength =
      image.width * image.height * image.channels;

    if (image.data.length !== expectedLength) {
      throw new Error("Invalid source image buffer");
    }

    const destWidth = Math.max(
      1,
      Math.round(destination.width),
    );

    const destHeight = Math.max(
      1,
      Math.round(destination.height),
    );

    const startX = Math.floor(destination.x);
    const startY = Math.floor(destination.y);

    for (let y = 0; y < destHeight; y++) {
      const targetY = startY + y;

      if (
        targetY < 0 ||
        targetY >= this.height
      ) {
        continue;
      }

      const sourceY = Math.min(
        image.height - 1,
        Math.floor((y / destHeight) * image.height),
      );

      for (let x = 0; x < destWidth; x++) {
        const targetX = startX + x;

        if (
          targetX < 0 ||
          targetX >= this.width
        ) {
          continue;
        }

        const sourceX = Math.min(
          image.width - 1,
          Math.floor((x / destWidth) * image.width),
        );

        const sourceIndex =
          (sourceY * image.width + sourceX) *
          image.channels;

        const color: PdfColor = {
          r: image.data[sourceIndex],
          g: image.data[sourceIndex + 1],
          b: image.data[sourceIndex + 2],
          a:
            image.channels === 4
              ? image.data[sourceIndex + 3]
              : 255,
        };

        this.setPixel(
          targetX,
          targetY,
          color,
        );
      }
    }
  }

  // ====================================================
  // CLIPPING
  // ====================================================

  isInside(
    x: number,
    y: number,
  ): boolean {
    return (
      x >= 0 &&
      y >= 0 &&
      x < this.width &&
      y < this.height
    );
  }

  // ====================================================
  // EXPORT
  // ====================================================

  clone(): PdfCanvas {
    const canvas = new PdfCanvas({
      width: this.width,
      height: this.height,
      channels: this.channels,
    });

    canvas.pixels = Uint8Array.from(this.pixels);

    return canvas;
  }
}

// ======================================================
// FACTORY
// ======================================================

export function createPdfCanvas(
  options: CanvasOptions,
): PdfCanvas {
  return new PdfCanvas(options);
}
