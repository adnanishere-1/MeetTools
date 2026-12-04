
"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import htmlPdfService from "../../services/document/htmlPdf.service";

import type {
  DocumentConversionResponse,
  DocumentStatusResponse,
  DocumentFile,
  HtmlPdfConversionInput,
} from "../../services/document/document.types";

// =====================================
// TYPES
// =====================================

type HtmlPdfStatus = DocumentStatusResponse["status"];

interface UseHtmlPdfReturn {
  isLoading: boolean;
  isPolling: boolean;
  error: string | null;

  documentId: string | null;
  status: HtmlPdfStatus | null;
  progress: number | null;

  outputFiles: DocumentFile[];

  convertHtmlToPdf: (
    file: File,
    options?: HtmlPdfConversionInput["options"]
  ) => Promise<DocumentConversionResponse | null>;

  checkStatus: () => Promise<DocumentStatusResponse | null>;

  reset: () => void;
}

const POLLING_INTERVAL = 2000;

// =====================================
// HOOK
// =====================================

export function useHtmlPdf(): UseHtmlPdfReturn {
  const [isLoading, setIsLoading] = useState(false);
  const [isPolling, setIsPolling] = useState(false);

  const [error, setError] = useState<string | null>(null);

  const [documentId, setDocumentId] = useState<string | null>(null);

  const [status, setStatus] = useState<HtmlPdfStatus | null>(null);

  const [progress, setProgress] = useState<number | null>(null);

  const [outputFiles, setOutputFiles] = useState<DocumentFile[]>([]);

  const pollingRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeRef = useRef(true);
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
  // RESET
  // =====================================

  const reset = useCallback(() => {
    requestIdRef.current += 1;

    clearPolling();

    setIsLoading(false);
    setError(null);
    setDocumentId(null);
    setStatus(null);
    setProgress(null);
    setOutputFiles([]);
  }, [clearPolling]);

  // =====================================
  // CHECK STATUS
  // =====================================

  const checkStatus = useCallback(async () => {
    if (!documentId) {
      setError("No conversion document found.");
      return null;
    }

    const requestId = requestIdRef.current;

    try {
      const response =
        await htmlPdfService.getConversionStatus(documentId);

      if (
        !activeRef.current ||
        requestIdRef.current !== requestId
      ) {
        return null;
      }

      setStatus(response.status);
      setProgress(response.progress ?? null);
      setOutputFiles(response.outputFiles ?? []);

      if (response.status === "failed") {
        setError(
          response.error?.message ?? "HTML to PDF conversion failed."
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

  // =====================================
  // START POLLING
  // =====================================

  const startPolling = useCallback(
    (id: string, requestId: number) => {
      clearPolling();
      setIsPolling(true);

      const poll = async () => {
        if (
          !activeRef.current ||
          requestIdRef.current !== requestId
        ) {
          return;
        }

        try {
          const response =
            await htmlPdfService.getConversionStatus(id);

          if (
            !activeRef.current ||
            requestIdRef.current !== requestId
          ) {
            return;
          }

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
              response.error?.message ??
                "HTML to PDF conversion failed."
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

  // =====================================
  // HTML -> PDF
  // =====================================

  const convertHtmlToPdf = useCallback(
    async (
      file: File,
      options: HtmlPdfConversionInput["options"] = {}
    ): Promise<DocumentConversionResponse | null> => {
      const requestId = ++requestIdRef.current;

      clearPolling();

      setIsLoading(true);
      setError(null);
      setDocumentId(null);
      setStatus(null);
      setProgress(null);
      setOutputFiles([]);

      try {
        const response =
          await htmlPdfService.convertHtmlToPdf(file, options);

        if (
          !activeRef.current ||
          requestIdRef.current !== requestId
        ) {
          return null;
        }

        setDocumentId(response.documentId);
        setStatus(response.status);
        setProgress(response.progress ?? null);

        if (response.status === "completed") {
          return response;
        }

        if (response.status === "failed") {
          setError("HTML to PDF conversion failed.");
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
            : "HTML to PDF conversion failed."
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

  // =====================================
  // COMPONENT CLEANUP
  // =====================================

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
    status,
    progress,

    outputFiles,

    convertHtmlToPdf,
    checkStatus,
    reset,
  };
}

export default useHtmlPdf;
