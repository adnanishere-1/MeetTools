
import type { ReactNode } from "react";
import { getSEO } from "@/lib/seo";

export const metadata = getSEO("resize");

export default function ResizeLayout({
  children,
}: {
  children: ReactNode;
}) {
  return <>{children}</>;
}
  