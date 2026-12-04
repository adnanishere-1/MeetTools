
"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";

import pdfWordService from "../../services/document/pdfWord.service";

import type {
  DocumentConversionResponse,
  DocumentStatusResponse,
  PdfWordConversionInput,
  DocumentFile,
} from "../../services/document/document.types";

// =====================================
// TYPES
// =====================================

type PdfWordConversionType =
  | "pdf-to-word"
  | "word-to-pdf";

interface UsePdfWordReturn {
  isLoading: boolean;
  isPolling: boolean;
  error: string | null;

  documentId: string | null;
  conversionType: PdfWordConversionType | null;

  status: DocumentStatusResponse["status"] | null;
  progress: number | null;

  outputFiles: DocumentFile[];
  downloadUrl: string | null;

  convertPdfToWord: (
    file: File,
    options?: PdfWordConversionInput["options"]
  ) => Promise<DocumentConversionResponse | null>;

  convertWordToPdf: (
    file: File,
    options?: PdfWordConversionInput["options"]
  ) => Promise<DocumentConversionResponse | null>;

  checkStatus: () => Promise<DocumentStatusResponse | null>;

  reset: () => void;
}

// =====================================
// API RESPONSE TYPES
// =====================================

type PdfWordStatusApiResponse =
  Partial<DocumentStatusResponse> & {
    success?: boolean;

    data?: Partial<DocumentStatusResponse> & {
      downloadUrl?: string | null;
      outputFiles?: DocumentFile[];
    };

    downloadUrl?: string | null;
  };

type ApiEnvelope<T> = Partial<T> & {
  success?: boolean;
  data?: Partial<T>;
};

// =====================================
// CONFIGURATION
// =====================================

const POLLING_INTERVAL = 2000;

// =====================================
// RESPONSE NORMALIZER
// =====================================

const unwrapEnvelope = <T,>(rawResponse: T): T => {
  const outer = rawResponse as ApiEnvelope<T>;

  return (outer?.data ?? outer) as T;
};

const normalizeStatusResponse = (
  rawResponse: DocumentStatusResponse,
  fallbackDocumentId: string
): DocumentStatusResponse => {
  const outer = rawResponse as PdfWordStatusApiResponse;

  const data = outer.data ?? outer;

  const files = data.outputFiles ?? [];

  const firstFile = files[0];

  const url =
    data.downloadUrl ??
    firstFile?.url ??
    firstFile?.downloadUrl ??
    outer.downloadUrl ??
    null;

  const normalizedFiles = files.map((file) => {
    const fileUrl =
      file.url ||
      file.downloadUrl ||
      url ||
      undefined;

    return {
      ...file,
      url: fileUrl,
      downloadUrl: file.downloadUrl || fileUrl,
    };
  });

  return {
    ...data,

    documentId:
      data.documentId ?? fallbackDocumentId,

    status:
      data.status as DocumentStatusResponse["status"],

    outputFiles: normalizedFiles,

    downloadUrl: url,
  } as DocumentStatusResponse;
};

// =====================================
// TERMINAL STATUS CHECK
// =====================================

const isTerminalStatus = (
  status: DocumentStatusResponse["status"]
): boolean => {
  return (
    status === "completed" ||
    status === "failed" ||
    status === "expired"
  );
};

// =====================================
// HOOK
// =====================================

export function usePdfWord(): UsePdfWordReturn {
  // =====================================
  // STATES
  // =====================================

  const [isLoading, setIsLoading] = useState(false);

  const [isPolling, setIsPolling] = useState(false);

  const [error, setError] = useState<string | null>(null);

  const [documentId, setDocumentId] =
    useState<string | null>(null);

  const [conversionType, setConversionType] =
    useState<PdfWordConversionType | null>(null);

  const [status, setStatus] =
    useState<DocumentStatusResponse["status"] | null>(null);

  const [progress, setProgress] =
    useState<number | null>(null);

  const [outputFiles, setOutputFiles] =
    useState<DocumentFile[]>([]);

  const [downloadUrl, setDownloadUrl] =
    useState<string | null>(null);

  // =====================================
  // REFS
  // =====================================

  const pollingRef =
    useRef<ReturnType<typeof setTimeout> | null>(null);

  const activeRef = useRef(true);

  const requestIdRef = useRef(0);

  const pollingRequestRef = useRef(false);

  // =====================================
  // CLEAR POLLING
  // =====================================

  const clearPolling = useCallback(() => {
    if (pollingRef.current) {
      clearTimeout(pollingRef.current);

      pollingRef.current = null;
    }

    pollingRequestRef.current = false;

    setIsPolling(false);
  }, []);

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

    setStatus(null);
    setProgress(null);

    setOutputFiles([]);
    setDownloadUrl(null);
  }, [clearPolling]);

  // =====================================
  // UPDATE STATUS STATE
  // =====================================

  const updateStatusState = useCallback(
    (response: DocumentStatusResponse) => {
      const files = response.outputFiles ?? [];

      const firstFile = files[0];

      const url =
        response.downloadUrl ??
        firstFile?.url ??
        firstFile?.downloadUrl ??
        null;

      setStatus(response.status);

      setProgress(response.progress ?? null);

      setOutputFiles(files);

      setDownloadUrl(url);

      if (response.status === "failed") {
        setError(
          response.error?.message ??
            "Document conversion failed."
        );
      } else if (response.status === "expired") {
        setError("This conversion has expired.");
      } else {
        setError(null);
      }
    },
    []
  );

  // =====================================
  // CHECK STATUS
  // =====================================

  const checkStatus = useCallback(async () => {
    if (!documentId) {
      setError("No conversion document found.");

      return null;
    }

    const currentRequestId = requestIdRef.current;

    try {
      const rawResponse =
        await pdfWordService.getConversionStatus(
          documentId
        );

      if (
        !activeRef.current ||
        requestIdRef.current !== currentRequestId
      ) {
        return null;
      }

      const response = normalizeStatusResponse(
        unwrapEnvelope(rawResponse),
        documentId
      );

      updateStatusState(response);

      if (isTerminalStatus(response.status)) {
        clearPolling();
      }

      return response;
    } catch (err: unknown) {
      if (
        !activeRef.current ||
        requestIdRef.current !== currentRequestId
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
  }, [
    documentId,
    clearPolling,
    updateStatusState,
  ]);

  // =====================================
  // START POLLING
  // =====================================

  const startPolling = useCallback(
    (
      id: string,
      requestId: number
    ) => {
      clearPolling();

      setIsPolling(true);

      const poll = async () => {
        if (
          !activeRef.current ||
          requestIdRef.current !== requestId
        ) {
          return;
        }

        // Prevent duplicate status requests.
        if (pollingRequestRef.current) {
          pollingRef.current = setTimeout(
            poll,
            POLLING_INTERVAL
          );

          return;
        }

        pollingRequestRef.current = true;

        try {
          const rawResponse =
            await pdfWordService.getConversionStatus(id);

          if (
            !activeRef.current ||
            requestIdRef.current !== requestId
          ) {
            return;
          }

          const response = normalizeStatusResponse(
            unwrapEnvelope(rawResponse),
            id
          );

          updateStatusState(response);

          if (isTerminalStatus(response.status)) {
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
        } finally {
          pollingRequestRef.current = false;
        }
      };

      pollingRef.current = setTimeout(
        poll,
        POLLING_INTERVAL
      );
    },
    [
      clearPolling,
      updateStatusState,
    ]
  );

  // =====================================
  // START CONVERSION
  // =====================================

  const startConversion = useCallback(
    async (
      file: File,
      type: PdfWordConversionType,
      options: PdfWordConversionInput["options"] = {}
    ): Promise<DocumentConversionResponse | null> => {
      const requestId = ++requestIdRef.current;

      clearPolling();

      setIsLoading(true);

      setError(null);

      setDocumentId(null);

      setConversionType(type);

      setStatus(null);

      setProgress(null);

      setOutputFiles([]);

      setDownloadUrl(null);

      try {
        // Forward all selected options to the service.
        const rawResponse =
          type === "pdf-to-word"
            ? await pdfWordService.convertPdfToWord(
                file,
                options
              )
            : await pdfWordService.convertWordToPdf(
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

        if (!response.documentId) {
          setError(
            "Invalid response from the conversion server."
          );

          return null;
        }

        setDocumentId(response.documentId);

        setStatus(response.status);

        setProgress(response.progress ?? null);

        if (response.status === "completed") {
          try {
            const rawStatus =
              await pdfWordService.getConversionStatus(
                response.documentId
              );

            if (
              !activeRef.current ||
              requestIdRef.current !== requestId
            ) {
              return null;
            }

            const completedStatus =
              normalizeStatusResponse(
                unwrapEnvelope(rawStatus),
                response.documentId
              );

            updateStatusState(completedStatus);
          } catch {
            const completedStatus =
              normalizeStatusResponse(
                response as unknown as DocumentStatusResponse,
                response.documentId
              );

            updateStatusState(completedStatus);
          }

          return response;
        }

        if (response.status === "failed") {
          setError("Document conversion failed.");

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
            : "Document conversion failed."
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
      startPolling,
      updateStatusState,
    ]
  );

  // =====================================
  // PDF -> WORD
  // =====================================

  const convertPdfToWord = useCallback(
    (
      file: File,
      options: PdfWordConversionInput["options"] = {}
    ) => {
      return startConversion(
        file,
        "pdf-to-word",
        options
      );
    },
    [startConversion]
  );

  // =====================================
  // WORD -> PDF
  // =====================================

  const convertWordToPdf = useCallback(
    (
      file: File,
      options: PdfWordConversionInput["options"] = {}
    ) => {
      return startConversion(
        file,
        "word-to-pdf",
        options
      );
    },
    [startConversion]
  );

  // =====================================
  // COMPONENT LIFECYCLE
  // =====================================

  useEffect(() => {
    activeRef.current = true;

    return () => {
      activeRef.current = false;

      requestIdRef.current += 1;

      if (pollingRef.current) {
        clearTimeout(pollingRef.current);

        pollingRef.current = null;
      }

      pollingRequestRef.current = false;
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

    status,
    progress,

    outputFiles,
    downloadUrl,

    convertPdfToWord,
    convertWordToPdf,

    checkStatus,
    reset,
  };
}

export default usePdfWord;
