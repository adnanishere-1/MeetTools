
import type { ReactNode } from "react";
import { getSEO } from "@/lib/seo";

export const metadata = getSEO("pdfToPng");

export default function PdfPngLayout({
  children,
}: {
  children: ReactNode;
}) {
  return <>{children}</>;
}
