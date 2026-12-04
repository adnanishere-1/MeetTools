
"use client";

import Link from "next/link";
import {
  FacebookLogoIcon,
  TiktokLogoIcon,
  RedditLogoIcon,
  HeartIcon,
  EnvelopeSimpleIcon,
} from "@phosphor-icons/react/dist/ssr";

export default function Footer() {
  return (
    <footer className="bg-white border-t border-[#fb8500]/20 text-[#121212] font-sans">
      <div className="max-w-7xl mx-auto px-6 py-10">

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-8 pb-8 border-b border-[#fb8500]/10">

          {/* Brand Overview */}
          <div className="lg:col-span-2 space-y-3">
            <Link href="/" className="inline-flex items-center gap-2.5">
              <div className="w-10 h-10 bg-[#fb8500] text-white rounded-xl shadow-md flex items-center justify-center">
                <span className="text-lg font-black tracking-tighter">
                  MT
                </span>
              </div>

              <span className="text-xl font-black tracking-tight text-[#121212]">
                Meet<span className="text-[#fb8500]">Tools</span>
              </span>
            </Link>

            <p className="text-xs text-[#555555] leading-relaxed max-w-sm">
              MeetTools makes everyday digital tasks easier with free online
              tools for image processing and document conversion.
            </p>
          </div>

          {/* Legal Links */}
          <div>
            <p className="text-xs font-bold text-[#121212] uppercase tracking-wider mb-3">
              Legal
            </p>

            <ul className="space-y-2 text-xs font-semibold text-[#555555]">
              <li>
                <Link
                  href="/terms"
                  className="hover:text-[#fb8500] transition-colors"
                >
                  Terms of Service
                </Link>
              </li>

              <li>
                <Link
                  href="/privacy"
                  className="hover:text-[#fb8500] transition-colors"
                >
                  Privacy Policy
                </Link>
              </li>

              <li>
                <Link
                  href="/cookie-policy"
                  className="hover:text-[#fb8500] transition-colors"
                >
                  Cookie Policy
                </Link>
              </li>
            </ul>
          </div>

          {/* Contact Information */}
          <div>
            <p className="text-xs font-bold text-[#121212] uppercase tracking-wider mb-3">
              Contact Us
            </p>

            <a
              href="mailto:meettoolsonline@mail.com"
              className="inline-flex items-center gap-2 text-xs font-semibold text-[#555555] hover:text-[#fb8500] transition-colors break-all"
            >
              <EnvelopeSimpleIcon
                size={17}
                className="text-[#fb8500] shrink-0"
              />
              meettoolsonline@gmail.com
            </a>

            <p className="text-[11px] text-[#777777] leading-relaxed mt-3">
              Have a question or need help? Get in touch with our team.
            </p>
          </div>

          {/* Social Media */}
          <div>
            <p className="text-xs font-bold text-[#121212] uppercase tracking-wider mb-3">
              Follow Us
            </p>

            <div className="flex items-center gap-2.5 mb-3">
              <a
                href="https://ln.run/RVUOc"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Facebook"
                className="p-2 bg-[#fff3ec] border border-[#fb8500]/20 rounded-xl text-[#fb8500] hover:bg-[#fb8500] hover:text-white transition-all"
              >
                <FacebookLogoIcon size={18} aria-hidden="true" />
              </a>

              <a
                href="https://www.tiktok.com/@meettoolsonline"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="TikTok"
                className="p-2 bg-[#fff3ec] border border-[#fb8500]/20 rounded-xl text-[#fb8500] hover:bg-[#fb8500] hover:text-white transition-all"
              >
                <TiktokLogoIcon size={18} aria-hidden="true" />
              </a>

              <a
                href="https://ln.run/-MWAT"
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Reddit"
                className="p-2 bg-[#fff3ec] border border-[#fb8500]/20 rounded-xl text-[#fb8500] hover:bg-[#fb8500] hover:text-white transition-all"
              >
                <RedditLogoIcon size={18} aria-hidden="true" />
              </a>
            </div>

            <p className="text-[11px] text-[#777777] leading-relaxed">
              Stay connected with MeetTools.
            </p>
          </div>

        </div>

        {/* Bottom Bar */}
        <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs font-semibold text-[#777777]">
          <p>
            © {new Date().getFullYear()} MeetTools. All rights reserved.
          </p>

          <div className="flex items-center gap-1">
            <span>Built with</span>
            <HeartIcon
              size={13}
              weight="fill"
              className="text-[#fb8500]"
            />
            <span>by MeetTools Team</span>
          </div>
        </div>

      </div>
    </footer>
  );
}
