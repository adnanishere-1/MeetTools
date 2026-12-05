
import type { ReactNode } from "react";
import { getSEO } from "@/lib/seo";

export const metadata = getSEO("pdfToExcel");

export default function PdfExcelLayout({
  children,
}: {
  children: ReactNode;
}) {
  return <>{children}</>;
}
