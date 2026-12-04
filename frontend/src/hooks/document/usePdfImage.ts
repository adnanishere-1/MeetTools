
"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import pdfImageService from "../../services/document/pdfImage.service";

import type {
  DocumentConversionResponse,
  DocumentStatusResponse,
  DocumentFile,
} from "../../services/document/document.types";

type PdfImageConversionType =
  | "jpg-to-pdf"
  | "pdf-to-jpg"
  | "pdf-to-png";

interface PdfImageConversionOptions {
  imageDpi?: number;
  quality?: number;
}

interface UsePdfImageReturn {
  isLoading: boolean;
  isPolling: boolean;
  error: string | null;
  documentId: string | null;
  conversionType: PdfImageConversionType | null;
  status: DocumentStatusResponse["status"] | null;
  progress: number | null;
  outputFiles: DocumentFile[];

  convertJpgToPdf: (
    file: File
  ) => Promise<DocumentConversionResponse | null>;

  convertPdfToJpg: (
    file: File,
    options?: PdfImageConversionOptions
  ) => Promise<DocumentConversionResponse | null>;

  convertPdfToPng: (
    file: File,
    options?: Pick<PdfImageConversionOptions, "imageDpi">
  ) => Promise<DocumentConversionResponse | null>;

  checkStatus: () => Promise<DocumentStatusResponse | null>;
  reset: () => void;
}

const POLLING_INTERVAL = 2000;
const MAX_POLLING_ATTEMPTS = 180;

function normalizeOutputFiles(
  files?: DocumentFile[] | null
): DocumentFile[] {
  if (!Array.isArray(files)) return [];

  return files
    .filter((file) => file && typeof file === "object")
    .map((file) => ({
      ...file,
      fileName: file.fileName || "converted-file",
      fileSize: Number(file.fileSize) || 0,
      format: file.format || "pdf",
      url: file.url || file.downloadUrl,
      downloadUrl: file.downloadUrl || file.url,
    }));
}

function normalizeStatusResponse(
  response: DocumentStatusResponse
): DocumentStatusResponse {
  const raw = response as DocumentStatusResponse & {
    data?: DocumentStatusResponse;
  };

  const result = raw.data ?? raw;

  return {
    ...result,
    outputFiles: normalizeOutputFiles(result.outputFiles),
  };
}

function normalizeConversionResponse(
  response: DocumentConversionResponse
): DocumentConversionResponse {
  const raw = response as DocumentConversionResponse & {
    data?: DocumentConversionResponse;
  };

  const result = raw.data ?? raw;

  return {
    ...result,
    outputFiles: normalizeOutputFiles(result.outputFiles),
  };
}

export function usePdfImage(): UsePdfImageReturn {
  const [isLoading, setIsLoading] = useState(false);
  const [isPolling, setIsPolling] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [documentId, setDocumentId] = useState<string | null>(null);

  const [conversionType, setConversionType] =
    useState<PdfImageConversionType | null>(null);

  const [status, setStatus] =
    useState<DocumentStatusResponse["status"] | null>(null);

  const [progress, setProgress] = useState<number | null>(null);
  const [outputFiles, setOutputFiles] = useState<DocumentFile[]>([]);

  const pollingRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeRef = useRef(true);
  const requestIdRef = useRef(0);
  const pollingAttemptsRef = useRef(0);

  const clearPolling = useCallback(() => {
    if (pollingRef.current !== null) {
      clearTimeout(pollingRef.current);
      pollingRef.current = null;
    }

    setIsPolling(false);
  }, []);

  const reset = useCallback(() => {
    requestIdRef.current += 1;
    pollingAttemptsRef.current = 0;

    clearPolling();

    setIsLoading(false);
    setError(null);
    setDocumentId(null);
    setConversionType(null);
    setStatus(null);
    setProgress(null);
    setOutputFiles([]);
  }, [clearPolling]);

  const checkStatus = useCallback(async () => {
    if (!documentId) {
      setError("No conversion document found.");
      return null;
    }

    const requestId = requestIdRef.current;

    try {
      const rawResponse =
        await pdfImageService.getConversionStatus(documentId);

      if (
        !activeRef.current ||
        requestIdRef.current !== requestId
      ) {
        return null;
      }

      const response = normalizeStatusResponse(rawResponse);

      setStatus(response.status);
      setProgress(response.progress ?? null);
      setOutputFiles(response.outputFiles ?? []);

      if (response.status === "failed") {
        setError(
          response.error?.message ?? "Image conversion failed."
        );
      } else if (response.status === "expired") {
        setError("This conversion has expired.");
      } else {
        setError(null);
      }

      if (
        response.status === "completed" ||
        response.status === "failed" ||
        response.status === "expired"
      ) {
        clearPolling();
      }

      return response;
    } catch (err: unknown) {
      if (
        !activeRef.current ||
        requestIdRef.current !== requestId
      ) {
        return null;
      }

      setError(
        err instanceof Error
          ? err.message
          : "Unable to check conversion status."
      );

      clearPolling();
      return null;
    }
  }, [documentId, clearPolling]);

  const startPolling = useCallback(
    (id: string, requestId: number) => {
      clearPolling();
      pollingAttemptsRef.current = 0;
      setIsPolling(true);

      const poll = async () => {
        if (
          !activeRef.current ||
          requestIdRef.current !== requestId
        ) {
          return;
        }

        pollingAttemptsRef.current += 1;

        if (pollingAttemptsRef.current > MAX_POLLING_ATTEMPTS) {
          setError("Conversion is taking too long. Please check again.");
          setIsPolling(false);
          pollingRef.current = null;
          return;
        }

        try {
          const rawResponse =
            await pdfImageService.getConversionStatus(id);

          if (
            !activeRef.current ||
            requestIdRef.current !== requestId
          ) {
            return;
          }

          const response = normalizeStatusResponse(rawResponse);

          setStatus(response.status);
          setProgress(response.progress ?? null);
          setOutputFiles(response.outputFiles ?? []);

          if (response.status === "completed") {
            setIsPolling(false);
            pollingRef.current = null;
            setError(null);
            return;
          }

          if (response.status === "failed") {
            setError(
              response.error?.message ?? "Image conversion failed."
            );
            setIsPolling(false);
            pollingRef.current = null;
            return;
          }

          if (response.status === "expired") {
            setError("This conversion has expired.");
            setIsPolling(false);
            pollingRef.current = null;
            return;
          }

          pollingRef.current = setTimeout(
            poll,
            POLLING_INTERVAL
          );
        } catch (err: unknown) {
          if (
            !activeRef.current ||
            requestIdRef.current !== requestId
          ) {
            return;
          }

          setError(
            err instanceof Error
              ? err.message
              : "Unable to check conversion status."
          );

          setIsPolling(false);
          pollingRef.current = null;
        }
      };

      pollingRef.current = setTimeout(poll, POLLING_INTERVAL);
    },
    [clearPolling]
  );

  const startConversion = useCallback(
    async (
      type: PdfImageConversionType,
      conversion: () => Promise<DocumentConversionResponse>
    ): Promise<DocumentConversionResponse | null> => {
      const requestId = ++requestIdRef.current;

      pollingAttemptsRef.current = 0;
      clearPolling();

      setIsLoading(true);
      setError(null);
      setDocumentId(null);
      setConversionType(type);
      setStatus(null);
      setProgress(null);
      setOutputFiles([]);

      try {
        const rawResponse = await conversion();

        if (
          !activeRef.current ||
          requestIdRef.current !== requestId
        ) {
          return null;
        }

        const response = normalizeConversionResponse(rawResponse);

        setDocumentId(response.documentId);
        setStatus(response.status);
        setProgress(response.progress ?? null);
        setOutputFiles(response.outputFiles ?? []);

        if (response.status === "completed") {
          return response;
        }

        if (response.status === "failed") {
          setError("Image conversion failed.");
          return response;
        }

        if (response.status === "expired") {
          setError("This conversion has expired.");
          return response;
        }

        startPolling(response.documentId, requestId);

        return response;
      } catch (err: unknown) {
        if (
          !activeRef.current ||
          requestIdRef.current !== requestId
        ) {
          return null;
        }

        setError(
          err instanceof Error
            ? err.message
            : "Image conversion failed."
        );

        return null;
      } finally {
        if (
          activeRef.current &&
          requestIdRef.current === requestId
        ) {
          setIsLoading(false);
        }
      }
    },
    [clearPolling, startPolling]
  );

  const convertJpgToPdf = useCallback(
    (file: File) =>
      startConversion("jpg-to-pdf", () =>
        pdfImageService.convertJpgToPdf(file)
      ),
    [startConversion]
  );

  const convertPdfToJpg = useCallback(
    (file: File, options: PdfImageConversionOptions = {}) =>
      startConversion("pdf-to-jpg", () =>
        pdfImageService.convertPdfToJpg(file, options)
      ),
    [startConversion]
  );

  const convertPdfToPng = useCallback(
    (
      file: File,
      options: Pick<PdfImageConversionOptions, "imageDpi"> = {}
    ) =>
      startConversion("pdf-to-png", () =>
        pdfImageService.convertPdfToPng(file, options)
      ),
    [startConversion]
  );

  useEffect(() => {
    activeRef.current = true;

    return () => {
      activeRef.current = false;

      if (pollingRef.current !== null) {
        clearTimeout(pollingRef.current);
        pollingRef.current = null;
      }
    };
  }, []);

  return {
    isLoading,
    isPolling,
    error,
    documentId,
    conversionType,
    status,
    progress,
    outputFiles,
    convertJpgToPdf,
    convertPdfToJpg,
    convertPdfToPng,
    checkStatus,
    reset,
  };
}

export default usePdfImage;
