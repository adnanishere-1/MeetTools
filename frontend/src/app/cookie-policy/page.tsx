
import type { Metadata } from "next";
import Navbar from "@/components/layout/Navbar";
import Link from "next/link";

import {
  ArrowLeftIcon,
  CookieIcon,
} from "@phosphor-icons/react/dist/ssr";

export const metadata: Metadata = {
  title: "Cookie Policy | MeetTools",
  description:
    "Learn how MeetTools uses cookies to support essential website functionality and manage cookie preferences.",
  alternates: {
    canonical: "/cookie-policy",
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function CookiePolicyPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[#fff3ec] text-[#121212] font-sans">
      <Navbar />

      <main className="flex-1 max-w-4xl mx-auto px-6 py-12 w-full">
        <Link
          href="/"
          className="inline-flex items-center gap-2 text-xs font-bold text-[#555555] hover:text-[#fb8500] transition-colors mb-6"
        >
          <ArrowLeftIcon size={16} />
          Back to Home
        </Link>

        <div className="bg-white rounded-3xl p-8 md:p-12 border border-[#fb8500]/20 shadow-xl shadow-[#fb8500]/5">
          {/* Header */}
          <div className="flex items-center gap-3 mb-7">
            <div className="p-3 bg-[#fb8500]/10 text-[#fb8500] rounded-2xl border border-[#fb8500]/20">
              <CookieIcon size={28} weight="duotone" />
            </div>

            <div>
              <h1 className="text-3xl md:text-4xl font-black text-[#121212]">
                Cookie Policy
              </h1>

              <p className="text-xs text-[#777777] mt-1">
                Last updated: November 28, 2026
              </p>
            </div>
          </div>

          <div className="border-t border-[#fb8500]/10 pt-7 space-y-7 text-sm text-[#444444] leading-7">
            {/* Introduction */}
            <section>
              <h2 className="text-lg font-bold text-[#121212] mb-2">
                1. Introduction
              </h2>

              <p>
                This Cookie Policy explains how MeetTools uses
                cookies and similar technologies when you visit
                our website.
              </p>
            </section>

            {/* What are cookies */}
            <section>
              <h2 className="text-lg font-bold text-[#121212] mb-2">
                2. What Are Cookies?
              </h2>

              <p>
                Cookies are small text files stored in your
                browser. They help websites remember information
                and provide basic functionality during your visit.
              </p>
            </section>

            {/* How we use cookies */}
            <section>
              <h2 className="text-lg font-bold text-[#121212] mb-2">
                3. How MeetTools Uses Cookies
              </h2>

              <p>
                MeetTools uses essential cookies where needed
                to support basic website functionality, such
                as account sessions, security, and remembering
                your cookie consent preference.
              </p>

              <p className="mt-3">
                We do not use optional advertising or tracking
                cookies as part of our current website setup.
              </p>
            </section>

            {/* Consent */}
            <section>
              <h2 className="text-lg font-bold text-[#121212] mb-2">
                4. Your Cookie Choices
              </h2>

              <p>
                When the cookie consent banner appears, you
                can choose:
              </p>

              <ul className="list-disc pl-5 space-y-2 mt-3">
                <li>
                  <strong>Accept:</strong> Accept the cookie
                  consent preference presented by MeetTools.
                </li>

                <li>
                  <strong>Reject:</strong> Reject optional
                  cookies.
                </li>
              </ul>

              <p className="mt-3">
                Essential cookies required for basic website
                functionality may still be used when you
                reject optional cookies.
              </p>
            </section>

            {/* Browser settings */}
            <section>
              <h2 className="text-lg font-bold text-[#121212] mb-2">
                5. Managing Cookies
              </h2>

              <p>
                You can manage or delete cookies through your
                browser settings. Blocking certain cookies
                may affect features such as account login
                or other website functionality.
              </p>
            </section>

            {/* Updates */}
            <section>
              <h2 className="text-lg font-bold text-[#121212] mb-2">
                6. Changes to This Policy
              </h2>

              <p>
                We may update this Cookie Policy when our
                website or cookie practices change. Any
                updates will be published on this page.
              </p>
            </section>

            {/* Related policy */}
            <section className="border-t border-[#fb8500]/10 pt-6">
              <h2 className="text-lg font-bold text-[#121212] mb-2">
                Related Policy
              </h2>

              <p>
                For more information about how we handle
                personal information, please read our{" "}
                <Link
                  href="/privacy"
                  className="font-bold text-[#e87500] hover:underline"
                >
                  Privacy Policy
                </Link>.
              </p>
            </section>

            {/* Note */}
            <div className="bg-[#fff7f2] border border-[#fb8500]/15 rounded-2xl p-5">
              <p className="text-sm text-[#555555]">
                We aim to keep cookie usage simple and limited
                to what is needed to operate MeetTools.
              </p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
