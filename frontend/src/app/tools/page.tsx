
"use client";

import React from "react";
import Navbar from "@/components/layout/Navbar";
import Link from "next/link";

import {
  FilePdfIcon,
  FileArchiveIcon,
  ImagesIcon,
  CropIcon as CropToolIcon,
  PaintBrushIcon,
  ArrowsClockwiseIcon,
  FileMinusIcon,
  FilePlusIcon,
  MagicWandIcon,
  ShieldCheckIcon,
  LightningIcon,
  SparkleIcon,
  ArrowRightIcon,
  FileDocIcon,
  FileXlsIcon,
  FilePptIcon,
  FileHtmlIcon,
} from "@phosphor-icons/react/dist/ssr";

// =====================================
// Tools Configuration
// =====================================

const toolsSections = [
  {
    sectionTitle: "PDF & Document Tools",
    sectionIcon: FilePdfIcon,
    tools: [
      {
        name: "PDF to Word Converter",
        description:
          "Convert PDF documents into editable Word files.",
        icon: FileDocIcon,
        badge: "In Development",
        href: "/tools/pdf-word",
        isLive: false,
      },
      {
        name: "Word to PDF Converter",
        description:
          "Convert Word documents into PDF files.",
        icon: FileDocIcon,
        badge: "Available Now",
        href: "/tools/word-pdf",
        isLive: true,
      },
      {
        name: "PDF to Excel Converter",
        description:
          "Convert PDF documents into editable Excel spreadsheets.",
        icon: FileXlsIcon,
        badge: "Available Now",
        href: "/tools/pdf-excel",
        isLive: true,
      },
      {
        name: "Excel to PDF Converter",
        description:
          "Convert Excel spreadsheets into PDF documents.",
        icon: FileXlsIcon,
        badge: "Available Now",
        href: "/tools/excel-pdf",
        isLive: true,
      },
      {
        name: "PDF to PowerPoint Converter",
        description:
          "Convert PDF documents into editable PowerPoint presentations.",
        icon: FilePptIcon,
        badge: "In Development",
        href: "/tools/pdf-powerpoint",
        isLive: false,
      },
      {
        name: "PowerPoint to PDF Converter",
        description:
          "Convert PowerPoint presentations into PDF documents.",
        icon: FilePptIcon,
        badge: "In Development",
        href: "/tools/powerpoint-pdf",
        isLive: false,
      },
      {
        name: "JPG to PDF Converter",
        description:
          "Convert JPG images into PDF documents.",
        icon: ImagesIcon,
        badge: "Available Now",
        href: "/tools/jpg-pdf",
        isLive: true,
      },
      {
        name: "PDF to JPG Converter",
        description:
          "Convert PDF pages into JPG images.",
        icon: ImagesIcon,
        badge: "Available Now",
        href: "/tools/pdf-jpg",
        isLive: true,
      },
      {
        name: "PDF to PNG Converter",
        description:
          "Convert PDF pages into PNG images.",
        icon: ImagesIcon,
        badge: "Available Now",
        href: "/tools/pdf-png",
        isLive: true,
      },
      {
        name: "HTML to PDF Converter",
        description:
          "Convert HTML documents into PDF files.",
        icon: FileHtmlIcon,
        badge: "In Development",
        href: "/tools/html-pdf",
        isLive: false,
      },
      {
        name: "PDF Merge",
        description:
          "Combine multiple PDF files into one single document.",
        icon: FilePlusIcon,
        badge: "Coming Soon",
        href: "#",
        isLive: false,
      },
      {
        name: "PDF Split",
        description:
          "Extract specific pages or split a PDF by page ranges.",
        icon: FileMinusIcon,
        badge: "Coming Soon",
        href: "#",
        isLive: false,
      },
      {
        name: "PDF Compress",
        description:
          "Shrink large PDF file sizes without losing readability.",
        icon: FileArchiveIcon,
        badge: "Coming Soon",
        href: "#",
        isLive: false,
      },
    ],
  },

  {
    sectionTitle: "Image Tools",
    sectionIcon: ImagesIcon,
    tools: [
      {
        name: "Image Resize",
        description:
          "Resize dimensions, convert formats, and compress images instantly.",
        icon: CropToolIcon,
        badge: "Available Now",
        href: "/tools/resize",
        isLive: true,
      },
      {
        name: "Image Enhancer",
        description:
          "Upscale and enhance image quality with advanced background processing.",
        icon: MagicWandIcon,
        badge: "Available Now",
        href: "/tools/enhance",
        isLive: true,
      },
      {
        name: "Image Compressor",
        description:
          "Reduce image file size without compromising visual quality.",
        icon: LightningIcon,
        badge: "Coming Soon",
        href: "#",
        isLive: false,
      },
      {
        name: "Background Remover",
        description:
          "Remove image backgrounds automatically in seconds.",
        icon: PaintBrushIcon,
        badge: "Coming Soon",
        href: "#",
        isLive: false,
      },
    ],
  },

  {
    sectionTitle: "Compression & Archive",
    sectionIcon: FileArchiveIcon,
    tools: [
      {
        name: "Bulk ZIP Compressor",
        description:
          "Compress multiple media files into a single ZIP archive.",
        icon: FileArchiveIcon,
        badge: "Coming Soon",
        href: "#",
        isLive: false,
      },
      {
        name: "Batch Format Converter",
        description:
          "Convert dozens of files from one format to another at once.",
        icon: ArrowsClockwiseIcon,
        badge: "Coming Soon",
        href: "#",
        isLive: false,
      },
      {
        name: "Document Optimizer",
        description:
          "Optimize heavy documents for web uploads and email sharing.",
        icon: ShieldCheckIcon,
        badge: "Coming Soon",
        href: "#",
        isLive: false,
      },
      {
        name: "Video Compressor",
        description:
          "Lightweight video compression online with custom settings.",
        icon: SparkleIcon,
        badge: "Coming Soon",
        href: "#",
        isLive: false,
      },
    ],
  },
];

// =====================================
// Tools Page
// =====================================

export default function ToolsPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[#fff7f2] text-[#171717] font-sans">
      <Navbar />

      <main className="flex-1 max-w-7xl mx-auto px-5 sm:px-6 py-12 md:py-16 w-full space-y-14">

        {/* Header */}
        <div className="text-center space-y-4 max-w-3xl mx-auto">
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#fb8500]/10 border border-[#fb8500]/20 text-[#e87500] text-xs font-bold tracking-wide">
            <SparkleIcon size={15} weight="fill" />
            ALL YOUR TOOLS IN ONE PLACE
          </div>

          <h1 className="text-3xl sm:text-4xl md:text-5xl font-black text-[#171717] tracking-tight">
            Explore All{" "}
            <span className="text-[#fb8500]">MeetTools</span>{" "}
            Utilities
          </h1>

          <p className="text-sm md:text-base text-[#666666] leading-relaxed max-w-2xl mx-auto">
            Powerful tools to resize images, enhance quality,
            convert documents and manage files. Simple,
            fast and easy to use.
          </p>
        </div>

        {/* Tools Sections */}
        {toolsSections.map((section) => {
          const SectionIcon = section.sectionIcon;

          return (
            <section
              key={section.sectionTitle}
              className="space-y-6"
            >
              {/* Section Heading */}
              <div className="flex items-center justify-between gap-4 border-b border-[#fb8500]/20 pb-4">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 flex items-center justify-center bg-[#fb8500]/10 text-[#fb8500] rounded-2xl">
                    <SectionIcon
                      size={23}
                      weight="duotone"
                    />
                  </div>

                  <div>
                    <h2 className="text-lg md:text-xl font-black text-[#171717] tracking-wide">
                      {section.sectionTitle}
                    </h2>
                    <p className="text-xs text-[#888888] mt-0.5">
                      Explore our collection of tools
                    </p>
                  </div>
                </div>

                <span className="text-xs font-semibold text-[#999999]">
                  {section.tools.filter((tool) => tool.isLive).length} Available
                </span>
              </div>

              {/* Cards Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                {section.tools.map((tool) => {
                  const ToolIcon = tool.icon;

                  const cardContent = (
                    <>
                      {/* Card Top */}
                      <div className="flex items-start justify-between gap-3">
                        <div
                          className={`w-14 h-14 flex items-center justify-center rounded-2xl transition-all duration-300 ${
                            tool.isLive
                              ? "bg-[#fb8500]/10 text-[#fb8500] group-hover:bg-[#fb8500] group-hover:text-white"
                              : "bg-gray-100 text-gray-500 group-hover:bg-gray-200"
                          }`}
                        >
                          <ToolIcon
                            size={30}
                            weight="duotone"
                          />
                        </div>

                        <span
                          className={`text-[10px] font-extrabold px-3 py-1.5 rounded-full uppercase tracking-wider whitespace-nowrap ${
                            tool.isLive
                              ? "bg-green-50 text-green-700 border border-green-200"
                              : "bg-orange-50 text-orange-700 border border-orange-200"
                          }`}
                        >
                          {tool.badge}
                        </span>
                      </div>

                      {/* Card Details */}
                      <div className="mt-6 space-y-2 flex-1">
                        <h3 className="text-base font-extrabold text-[#202020] group-hover:text-[#e87500] transition-colors">
                          {tool.name}
                        </h3>

                        <p className="text-xs text-[#777777] leading-relaxed">
                          {tool.description}
                        </p>
                      </div>

                      {/* Card Footer */}
                      <div className="mt-6 pt-4 border-t border-gray-100 flex items-center justify-between">
                        <span
                          className={`text-xs font-bold ${
                            tool.isLive
                              ? "text-[#e87500]"
                              : "text-gray-400"
                          }`}
                        >
                          {tool.isLive
                            ? "Launch Tool"
                            : "In Development"}
                        </span>

                        <div
                          className={`w-8 h-8 rounded-full flex items-center justify-center transition-all duration-300 ${
                            tool.isLive
                              ? "bg-[#fb8500]/10 text-[#fb8500] group-hover:bg-[#fb8500] group-hover:text-white group-hover:translate-x-1"
                              : "bg-gray-100 text-gray-400"
                          }`}
                        >
                          <ArrowRightIcon size={16} weight="bold" />
                        </div>
                      </div>
                    </>
                  );

                  const cardClassName = `group relative min-h-[245px] p-6 bg-white rounded-3xl border transition-all duration-300 flex flex-col overflow-hidden ${
                    tool.isLive
                      ? "border-[#e9e3df] hover:border-[#fb8500]/60 hover:-translate-y-1.5 hover:shadow-xl hover:shadow-[#fb8500]/10 cursor-pointer"
                      : "border-gray-100 opacity-80 hover:opacity-100"
                  }`;

                  return tool.isLive ? (
                    <Link
                      key={tool.name}
                      href={tool.href}
                      className={cardClassName}
                    >
                      <div className="absolute top-0 left-0 w-full h-1 bg-[#fb8500] scale-x-0 group-hover:scale-x-100 origin-left transition-transform duration-300" />
                      {cardContent}
                    </Link>
                  ) : (
                    <div
                      key={tool.name}
                      className={cardClassName}
                    >
                      {cardContent}
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}

        {/* Bottom Information */}
        <div className="text-center pt-4">
          <p className="text-xs text-[#999999]">
            More powerful tools are coming to MeetTools soon.
          </p>
        </div>
      </main>
    </div>
  );
}
