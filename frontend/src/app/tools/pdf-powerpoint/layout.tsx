
import type { ReactNode } from "react";
import { getSEO } from "@/lib/seo";

export const metadata = getSEO("pdfToPowerpoint");

export default function PdfPowerpointLayout({
  children,
}: {
  children: ReactNode;
}) {
  return <>{children}</>;
}
