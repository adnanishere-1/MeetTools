
import mongoose, {
  Schema,
  type Document,
} from "mongoose";

// =====================================
// Supported Conversion Types
// =====================================

export const DOCUMENT_CONVERSION_TYPES = [
  "pdf-to-word",
  "word-to-pdf",
  "jpg-to-pdf",
  "pdf-to-jpg",
  "pdf-to-png",
  "powerpoint-to-pdf",
  "pdf-to-powerpoint",
  "excel-to-pdf",
  "pdf-to-excel",
  "html-to-pdf",
  "pdf-to-pdfa",
] as const;

export type DocumentConversionType =
  (typeof DOCUMENT_CONVERSION_TYPES)[number];

// =====================================
// Supported File Formats
// =====================================

export const DOCUMENT_FORMATS = [
  "pdf",
  "doc",
  "docx",
  "jpg",
  "jpeg",
  "png",
  "ppt",
  "pptx",
  "xls",
  "xlsx",
  "csv",
  "html",
  "pdfa",
] as const;

export type DocumentFormat =
  (typeof DOCUMENT_FORMATS)[number];

// =====================================
// Storage Providers
// =====================================

export const DOCUMENT_STORAGE_PROVIDERS = [
  "local",
  "imagekit",
] as const;

export type DocumentStorageProvider =
  (typeof DOCUMENT_STORAGE_PROVIDERS)[number];

// =====================================
// Document Status
// =====================================

export const DOCUMENT_STATUSES = [
  "pending",
  "processing",
  "completed",
  "failed",
  "expired",
] as const;

export type DocumentStatus =
  (typeof DOCUMENT_STATUSES)[number];

// =====================================
// PowerPoint Conversion Modes
// =====================================

export const POWERPOINT_CONVERSION_MODES = [
  "editable",
  "visual",
] as const;

export type PowerPointConversionMode =
  (typeof POWERPOINT_CONVERSION_MODES)[number];

// =====================================
// PDF to Word Conversion Modes
// =====================================

export const PDF_TO_WORD_MODES = [
  "visual",
  "editable",
] as const;

export type PdfToWordMode =
  (typeof PDF_TO_WORD_MODES)[number];

// =====================================
// Document File Interface
// =====================================

export interface IDocumentFile {
  fileId?: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  format: DocumentFormat;
  storageProvider: DocumentStorageProvider;
  storageKey: string;
  url?: string;
  checksum?: string;
  pageCount?: number;
  width?: number;
  height?: number;
}

// =====================================
// Conversion Options
// =====================================

export interface IDocumentConversionOptions {
  pageRange?: {
    from: number;
    to: number;
  };

  pageSelection?: string;
  selectedSheets?: string[];

  fitMode?: "normal" | "fit-width" | "fit-one-page";

  orientation?: "auto" | "portrait" | "landscape";

  imageFormat?: "jpg" | "png";
  imageDpi?: number;
  quality?: number;
  includeImages?: boolean;

  preserveFormatting?: boolean;
  ocrEnabled?: boolean;

  conversionMode?: PowerPointConversionMode;

  pdfToWordMode?: PdfToWordMode;
}

// =====================================
// Document Error
// =====================================

export interface IDocumentError {
  code?: string;
  message?: string;
}

// =====================================
// Main Document Interface
// =====================================

export interface IDocumentRecord extends Document {
  userId?: mongoose.Types.ObjectId;
  guestId?: string;
  jobId?: mongoose.Types.ObjectId;

  conversionType: DocumentConversionType;

  inputFormat: DocumentFormat;
  outputFormat: DocumentFormat;

  status: DocumentStatus;

  progress: number;

  inputFiles: IDocumentFile[];
  outputFiles: IDocumentFile[];

  options?: IDocumentConversionOptions;

  error?: IDocumentError;

  completedAt?: Date;
  expiresAt?: Date;

  createdAt: Date;
  updatedAt: Date;
}

// =====================================
// File Schema
// =====================================

const documentFileSchema = new Schema<IDocumentFile>(
  {
    fileId: {
      type: String,
      trim: true,
      maxlength: 256,
    },

    fileName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 255,
    },

    fileSize: {
      type: Number,
      required: true,
      min: 1,
    },

    mimeType: {
      type: String,
      required: true,
      trim: true,
      maxlength: 127,
    },

    format: {
      type: String,
      enum: DOCUMENT_FORMATS,
      required: true,
    },

    storageProvider: {
      type: String,
      enum: DOCUMENT_STORAGE_PROVIDERS,
      required: true,
    },

    storageKey: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1024,
    },

    url: {
      type: String,
      trim: true,
      maxlength: 2048,
    },

    checksum: {
      type: String,
      trim: true,
      maxlength: 128,
    },

    pageCount: {
      type: Number,
      min: 1,
    },

    width: {
      type: Number,
      min: 1,
    },

    height: {
      type: Number,
      min: 1,
    },
  },
  {
    _id: false,
    strict: true,
  }
);

// =====================================
// Page Range Schema
// =====================================

const pageRangeSchema = new Schema(
  {
    from: {
      type: Number,
      required: true,
      min: 1,
    },

    to: {
      type: Number,
      required: true,
      min: 1,
    },
  },
  {
    _id: false,
  }
);

// =====================================
// Conversion Options Schema
// =====================================

const conversionOptionsSchema =
  new Schema<IDocumentConversionOptions>(
    {
      pageRange: {
        type: pageRangeSchema,
      },

      pageSelection: {
        type: String,
        trim: true,
        maxlength: 500,
      },

      selectedSheets: {
        type: [String],
        default: undefined,
      },

      fitMode: {
        type: String,
        enum: ["normal", "fit-width", "fit-one-page"],
      },

      orientation: {
        type: String,
        enum: ["auto", "portrait", "landscape"],
      },

      imageFormat: {
        type: String,
        enum: ["jpg", "png"],
      },

      imageDpi: {
        type: Number,
        min: 72,
        max: 1200,
      },

      quality: {
        type: Number,
        min: 1,
        max: 100,
      },

      includeImages: {
        type: Boolean,
      },

      preserveFormatting: {
        type: Boolean,
      },

      ocrEnabled: {
        type: Boolean,
      },

      conversionMode: {
        type: String,
        enum: POWERPOINT_CONVERSION_MODES,
      },

      // PDF to Word mode
      // Default is visual for better layout preservation.
      pdfToWordMode: {
        type: String,
        enum: PDF_TO_WORD_MODES,
      },
    },
    {
      _id: false,
      strict: true,
    }
  );

// =====================================
// Error Schema
// =====================================

const documentErrorSchema = new Schema<IDocumentError>(
  {
    code: {
      type: String,
      trim: true,
      maxlength: 100,
    },

    message: {
      type: String,
      trim: true,
      maxlength: 1000,
    },
  },
  {
    _id: false,
    strict: true,
  }
);

// =====================================
// Main Document Schema
// =====================================

const documentSchema = new Schema<IDocumentRecord>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: false,
    },

    guestId: {
      type: String,
      trim: true,
      minlength: 20,
      maxlength: 200,
      required: false,
      select: false,
    },

    jobId: {
      type: Schema.Types.ObjectId,
      ref: "Job",
      required: false,
    },

    conversionType: {
      type: String,
      enum: DOCUMENT_CONVERSION_TYPES,
      required: true,
    },

    inputFormat: {
      type: String,
      enum: DOCUMENT_FORMATS,
      required: true,
    },

    outputFormat: {
      type: String,
      enum: DOCUMENT_FORMATS,
      required: true,
    },

    status: {
      type: String,
      enum: DOCUMENT_STATUSES,
      default: "pending",
      required: true,
    },

    progress: {
      type: Number,
      default: 0,
      min: 0,
      max: 100,
      required: true,
    },

    inputFiles: {
      type: [documentFileSchema],
      required: true,
      default: [],
    },

    outputFiles: {
      type: [documentFileSchema],
      default: [],
    },

    options: {
      type: conversionOptionsSchema,
      default: () => ({}),
    },

    error: {
      type: documentErrorSchema,
    },

    completedAt: {
      type: Date,
    },

    expiresAt: {
      type: Date,
    },
  },
  {
    timestamps: true,
    strict: true,
    collection: "documents",
  }
);

// =====================================
// Document Validation
// =====================================

documentSchema.pre("validate", function () {
  const hasUser = Boolean(this.userId);
  const hasGuest = Boolean(this.guestId);

  if (hasUser === hasGuest) {
    this.invalidate(
      "userId",
      "A document must belong to exactly one user or guest."
    );
  }

  if (!this.inputFiles || this.inputFiles.length === 0) {
    this.invalidate(
      "inputFiles",
      "At least one input file is required."
    );
  }

  if (
    !Number.isFinite(this.progress) ||
    this.progress < 0 ||
    this.progress > 100
  ) {
    this.invalidate(
      "progress",
      "Progress must be between 0 and 100."
    );
  }

  if (
    this.status === "completed" &&
    (!this.outputFiles || this.outputFiles.length === 0)
  ) {
    this.invalidate(
      "outputFiles",
      "Completed documents must have at least one output file."
    );
  }

  if (this.status === "completed" && !this.completedAt) {
    this.invalidate(
      "completedAt",
      "Completed documents must have a completion date."
    );
  }

  if (
    this.options?.pageRange &&
    this.options.pageRange.to < this.options.pageRange.from
  ) {
    this.invalidate(
      "options.pageRange",
      "Page range end must be greater than or equal to its start."
    );
  }

  // =====================================
  // PDF to Word Mode
  // =====================================

  if (this.conversionType === "pdf-to-word") {
    if (!this.options) {
      this.options = {};
    }

    if (this.options.pdfToWordMode === undefined) {
      this.options.pdfToWordMode = "visual";
    }

    if (
      !PDF_TO_WORD_MODES.includes(
        this.options.pdfToWordMode
      )
    ) {
      this.invalidate(
        "options.pdfToWordMode",
        "Invalid PDF-to-Word conversion mode."
      );
    }
  } else if (this.options?.pdfToWordMode !== undefined) {
    this.invalidate(
      "options.pdfToWordMode",
      "PDF-to-Word mode is only supported for PDF-to-Word conversions."
    );
  }

  // =====================================
  // PowerPoint Conversion Mode
  // =====================================

  if (this.conversionType === "pdf-to-powerpoint") {
    if (!this.options) {
      this.options = {};
    }

    if (this.options.conversionMode === undefined) {
      this.options.conversionMode = "editable";
    }

    if (
      !POWERPOINT_CONVERSION_MODES.includes(
        this.options.conversionMode
      )
    ) {
      this.invalidate(
        "options.conversionMode",
        "Invalid PDF-to-PowerPoint conversion mode."
      );
    }
  } else if (this.options?.conversionMode !== undefined) {
    this.invalidate(
      "options.conversionMode",
      "Conversion mode is only supported for PDF-to-PowerPoint."
    );
  }
});

// =====================================
// Indexes
// =====================================

documentSchema.index({
  userId: 1,
  createdAt: -1,
});

documentSchema.index({
  userId: 1,
  status: 1,
  createdAt: -1,
});

documentSchema.index({
  userId: 1,
  conversionType: 1,
  createdAt: -1,
});

documentSchema.index({
  guestId: 1,
  createdAt: -1,
});

documentSchema.index(
  {
    jobId: 1,
  },
  {
    unique: true,
    sparse: true,
  }
);

documentSchema.index({
  expiresAt: 1,
});

// =====================================
// Export Model
// =====================================

export const DocumentModel =
  mongoose.models.Document ||
  mongoose.model<IDocumentRecord>(
    "Document",
    documentSchema
  );


