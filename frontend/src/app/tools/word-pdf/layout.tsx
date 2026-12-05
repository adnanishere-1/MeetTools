
import type { ReactNode } from "react";
import { getSEO } from "@/lib/seo";

export const metadata = getSEO("wordToPdf");

export default function WordPdfLayout({
  children,
}: {
  children: ReactNode;
}) {
  return <>{children}</>;
}
