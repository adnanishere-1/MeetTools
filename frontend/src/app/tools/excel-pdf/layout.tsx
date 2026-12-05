
import type { ReactNode } from "react";
import { getSEO } from "@/lib/seo";

export const metadata = getSEO("excelToPdf");

export default function ExcelPdfLayout({
  children,
}: {
  children: ReactNode;
}) {
  return <>{children}</>;
}
