
"use client";

import { useSyncExternalStore } from "react";
import axios from "axios";
import Navbar from "@/components/layout/Navbar";
import {
  CookieIcon,
  SquaresFourIcon,
  LightningIcon,
  CheckCircleIcon,
  CrownIcon,
  FilePdfIcon,
  ImagesIcon,
  ShieldCheckIcon,
  RocketIcon,
  SparkleIcon,
  FileXlsIcon,
  ArrowRightIcon,
  MagicWandIcon,
  CropIcon,
} from "@phosphor-icons/react/dist/ssr";
import Link from "next/link";

type ConsentStatus = "loading" | "pending" | "accepted" | "rejected";

const CONSENT_COOKIE = "meettools_cookie_consent";

function readConsentCookie(): ConsentStatus | null {
  const entry = document.cookie
    .split("; ")
    .find((part) => part.startsWith(`${CONSENT_COOKIE}=`));

  const value = entry?.slice(CONSENT_COOKIE.length + 1);

  return value === "accepted" || value === "rejected" ? value : null;
}

function saveConsentCookie(status: "accepted" | "rejected") {
  const secure = window.location.protocol === "https:" ? "; Secure" : "";

  document.cookie = `${CONSENT_COOKIE}=${status}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
}

function subscribeToConsent(callback: () => void) {
  window.addEventListener("meettools-consent-change", callback);

  return () => {
    window.removeEventListener("meettools-consent-change", callback);
  };
}

function getConsentSnapshot(): ConsentStatus {
  return readConsentCookie() || "pending";
}

function getServerConsentSnapshot(): ConsentStatus {
  return "loading";
}

// =====================================
// Live Tools
// =====================================

const liveTools = [
  {
    name: "Image Resize & Format",
    description:
      "Resize images, convert formats to WebP and AVIF, and control compression quality.",
    icon: CropIcon,
    category: "IMAGE TOOL",
    href: "/tools/resize",
  },
  {
    name: "Image Enhancer",
    description:
      "Enhance image resolution, upscale images, and improve image quality.",
    icon: MagicWandIcon,
    category: "IMAGE TOOL",
    href: "/tools/enhance",
  },
  
  {
    name: "Word to PDF",
    description:
      "Convert Word documents into professional PDF files.",
    icon: FilePdfIcon,
    category: "DOCUMENT CONVERTER",
    href: "/tools/word-pdf",
  },
  {
    name: "PDF to Excel",
    description:
      "Convert PDF documents into editable Excel spreadsheets.",
    icon: FileXlsIcon,
    category: "DOCUMENT CONVERTER",
    href: "/tools/pdf-excel",
  },
  {
    name: "Excel to PDF",
    description:
      "Convert Excel spreadsheets into PDF documents.",
    icon: FilePdfIcon,
    category: "DOCUMENT CONVERTER",
    href: "/tools/excel-pdf",
  },
  {
    name: "JPG to PDF",
    description:
      "Convert JPG images into PDF documents quickly and easily.",
    icon: ImagesIcon,
    category: "DOCUMENT CONVERTER",
    href: "/tools/jpg-pdf",
  },
  {
    name: "PDF to JPG",
    description:
      "Convert PDF pages into high-quality JPG images.",
    icon: ImagesIcon,
    category: "DOCUMENT CONVERTER",
    href: "/tools/pdf-jpg",
  },
  {
    name: "PDF to PNG",
    description:
      "Export PDF pages as clear PNG images.",
    icon: ImagesIcon,
    category: "DOCUMENT CONVERTER",
    href: "/tools/pdf-png",
  },
 
];

// =====================================
// Home Page
// =====================================

export default function Home() {
  const cookieConsent = useSyncExternalStore(
    subscribeToConsent,
    getConsentSnapshot,
    getServerConsentSnapshot
  );

  const handleConsentAction = async (
    consentStatus: "accepted" | "rejected"
  ) => {
    saveConsentCookie(consentStatus);

    window.dispatchEvent(new Event("meettools-consent-change"));

    try {
      await axios.put(
        "/api/v1/users/cookie-consent",
        { consent: consentStatus },
        { withCredentials: true }
      );
    } catch (error: unknown) {
      const status = (
        error as { response?: { status?: number } }
      ).response?.status;

      if (!axios.isAxiosError(error) || status !== 401) {
        console.error("Failed to save cookie consent to database:", error);
      }
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#fff3ec] text-[#121212] font-sans relative">
      <Navbar />

      <main className="flex-1 w-full">

        {/* =====================================
            HERO SECTION
        ===================================== */}

        <section className="flex flex-col items-center px-6 pt-20 pb-12 text-center max-w-5xl mx-auto w-full">

          {/* Badge */}
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#fb8500]/10 border border-[#fb8500]/30 text-[#fb8500] text-xs font-bold mb-6 shadow-sm animate-fade-in">
            <SquaresFourIcon
              size={16}
              weight="fill"
              className="text-[#fb8500]"
            />
            <span>All-in-One Multi-Tools Suite for Creators</span>
          </div>

          {/* Heading */}
          <h1 className="text-5xl md:text-7xl font-black tracking-tight text-[#121212] mb-6 leading-tight">
            One Suite. Infinite Utilities. <br />
            <span className="text-transparent bg-clip-text bg-gradient-to-r from-[#fb8500] to-[#e07600]">
              Supercharge Your Workflow
            </span>
          </h1>

          <p className="max-w-2xl text-lg text-[#555555] mb-8 leading-relaxed font-medium">
            Zero bloat. Infinite utilities. Drop your files, hit export, and let
            the tools do the heavy lifting.
          </p>

          {/* CTA Buttons */}
          <div className="flex flex-col sm:flex-row gap-4 w-full justify-center max-w-2xl mb-3">
            <Link
              href="/tools"
              className="flex items-center justify-center gap-2 h-14 px-8 rounded-2xl bg-[#fb8500] hover:bg-[#e07600] text-white font-bold transition-all shadow-xl shadow-[#fb8500]/30 text-base"
            >
              <RocketIcon size={20} weight="bold" />
              Try Instantly — No Signup Needed
            </Link>

            <Link
              href="/signup"
              className="flex items-center justify-center gap-2 h-14 px-8 rounded-2xl border-2 border-[#fb8500]/40 hover:bg-[#fb8500]/10 text-[#121212] font-bold transition-colors text-base"
            >
              <CrownIcon
                size={20}
                weight="bold"
                className="text-[#fb8500]"
              />
              Create Free Account
            </Link>
          </div>

          {/* Trust Microcopy */}
          <p className="text-xs text-[#555555] mb-12 flex items-center justify-center gap-1.5 flex-wrap">
            <CheckCircleIcon
              size={14}
              weight="fill"
              className="text-[#fb8500]"
            />
            Free forever plan &nbsp;·&nbsp;
            <ShieldCheckIcon
              size={14}
              weight="fill"
              className="text-[#fb8500]"
            />
            Files delete option &nbsp;·&nbsp;
            <LightningIcon
              size={14}
              weight="fill"
              className="text-[#fb8500]"
            />
            No credit card required
          </p>
        </section>

        {/* =====================================
            LIVE TOOLS SECTION
        ===================================== */}

        <section
          id="tools"
          className="w-full max-w-7xl mx-auto px-6 pb-24"
        >
          <div className="text-center max-w-2xl mx-auto mb-12">
            <span className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#fb8500]/10 border border-[#fb8500]/30 text-[#fb8500] text-[10px] font-bold uppercase tracking-widest mb-4">
              <SparkleIcon size={14} weight="fill" />
              MeetTools Toolkit
            </span>

            <h2 className="text-3xl md:text-5xl font-black text-[#121212] mb-4 leading-tight">
              Complex Tasks.{" "}
              <span className="text-[#fb8500]">Simple Solutions.</span>
            </h2>

            <p className="text-sm md:text-base text-[#555555] leading-relaxed">
              Everything you need to resize images, enhance quality, and
              convert documents — all in one place.
            </p>
          </div>

          {/* Tools Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
            {liveTools.map((tool) => {
              const ToolIcon = tool.icon;

              return (
                <Link
                  key={tool.name}
                  href={tool.href}
                  className="group relative bg-white p-6 rounded-3xl border-2 border-[#fb8500]/15 hover:border-[#fb8500] shadow-lg shadow-[#fb8500]/5 hover:shadow-xl hover:shadow-[#fb8500]/10 hover:-translate-y-1 transition-all duration-300 flex flex-col min-h-[235px] overflow-hidden"
                >
                  <div className="absolute top-0 left-0 w-full h-1 bg-[#fb8500] scale-x-0 group-hover:scale-x-100 origin-left transition-transform duration-300" />

                  {/* Card Header */}
                  <div className="flex items-start justify-between gap-3 mb-5">
                    <div className="p-3.5 bg-[#fb8500]/10 text-[#fb8500] rounded-2xl border border-[#fb8500]/15 group-hover:bg-[#fb8500] group-hover:text-white transition-all duration-300 group-hover:scale-105">
                      <ToolIcon size={27} weight="duotone" />
                    </div>

                    <span className="px-2.5 py-1 rounded-full bg-green-50 text-green-700 text-[9px] font-bold border border-green-200 whitespace-nowrap">
                      Available Now
                    </span>
                  </div>

                  {/* Card Content */}
                  <div className="flex-1">
                    <p className="text-[9px] font-bold text-[#fb8500] tracking-widest uppercase mb-2">
                      {tool.category}
                    </p>

                    <h3 className="text-base font-bold text-[#121212] mb-2 group-hover:text-[#e07600] transition-colors">
                      {tool.name}
                    </h3>

                    <p className="text-xs text-[#555555] leading-relaxed">
                      {tool.description}
                    </p>
                  </div>

                  {/* Card Footer */}
                  <div className="mt-5 pt-4 border-t border-[#fb8500]/10 flex items-center justify-between">
                    <span className="text-xs font-bold text-[#fb8500]">
                      Use Tool
                    </span>

                    <div className="w-8 h-8 rounded-full bg-[#fb8500]/10 text-[#fb8500] flex items-center justify-center group-hover:bg-[#fb8500] group-hover:text-white group-hover:translate-x-1 transition-all">
                      <ArrowRightIcon size={16} weight="bold" />
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>

          {/* All Tools Link */}
          <div className="text-center mt-10">
            <Link
              href="/tools"
              className="inline-flex items-center justify-center gap-2 px-7 py-3.5 rounded-2xl border-2 border-[#fb8500]/40 hover:border-[#fb8500] hover:bg-[#fb8500]/10 text-[#121212] font-bold text-sm transition-all"
            >
              Explore All Tools
              <ArrowRightIcon size={17} weight="bold" />
            </Link>
          </div>
        </section>

        {/* =====================================
            MEETTOOLS BRANDING SECTION
        ===================================== */}

        <section className="w-full px-6 pb-24">
          <div className="max-w-7xl mx-auto">
            <div className="border-t border-[#fb8500]/25 pt-14 md:pt-20">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-20 items-center">

                {/* Brand Identity */}
                <div>
                  <p className="text-[9px] uppercase tracking-[0.2em] font-bold text-[#888888] mb-6">
                    Tools made simple
                  </p>

                  <h2 className="text-4xl md:text-6xl font-black tracking-tight leading-[1.08] text-[#121212]">
                    Less Effort.
                    <br />
                    <span className="text-[#fb8500]">More Done.</span>
                  </h2>

                  <p className="mt-6 max-w-lg text-sm md:text-base leading-7 text-[#666666]">
                    MeetTools makes everyday digital tasks easier. Resize images,
                    enhance visuals, and convert documents with simple online tools
                    designed to save your time and keep your workflow moving.
                  </p>

                  <div className="mt-8 flex flex-wrap items-center gap-4">
                    <Link
                      href="/tools"
                      className="inline-flex items-center gap-3 bg-[#fb8500] hover:bg-[#e07600] text-white px-7 py-3.5 rounded-xl font-bold text-sm transition-all shadow-lg shadow-[#fb8500]/20"
                    >
                      Explore Our Tools
                      <ArrowRightIcon size={17} weight="bold" />
                    </Link>

                    <span className="text-xs text-[#777777] font-medium">
                      Simple. Fast. Accessible.
                    </span>
                  </div>
                </div>

                {/* Brand Message */}
                <div className="lg:pl-10 lg:border-l lg:border-[#fb8500]/20">
                  <p className="text-[10px] uppercase tracking-[0.25em] font-black text-[#fb8500] mb-7">
                    WHAT YOU CAN DO WITH MEETTOOLS
                  </p>

                  <div className="space-y-0">
                    <div className="py-5 border-b border-[#121212]/10 flex items-center justify-between gap-4 group">
                      <div>
                        <h3 className="text-lg md:text-xl font-bold text-[#121212] group-hover:text-[#fb8500] transition-colors">
                          Image Processing
                        </h3>
                        <p className="text-xs text-[#777777] mt-1">
                          Resize, enhance and optimize images.
                        </p>
                      </div>

                      <ImagesIcon
                        size={28}
                        weight="duotone"
                        className="text-[#fb8500] shrink-0"
                      />
                    </div>

                    <div className="py-5 border-b border-[#121212]/10 flex items-center justify-between gap-4 group">
                      <div>
                        <h3 className="text-lg md:text-xl font-bold text-[#121212] group-hover:text-[#fb8500] transition-colors">
                          Document Conversion
                        </h3>
                        <p className="text-xs text-[#777777] mt-1">
                          Convert PDFs, Word and Excel files.
                        </p>
                      </div>

                      <FilePdfIcon
                        size={28}
                        weight="duotone"
                        className="text-[#fb8500] shrink-0"
                      />
                    </div>

                    <div className="py-5 border-b border-[#121212]/10 flex items-center justify-between gap-4 group">
                      <div>
                        <h3 className="text-lg md:text-xl font-bold text-[#121212] group-hover:text-[#fb8500] transition-colors">
                          Easy Online Access
                        </h3>
                        <p className="text-xs text-[#777777] mt-1">
                          Use available tools directly in your browser.
                        </p>
                      </div>

                      <LightningIcon
                        size={28}
                        weight="duotone"
                        className="text-[#fb8500] shrink-0"
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Bottom Brand Statement */}
              <div className="mt-16 md:mt-20 flex flex-col md:flex-row justify-between items-start md:items-end gap-5">
                <div>
                  <p className="text-xs font-bold uppercase tracking-widest text-[#999999] mb-2">
                    MeetTools Online
                  </p>

                  <p className="text-xl md:text-2xl font-black text-[#121212]">
                    Your everyday tools,{" "}
                    <span className="text-[#fb8500]">all in one place.</span>
                  </p>
                </div>

                <Link
                  href="/tools"
                  className="text-sm font-bold text-[#fb8500] hover:text-[#e07600] inline-flex items-center gap-2 transition-colors"
                >
                  Discover MeetTools
                  <ArrowRightIcon size={16} weight="bold" />
                </Link>
              </div>
            </div>
          </div>
        </section>

      </main>

      {/* =====================================
          COOKIE CONSENT BANNER
      ===================================== */}

      {cookieConsent !== "accepted" &&
        cookieConsent !== "rejected" &&
        cookieConsent !== "loading" && (
          <div className="fixed bottom-0 left-0 right-0 z-50 p-4 md:p-6 bg-[#121212]/95 backdrop-blur-md border-t-4 border-[#fb8500] text-white shadow-2xl animate-slide-up">
            <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-4">
              <div className="flex items-center gap-3 text-left">
                <div className="p-3 bg-[#fb8500] rounded-xl text-white hidden sm:block">
                  <CookieIcon size={28} weight="fill" />
                </div>

                <p className="text-sm text-[#fff3ec]/90 leading-relaxed">
                  We use cookies to enhance your user experience, analyze
                  traffic, and ensure secure authentication. By clicking{" "}
                  <strong className="text-white">Accept</strong>, you consent
                  to our data collection policies.
                </p>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <button
                  onClick={() => handleConsentAction("rejected")}
                  className="px-5 py-2.5 rounded-xl border border-white/20 text-white text-sm font-bold hover:bg-white/10 transition-colors cursor-pointer"
                >
                  Reject
                </button>

                <button
                  onClick={() => handleConsentAction("accepted")}
                  className="px-6 py-2.5 rounded-xl bg-[#fb8500] hover:bg-[#e07600] text-white text-sm font-bold transition-all shadow-md shadow-[#fb8500]/30 cursor-pointer"
                >
                  Accept All
                </button>
              </div>
            </div>
          </div>
        )}
    </div>
  );
}
