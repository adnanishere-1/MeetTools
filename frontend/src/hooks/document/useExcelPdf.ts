
"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import excelPdfService from "../../services/document/excelPdf.service";

import type {
  DocumentConversionResponse,
  DocumentStatusResponse,
  DocumentFile,
  ExcelPdfConversionInput,
} from "../../services/document/document.types";

// =====================================
// TYPES
// =====================================

type ExcelConversionType = "excel-to-pdf" | "pdf-to-excel";

interface UseExcelPdfReturn {
  isLoading: boolean;
  isPolling: boolean;
  error: string | null;
  documentId: string | null;
  conversionType: ExcelConversionType | null;
  status: DocumentStatusResponse["status"] | null;
  progress: number | null;
  outputFiles: DocumentFile[];
  downloadUrl: string | null;

  convertExcelToPdf: (
    file: File,
    options?: ExcelPdfConversionInput["options"]
  ) => Promise<DocumentConversionResponse | null>;

  convertPdfToExcel: (
    file: File,
    options?: ExcelPdfConversionInput["options"]
  ) => Promise<DocumentConversionResponse | null>;

  checkStatus: () => Promise<DocumentStatusResponse | null>;
  reset: () => void;
}

type ExcelStatusApiResponse = Partial<DocumentStatusResponse> & {
  success?: boolean;
  data?: Partial<DocumentStatusResponse> & {
    downloadUrl?: string | null;
    outputFiles?: DocumentFile[];
    file?: DocumentFile;
  };
  downloadUrl?: string | null;
  file?: DocumentFile;
};

type ApiEnvelope<T> = Partial<T> & {
  success?: boolean;
  data?: Partial<T>;
};

const POLLING_INTERVAL = 2000;

// =====================================
// RESPONSE HELPERS
// =====================================

const unwrapEnvelope = <T,>(rawResponse: T): T => {
  const outer = rawResponse as ApiEnvelope<T>;

  return (outer?.data ?? outer) as T;
};

const normalizeStatusResponse = (
  rawResponse: DocumentStatusResponse,
  fallbackDocumentId: string
): DocumentStatusResponse => {
  const outer = rawResponse as ExcelStatusApiResponse;
  const data = outer.data ?? outer;

  const files: DocumentFile[] = [
    ...(data.outputFiles ?? []),
  ];

  if (files.length === 0 && data.file) {
    files.push(data.file);
  }

  if (files.length === 0 && outer.file) {
    files.push(outer.file);
  }

  const firstFile = files[0];

  const url =
    data.downloadUrl ??
    firstFile?.downloadUrl ??
    firstFile?.url ??
    outer.downloadUrl ??
    null;

  const normalizedFiles = files.map((file) => {
    const fileUrl =
      file.downloadUrl ||
      file.url ||
      url ||
      undefined;

    return {
      ...file,
      url: fileUrl,
      downloadUrl: fileUrl,
    };
  });

  return {
    ...data,
    documentId: data.documentId ?? fallbackDocumentId,
    status: data.status as DocumentStatusResponse["status"],
    outputFiles: normalizedFiles,
    downloadUrl: url,
  } as DocumentStatusResponse;
};

// =====================================
// HOOK
// =====================================

export function useExcelPdf(): UseExcelPdfReturn {
  const [isLoading, setIsLoading] = useState(false);
  const [isPolling, setIsPolling] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [documentId, setDocumentId] = useState<string | null>(null);

  const [conversionType, setConversionType] =
    useState<ExcelConversionType | null>(null);

  const [status, setStatus] =
    useState<DocumentStatusResponse["status"] | null>(null);

  const [progress, setProgress] = useState<number | null>(null);
  const [outputFiles, setOutputFiles] = useState<DocumentFile[]>([]);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);

  const pollingRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeRef = useRef(true);
  const requestIdRef = useRef(0);
  const documentIdRef = useRef<string | null>(null);

  // =====================================
  // CLEAR POLLING
  // =====================================

  const clearPolling = useCallback(() => {
    if (pollingRef.current) {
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
    documentIdRef.current = null;

    clearPolling();

    setIsLoading(false);
    setIsPolling(false);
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
        firstFile?.downloadUrl ??
        firstFile?.url ??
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
      } else if (response.status === "completed") {
        setError(null);
      }
    },
    []
  );

  // =====================================
  // CHECK STATUS
  // =====================================

  const checkStatus = useCallback(async () => {
    const currentDocumentId = documentIdRef.current;

    if (!currentDocumentId) {
      setError("No conversion document found.");
      return null;
    }

    const currentRequestId = requestIdRef.current;

    try {
      const rawResponse =
        await excelPdfService.getConversionStatus(
          currentDocumentId
        );

      if (
        !activeRef.current ||
        requestIdRef.current !== currentRequestId
      ) {
        return null;
      }

      const response = normalizeStatusResponse(
        unwrapEnvelope(rawResponse),
        currentDocumentId
      );

      updateStatusState(response);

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
  }, [clearPolling, updateStatusState]);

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
          const rawResponse =
            await excelPdfService.getConversionStatus(id);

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

          if (
            response.status === "completed" ||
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

          setError(
            err instanceof Error
              ? err.message
              : "Unable to check conversion status."
          );

          setIsPolling(false);
          pollingRef.current = null;
        }
      };

      pollingRef.current = setTimeout(
        poll,
        POLLING_INTERVAL
      );
    },
    [clearPolling, updateStatusState]
  );

  // =====================================
  // START CONVERSION
  // =====================================

  const startConversion = useCallback(
    async (
      file: File,
      type: ExcelConversionType,
      options: ExcelPdfConversionInput["options"] = {}
    ): Promise<DocumentConversionResponse | null> => {
      const requestId = ++requestIdRef.current;

      documentIdRef.current = null;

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
        const rawResponse =
          type === "excel-to-pdf"
            ? await excelPdfService.convertExcelToPdf(
                file,
                options
              )
            : await excelPdfService.convertPdfToExcel(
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

        documentIdRef.current = response.documentId;

        setDocumentId(response.documentId);
        setStatus(response.status);
        setProgress(response.progress ?? null);

        // =====================================
        // IMMEDIATELY FETCH COMPLETED OUTPUT
        // =====================================

        if (response.status === "completed") {
          try {
            const rawStatus =
              await excelPdfService.getConversionStatus(
                response.documentId
              );

            if (
              !activeRef.current ||
              requestIdRef.current !== requestId
            ) {
              return null;
            }

            const completedStatus = normalizeStatusResponse(
              unwrapEnvelope(rawStatus),
              response.documentId
            );

            updateStatusState(completedStatus);
          } catch (err) {
            console.error(
              "Unable to fetch completed output:",
              err
            );

            const completedStatus = normalizeStatusResponse(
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
    [clearPolling, startPolling, updateStatusState]
  );

  // =====================================
  // EXCEL TO PDF
  // =====================================

  const convertExcelToPdf = useCallback(
    (
      file: File,
      options: ExcelPdfConversionInput["options"] = {}
    ) =>
      startConversion(
        file,
        "excel-to-pdf",
        options
      ),
    [startConversion]
  );

  // =====================================
  // PDF TO EXCEL
  // =====================================

  const convertPdfToExcel = useCallback(
    (
      file: File,
      options: ExcelPdfConversionInput["options"] = {}
    ) =>
      startConversion(
        file,
        "pdf-to-excel",
        options
      ),
    [startConversion]
  );

  // =====================================
  // COMPONENT CLEANUP
  // =====================================

  useEffect(() => {
    activeRef.current = true;

    return () => {
      activeRef.current = false;

      if (pollingRef.current) {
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
    status,
    progress,
    outputFiles,
    downloadUrl,
    convertExcelToPdf,
    convertPdfToExcel,
    checkStatus,
    reset,
  };
}

export default useExcelPdf;
