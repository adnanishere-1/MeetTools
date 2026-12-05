
import type { ReactNode } from "react";
import { getSEO } from "@/lib/seo";

export const metadata = getSEO("pdfToWord");

export default function PdfWordLayout({
  children,
}: {
  children: ReactNode;
}) {
  return <>{children}</>;
}
