
import type { ReactNode } from "react";
import { getSEO } from "@/lib/seo";

export const metadata = getSEO("enhance");

export default function EnhanceLayout({
  children,
}: {
  children: ReactNode;
}) {
  return <>{children}</>;
}
