
import type { ReactNode } from "react";
import { getSEO } from "@/lib/seo";

export const metadata = getSEO("jpgToPdf");

export default function JpgPdfLayout({
  children,
}: {
  children: ReactNode;
}) {
  return <>{children}</>;
}
