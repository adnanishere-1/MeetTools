
import type { Metadata } from "next";
import Navbar from "@/components/layout/Navbar";
import Link from "next/link";

import {
  ArrowLeftIcon,
  FileTextIcon,
  ShieldCheckIcon,
  GearIcon,
} from "@phosphor-icons/react/dist/ssr";

export const metadata: Metadata = {
  title: "Terms & Conditions | MeetTools",
  description:
    "Read the MeetTools Terms and Conditions covering online image tools, document converters, user accounts, uploaded files, acceptable use, privacy, and service limitations.",
  alternates: {
    canonical: "/terms",
  },
  robots: {
    index: true,
    follow: true,
  },
};

const sections = [
  {
    title: "1. Acceptance of These Terms",
    content: (
      <p>
        By accessing or using MeetTools, you agree to these Terms &
        Conditions and any applicable policies referenced on our website.
        If you do not agree with these terms, please do not use our
        services.
      </p>
    ),
  },
  {
    title: "2. About MeetTools",
    content: (
      <p>
        MeetTools is an online platform that provides digital utilities
        for image processing, document conversion, file management, and
        related tasks. Our tools are designed to make common digital
        workflows simpler and more accessible through a web browser.
        Features and supported formats may vary between individual tools.
      </p>
    ),
  },
  {
    title: "3. Tools and Services",
    content: (
      <>
        <p>
          MeetTools provides online utilities for working with images,
          PDFs, and documents. Depending on the services available on
          the platform, users may be able to resize images, enhance
          images, convert documents, and perform other file-related tasks.
        </p>
        <p>
          Individual tools may have different file size limits, supported
          formats, processing requirements, and usage restrictions.
          Please review the relevant tool page for its specific
          requirements.
        </p>
        <p>
          We may add, update, modify, suspend, or discontinue tools
          and features as the platform develops.
        </p>
      </>
    ),
  },
  {
    title: "4. User Accounts and Responsibilities",
    content: (
      <>
        <p>
          Some MeetTools features may require you to create an account.
          You agree to provide accurate information and keep your account
          credentials secure.
        </p>
        <p>
          You are responsible for activity carried out through your
          account. Please notify us if you believe your account has been
          accessed without your permission.
        </p>
        <p>
          We may restrict or suspend access where we reasonably believe
          an account is being used in violation of these terms or poses
          a security risk.
        </p>
      </>
    ),
  },
  {
    title: "5. Uploaded Files and User Content",
    content: (
      <>
        <p>
          You retain ownership of files and content that you upload to
          MeetTools. You are responsible for ensuring that you have the
          necessary rights and permissions to upload, process, convert,
          or otherwise use that content.
        </p>
        <p>
          By uploading a file, you authorize MeetTools to process it
          as necessary to provide the tool or service you requested,
          including temporary storage and technical handling by
          service providers involved in delivering that functionality.
        </p>
        <p>
          You must not upload files that contain illegal content,
          malicious software, or material that violates another
          person&apos;s rights.
        </p>
        <p>
          File retention and deletion periods may vary by service.
          Please check our Privacy Policy for details about how
          uploaded files are handled.
        </p>
      </>
    ),
  },
  {
    title: "6. Acceptable Use",
    content: (
      <>
        <p>You agree not to use MeetTools to:</p>
        <ul>
          <li>Violate any applicable law or regulation.</li>
          <li>Upload or distribute malware, viruses, or harmful files.</li>
          <li>Infringe copyrights, trademarks, or other intellectual property rights.</li>
          <li>Process content that you do not have permission to use.</li>
          <li>Attempt to gain unauthorized access to accounts, systems, or infrastructure.</li>
          <li>Abuse, overload, disrupt, or interfere with our services.</li>
          <li>Bypass usage limits, security controls, or technical restrictions.</li>
          <li>Use automated methods to abuse or exploit the platform.</li>
        </ul>
      </>
    ),
  },
  {
    title: "7. Processing Results and Accuracy",
    content: (
      <>
        <p>
          Conversion, resizing, enhancement, and other processing results
          may vary depending on the original file, its quality, format,
          structure, and the selected settings.
        </p>
        <p>
          We do not guarantee that every file will be processed
          successfully or that the output will preserve every element
          of the original file exactly.
        </p>
        <p>
          You are responsible for reviewing downloaded files and
          confirming that the results meet your requirements before
          relying on them.
        </p>
      </>
    ),
  },
  {
    title: "8. Intellectual Property",
    content: (
      <p>
        The MeetTools website, branding, logos, interface, original
        software, and website content are protected by applicable
        intellectual property laws. You may not copy, reproduce,
        redistribute, or commercially exploit our website materials
        without permission, except where permitted by law.
      </p>
    ),
  },
  {
    title: "9. Third-Party Services",
    content: (
      <p>
        MeetTools may rely on third-party infrastructure and service
        providers for hosting, file processing, storage, authentication,
        or other technical functions. Your use of certain features may
        also be subject to applicable third-party terms and policies.
        We are not responsible for services or websites that we do not
        control.
      </p>
    ),
  },
  {
    title: "10. Privacy and Cookies",
    content: (
      <>
        <p>
          Our collection and handling of personal information are
          described in our Privacy Policy. MeetTools may use essential
          cookies or similar technologies required for basic website
          functionality, such as account sessions and security.
        </p>
        <p>
          Where a cookie consent option is provided, you can accept
          or reject optional cookies using the available consent
          controls.
        </p>
        <div className="flex flex-wrap gap-4 pt-2">
          <Link
            href="/privacy"
            className="font-bold text-[#e87500] hover:underline"
          >
            Privacy Policy
          </Link>
          <Link
            href="/cookie-policy"
            className="font-bold text-[#e87500] hover:underline"
          >
            Cookie Policy
          </Link>
        </div>
      </>
    ),
  },
  {
    title: "11. Service Availability and Changes",
    content: (
      <p>
        We aim to keep MeetTools accessible and functional, but we do
        not guarantee uninterrupted, error-free, or continuous
        availability. Maintenance, technical issues, updates, or
        circumstances outside our reasonable control may temporarily
        affect the platform.
      </p>
    ),
  },
  {
    title: "12. Disclaimer of Warranties",
    content: (
      <p>
        MeetTools is provided on an &quot;as is&quot; and &quot;as available&quot; basis
        to the extent permitted by applicable law. We make no
        guarantees that the services will meet every user&apos;s
        requirements, operate without errors, or produce specific
        processing results.
      </p>
    ),
  },
  {
    title: "13. Limitation of Liability",
    content: (
      <p>
        To the maximum extent permitted by applicable law, MeetTools
        and its operators will not be liable for indirect, incidental,
        special, or consequential losses arising from the use of, or
        inability to use, the platform. Nothing in these terms excludes
        liability that cannot legally be excluded.
      </p>
    ),
  },
  {
    title: "14. Changes to These Terms",
    content: (
      <p>
        We may revise these Terms & Conditions as our services,
        features, or legal requirements change. Updated terms will
        be published on this page. Your continued use of MeetTools
        after changes take effect means you accept the revised
        terms, to the extent permitted by applicable law.
      </p>
    ),
  },
];

export default function TermsPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[#fff3ec] text-[#121212] font-sans">
      <Navbar />

      <main className="flex-1 max-w-5xl mx-auto px-6 py-12 w-full">
        <Link
          href="/signup"
          className="inline-flex items-center gap-2 text-xs font-bold text-[#555555] hover:text-[#fb8500] transition-colors mb-6"
        >
          <ArrowLeftIcon size={16} />
          Back to Sign Up
        </Link>

        <div className="bg-white rounded-3xl p-8 md:p-12 border border-[#fb8500]/20 shadow-xl shadow-[#fb8500]/5">
          {/* Header */}
          <div className="flex items-center gap-3 mb-6">
            <div className="p-3 bg-[#fb8500]/10 text-[#fb8500] rounded-2xl border border-[#fb8500]/20">
              <FileTextIcon size={28} weight="duotone" />
            </div>

            <div>
              <h1 className="text-3xl md:text-4xl font-black text-[#121212]">
                Terms & Conditions
              </h1>

              <p className="text-xs text-[#777777] mt-1">
                MeetTools - Terms of Use
              </p>

              <p className="text-xs text-[#777777] mt-1">
                Last updated: November 28, 2026
              </p>
            </div>
          </div>

          <div className="border-t border-[#fb8500]/10 pt-7 space-y-8">
            {/* Introduction */}
            <div className="bg-[#fff7f2] rounded-2xl p-5 border border-[#fb8500]/10">
              <p className="text-sm text-[#555555] leading-7">
                Welcome to MeetTools. These Terms & Conditions explain
                the rules and responsibilities that apply when you
                access our website, create an account, upload files,
                or use our online tools. Please read them carefully
                before using the platform.
              </p>
            </div>

            {/* Services Overview */}
            <section>
              <div className="flex items-center gap-3 mb-4">
                <div className="p-2.5 rounded-xl bg-[#fb8500]/10 text-[#fb8500]">
                  <GearIcon size={23} weight="duotone" />
                </div>

                <div>
                  <h2 className="text-xl font-black">
                    Our Services
                  </h2>
                  <p className="text-xs text-[#777777] mt-1">
                    Online tools for everyday file tasks
                  </p>
                </div>
              </div>

              <p className="text-sm text-[#555555] leading-7">
                MeetTools offers browser-based utilities for image
                resizing, image enhancement, PDF conversion, document
                conversion, and other file-related tasks. Our services
                are designed to make common digital workflows easier.
                Available features, supported formats, and technical
                requirements may vary.
              </p>
            </section>

            {/* Terms Sections */}
            {sections.map((section) => (
              <section
                key={section.title}
                className="border-t border-[#fb8500]/10 pt-6"
              >
                <h2 className="text-lg font-bold text-[#121212] mb-3">
                  {section.title}
                </h2>

                <div className="text-sm text-[#444444] leading-7 space-y-3 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-2">
                  {section.content}
                </div>
              </section>
            ))}

            {/* User Responsibilities */}
            <div className="bg-[#fff7f2] border border-[#fb8500]/15 rounded-2xl p-6">
              <div className="flex items-start gap-3">
                <ShieldCheckIcon
                  size={26}
                  weight="duotone"
                  className="text-[#fb8500] shrink-0"
                />

                <div>
                  <h2 className="font-black text-base mb-2">
                    Use MeetTools Responsibly
                  </h2>

                  <p className="text-sm text-[#666666] leading-6">
                    Always ensure that you have permission to upload
                    and process your files. Review your converted or
                    enhanced results before using them for important
                    purposes.
                  </p>
                </div>
              </div>
            </div>

            {/* Related Policies */}
            <section className="border-t border-[#fb8500]/10 pt-6">
              <h2 className="text-lg font-bold mb-3">
                Related Policies
              </h2>

              <p className="text-sm text-[#555555] leading-6 mb-4">
                These policies provide additional information about
                your use of MeetTools.
              </p>

              <div className="flex flex-wrap gap-3">
                <Link
                  href="/privacy"
                  className="px-4 py-2.5 rounded-xl bg-[#fff3ec] border border-[#fb8500]/20 text-[#e87500] text-xs font-bold hover:bg-[#fb8500] hover:text-white transition-colors"
                >
                  Privacy Policy
                </Link>

                <Link
                  href="/cookie-policy"
                  className="px-4 py-2.5 rounded-xl bg-[#fff3ec] border border-[#fb8500]/20 text-[#e87500] text-xs font-bold hover:bg-[#fb8500] hover:text-white transition-colors"
                >
                  Cookie Policy
                </Link>
              </div>
            </section>

            {/* Final Notice */}
            <div className="border-t border-[#fb8500]/10 pt-6">
              <p className="text-xs text-[#888888] leading-6">
                By continuing to use MeetTools, you acknowledge that
                you have read these Terms & Conditions. Please review
                this page periodically for updates.
              </p>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
