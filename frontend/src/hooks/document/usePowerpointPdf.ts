
"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import powerpointPdfService from "../../services/document/powerpointPdf.service";

import type {
  DocumentConversionResponse,
  DocumentStatusResponse,
  DocumentFile,
  PowerPointPdfConversionOptions,
  PowerPointConversionMode,
} from "../../services/document/document.api";

// =====================================
// TYPES
// =====================================

type PowerPointConversionType =
  | "powerpoint-to-pdf"
  | "pdf-to-powerpoint";

type ConversionOptions = PowerPointPdfConversionOptions;

interface UsePowerpointPdfReturn {
  isLoading: boolean;
  isPolling: boolean;
  error: string | null;

  documentId: string | null;
  conversionType: PowerPointConversionType | null;
  conversionMode: PowerPointConversionMode | null;

  status: DocumentStatusResponse["status"] | null;
  progress: number | null;

  outputFiles: DocumentFile[];
  downloadUrl: string | null;

  convertPowerPointToPdf: (
    file: File,
    options?: ConversionOptions
  ) => Promise<DocumentConversionResponse | null>;

  convertPdfToPowerPoint: (
    file: File,
    options?: ConversionOptions
  ) => Promise<DocumentConversionResponse | null>;

  checkStatus: () => Promise<DocumentStatusResponse | null>;

  reset: () => void;
}

// =====================================
// POLLING CONFIGURATION
// =====================================

const POLLING_INTERVAL = 2000;
const MAX_POLLING_ATTEMPTS = 120;
const MAX_STATUS_RETRIES = 5;

// =====================================
// API RESPONSE HELPERS
// =====================================

type ApiEnvelope<T> = {
  success?: boolean;
  message?: string;
  data?: T;
};

const unwrapEnvelope = <T,>(
  response: T | ApiEnvelope<T>
): T => {
  const outer = response as ApiEnvelope<T>;

  return (outer?.data ?? response) as T;
};

const normalizeStatusResponse = (
  rawResponse: DocumentStatusResponse,
  fallbackDocumentId: string
): DocumentStatusResponse => {
  const files = rawResponse.outputFiles ?? [];

  const firstFile = files[0];

  const downloadUrl =
    rawResponse.downloadUrl ??
    firstFile?.downloadUrl ??
    firstFile?.url ??
    null;

  const normalizedFiles = files.map((file) => {
    const fileUrl =
      file.downloadUrl ||
      file.url ||
      downloadUrl ||
      undefined;

    return {
      ...file,
      url: file.url || fileUrl,
      downloadUrl: file.downloadUrl || fileUrl,
    };
  });

  return {
    ...rawResponse,
    documentId:
      rawResponse.documentId || fallbackDocumentId,
    outputFiles: normalizedFiles,
    downloadUrl,
    progress:
      rawResponse.status === "completed"
        ? 100
        : rawResponse.progress ?? 0,
  };
};

// =====================================
// HOOK
// =====================================

export function usePowerpointPdf(): UsePowerpointPdfReturn {
  const [isLoading, setIsLoading] = useState(false);
  const [isPolling, setIsPolling] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [documentId, setDocumentId] = useState<string | null>(null);

  const [conversionType, setConversionType] =
    useState<PowerPointConversionType | null>(null);

  const [conversionMode, setConversionMode] =
    useState<PowerPointConversionMode | null>(null);

  const [status, setStatus] =
    useState<DocumentStatusResponse["status"] | null>(null);

  const [progress, setProgress] = useState<number | null>(null);

  const [outputFiles, setOutputFiles] =
    useState<DocumentFile[]>([]);

  const [downloadUrl, setDownloadUrl] =
    useState<string | null>(null);

  const pollingRef =
    useRef<ReturnType<typeof setTimeout> | null>(null);

  const activeRef = useRef(false);

  const requestIdRef = useRef(0);

  // =====================================
  // CLEAR POLLING
  // =====================================

  const clearPolling = useCallback(() => {
    if (pollingRef.current !== null) {
      clearTimeout(pollingRef.current);
      pollingRef.current = null;
    }

    setIsPolling(false);
  }, []);

  // =====================================
  // UPDATE STATUS STATE
  // =====================================

  const updateStatusState = useCallback(
    (response: DocumentStatusResponse) => {
      const files = response.outputFiles ?? [];

      const firstFile = files[0];

      const url =
        response.downloadUrl ??
        firstFile?.downloadUrl ??
        firstFile?.url ??
        null;

      setStatus(response.status);

      setProgress(
        response.status === "completed"
          ? 100
          : response.progress ?? 0
      );

      setOutputFiles(files);
      setDownloadUrl(url);
    },
    []
  );

  // =====================================
  // RESET
  // =====================================

  const reset = useCallback(() => {
    requestIdRef.current += 1;

    clearPolling();

    setIsLoading(false);
    setError(null);

    setDocumentId(null);
    setConversionType(null);
    setConversionMode(null);

    setStatus(null);
    setProgress(null);

    setOutputFiles([]);
    setDownloadUrl(null);
  }, [clearPolling]);

  // =====================================
  // STATUS RESPONSE HANDLER
  // =====================================

  const handleStatusResponse = useCallback(
    (
      response: DocumentStatusResponse,
      fallbackId: string
    ): DocumentStatusResponse => {
      const normalized = normalizeStatusResponse(
        response,
        fallbackId
      );

      updateStatusState(normalized);

      if (normalized.status === "failed") {
        setError(
          normalized.error?.message ||
            "PowerPoint conversion failed."
        );
      } else if (normalized.status === "expired") {
        setError("This conversion has expired.");
      } else {
        setError(null);
      }

      return normalized;
    },
    [updateStatusState]
  );

  // =====================================
  // MANUAL STATUS CHECK
  // =====================================

  const checkStatus = useCallback(
    async (): Promise<DocumentStatusResponse | null> => {
      if (!documentId) {
        setError("No conversion document found.");
        return null;
      }

      const requestId = requestIdRef.current;

      try {
        const rawResponse =
          await powerpointPdfService.getConversionStatus(
            documentId
          );

        if (
          !activeRef.current ||
          requestIdRef.current !== requestId
        ) {
          return null;
        }

        const response = handleStatusResponse(
          unwrapEnvelope(rawResponse),
          documentId
        );

        if (
          ["completed", "failed", "expired"].includes(
            response.status
          )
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

        return null;
      }
    },
    [
      documentId,
      clearPolling,
      handleStatusResponse,
    ]
  );

  // =====================================
  // START POLLING
  // =====================================

  const startPolling = useCallback(
    (id: string, requestId: number) => {
      clearPolling();

      if (!activeRef.current) return;

      setIsPolling(true);

      let attempts = 0;
      let consecutiveErrors = 0;

      const poll = async () => {
        if (
          !activeRef.current ||
          requestIdRef.current !== requestId
        ) {
          return;
        }

        if (attempts >= MAX_POLLING_ATTEMPTS) {
          setError(
            "Conversion is taking longer than expected. Please check the status again."
          );

          setIsPolling(false);
          pollingRef.current = null;
          return;
        }

        attempts += 1;

        try {
          const rawResponse =
            await powerpointPdfService.getConversionStatus(
              id
            );

          if (
            !activeRef.current ||
            requestIdRef.current !== requestId
          ) {
            return;
          }

          consecutiveErrors = 0;

          const response = handleStatusResponse(
            unwrapEnvelope(rawResponse),
            id
          );

          if (response.status === "completed") {
            setIsPolling(false);
            pollingRef.current = null;
            return;
          }

          if (
            response.status === "failed" ||
            response.status === "expired"
          ) {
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

          consecutiveErrors += 1;

          if (
            consecutiveErrors >= MAX_STATUS_RETRIES
          ) {
            setError(
              err instanceof Error
                ? err.message
                : "Unable to retrieve conversion status."
            );

            setIsPolling(false);
            pollingRef.current = null;
            return;
          }

          pollingRef.current = setTimeout(
            poll,
            POLLING_INTERVAL
          );
        }
      };

      pollingRef.current = setTimeout(
        poll,
        POLLING_INTERVAL
      );
    },
    [clearPolling, handleStatusResponse]
  );

  // =====================================
  // SHARED CONVERSION HANDLER
  // =====================================

  const handleConversion = useCallback(
    async (
      file: File,
      options: ConversionOptions,
      type: PowerPointConversionType
    ): Promise<DocumentConversionResponse | null> => {
      const requestId = ++requestIdRef.current;

      clearPolling();

      setIsLoading(true);
      setError(null);

      setDocumentId(null);
      setConversionType(type);

      setConversionMode(
        type === "pdf-to-powerpoint"
          ? options.conversionMode ?? "editable"
          : null
      );

      setStatus(null);
      setProgress(0);

      setOutputFiles([]);
      setDownloadUrl(null);

      try {
        const rawResponse =
          type === "powerpoint-to-pdf"
            ? await powerpointPdfService.convertPowerPointToPdf(
                file,
                options
              )
            : await powerpointPdfService.convertPdfToPowerPoint(
                file,
                options
              );

        if (
          !activeRef.current ||
          requestIdRef.current !== requestId
        ) {
          return null;
        }

        const response = unwrapEnvelope(rawResponse);

        if (!response?.documentId) {
          throw new Error(
            "Invalid response from the conversion server."
          );
        }

        setDocumentId(response.documentId);
        setStatus(response.status);

        setProgress(
          response.status === "completed"
            ? 100
            : response.progress ?? 0
        );

        if (response.status === "completed") {
          try {
            const rawStatus =
              await powerpointPdfService.getConversionStatus(
                response.documentId
              );

            if (
              !activeRef.current ||
              requestIdRef.current !== requestId
            ) {
              return null;
            }

            handleStatusResponse(
              unwrapEnvelope(rawStatus),
              response.documentId
            );
          } catch {
            if (
              !activeRef.current ||
              requestIdRef.current !== requestId
            ) {
              return null;
            }

            updateStatusState(
              response as DocumentStatusResponse
            );
          }

          return response;
        }

        if (response.status === "failed") {
          setError("PowerPoint conversion failed.");
          return response;
        }

        if (response.status === "expired") {
          setError("This conversion has expired.");
          return response;
        }

        startPolling(
          response.documentId,
          requestId
        );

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
            : "PowerPoint conversion failed."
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
    [
      clearPolling,
      handleStatusResponse,
      startPolling,
      updateStatusState,
    ]
  );

  // =====================================
  // POWERPOINT -> PDF
  // =====================================

  const convertPowerPointToPdf = useCallback(
    (
      file: File,
      options: ConversionOptions = {}
    ) =>
      handleConversion(
        file,
        options,
        "powerpoint-to-pdf"
      ),
    [handleConversion]
  );

  // =====================================
  // PDF -> POWERPOINT
  // =====================================

  const convertPdfToPowerPoint = useCallback(
    (
      file: File,
      options: ConversionOptions = {}
    ) =>
      handleConversion(
        file,
        {
          preserveFormatting: true,
          conversionMode: "editable",
          ...options,
        },
        "pdf-to-powerpoint"
      ),
    [handleConversion]
  );

  // =====================================
  // LIFECYCLE
  // =====================================

  useEffect(() => {
    activeRef.current = true;

    return () => {
      activeRef.current = false;

      requestIdRef.current += 1;

      if (pollingRef.current !== null) {
        clearTimeout(pollingRef.current);
        pollingRef.current = null;
      }
    };
  }, []);

  // =====================================
  // RETURN
  // =====================================

  return {
    isLoading,
    isPolling,
    error,

    documentId,
    conversionType,
    conversionMode,

    status,
    progress,

    outputFiles,
    downloadUrl,

    convertPowerPointToPdf,
    convertPdfToPowerPoint,

    checkStatus,
    reset,
  };
}

export default usePowerpointPdf;
