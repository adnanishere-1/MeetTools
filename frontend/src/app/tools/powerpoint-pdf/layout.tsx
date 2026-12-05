
import type { ReactNode } from "react";
import { getSEO } from "@/lib/seo";

export const metadata = getSEO("powerpointToPdf");

export default function PowerpointPdfLayout({
  children,
}: {
  children: ReactNode;
}) {
  return <>{children}</>;
}
