
import type { ReactNode } from "react";
import { getSEO } from "@/lib/seo";

export const metadata = getSEO("pdfToJpg");

export default function PdfJpgLayout({
  children,
}: {
  children: ReactNode;
}) {
  return <>{children}</>;
}
