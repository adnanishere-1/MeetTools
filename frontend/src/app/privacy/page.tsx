
import type { Metadata } from "next";
import Navbar from "@/components/layout/Navbar";
import Link from "next/link";

import {
  ArrowLeftIcon,
  ShieldCheckIcon,
  UserIcon,
  CookieIcon,
  LockKeyIcon,
  CloudArrowUpIcon,
} from "@phosphor-icons/react/dist/ssr";

export const metadata: Metadata = {
  title: "Privacy Policy | MeetTools",
  description:
    "Learn how MeetTools collects, uses, stores, processes, and protects personal information, account details, uploaded files, and cookie preferences.",
  alternates: {
    canonical: "/privacy",
  },
  robots: {
    index: true,
    follow: true,
  },
};

const privacySections = [
  {
    title: "1. Introduction",
    content: (
      <>
        <p>
          Welcome to MeetTools. We respect your privacy and are committed
          to handling your personal information responsibly. This Privacy
          Policy explains what information may be collected when you
          access our website, create an account, upload files, or use
          our online tools.
        </p>
        <p>
          By using MeetTools, you acknowledge that you have read this
          Privacy Policy. Please do not use the platform if you do not
          agree with the applicable privacy practices described here.
        </p>
      </>
    ),
  },
  {
    title: "2. Information We Collect",
    content: (
      <>
        <p>
          Depending on how you use MeetTools, we may collect or process
          the following categories of information:
        </p>

        <h3 className="font-bold text-[#333333]">
          Account Information
        </h3>
        <ul>
          <li>Name and email address.</li>
          <li>Authentication and account-related information.</li>
          <li>Account preferences and settings.</li>
        </ul>

        <h3 className="font-bold text-[#333333]">
          Uploaded Files and Processing Information
        </h3>
        <ul>
          <li>Images, PDFs, documents, and other files you submit to our tools.</li>
          <li>Selected conversion, resizing, or enhancement settings.</li>
          <li>Processing status, job identifiers, and technical results.</li>
        </ul>

        <h3 className="font-bold text-[#333333]">
          Technical Information
        </h3>
        <ul>
          <li>IP address and browser-related information where collected.</li>
          <li>Device type, operating system, and technical identifiers.</li>
          <li>Website usage, diagnostic, and error information.</li>
        </ul>

        <p>
          The information collected depends on the features you use
          and the technical configuration of our services.
        </p>
      </>
    ),
  },
  {
    title: "3. How We Use Your Information",
    content: (
      <>
        <p>We may use collected information to:</p>
        <ul>
          <li>Create, authenticate, and manage user accounts.</li>
          <li>Provide image resizing and image enhancement services.</li>
          <li>Process supported PDF and document conversions.</li>
          <li>Manage file uploads, processing jobs, and downloads.</li>
          <li>Maintain user preferences and cookie consent choices.</li>
          <li>Monitor service performance and troubleshoot errors.</li>
          <li>Protect the platform against abuse, fraud, and security threats.</li>
          <li>Improve existing tools and develop new features.</li>
          <li>Respond to support requests and important service communications.</li>
        </ul>
      </>
    ),
  },
  {
    title: "4. Uploaded Files and Document Processing",
    content: (
      <>
        <p>
          MeetTools allows users to upload files for image processing,
          document conversion, and other available operations.
          Your files are processed to provide the functionality
          you request.
        </p>
        <p>
          Depending on the tool, files may be temporarily transferred
          to or stored with infrastructure and processing providers
          involved in delivering the service.
        </p>
        <p>
          You retain ownership of your uploaded files. You are
          responsible for ensuring that you have the necessary
          rights and permissions to upload and process them.
        </p>
        <p>
          We aim to delete temporary uploaded files and processing
          data according to the retention periods applicable to
          each service. Some records may be retained for security,
          legal, or operational purposes where permitted by law.
        </p>
        <p>
          Please avoid uploading sensitive personal information
          unless you understand and accept the risks associated
          with processing that information online.
        </p>
      </>
    ),
  },
  {
    title: "5. Account Information and User Dashboard",
    content: (
      <>
        <p>
          Registered users may access account-related features,
          including their dashboard and available processing history.
          We use account information to authenticate users and provide
          these features.
        </p>
        <p>
          You are responsible for keeping your login credentials
          confidential and notifying us if you suspect unauthorized
          access to your account.
        </p>
        <p>
          Available account features and stored records may change
          as MeetTools develops.
        </p>
      </>
    ),
  },
  {
    title: "6. Cookies and Similar Technologies",
    content: (
      <>
        <p>
          MeetTools may use cookies and similar technologies to
          maintain essential website functionality, remember
          preferences, and support optional analytics or marketing
          activities where enabled.
        </p>
        <p>
          Essential technologies may support authentication,
          security, and basic website operations. Optional
          technologies should only be activated according to
          your consent choices and applicable legal requirements.
        </p>
        <p>
          You can manage your available cookie preferences through
          our cookie consent controls.
        </p>
        <Link
          href="/cookie-policy"
          className="inline-flex font-bold text-[#e87500] hover:underline"
        >
          Read our Cookie Policy
        </Link>
      </>
    ),
  },
  {
    title: "7. Third-Party Service Providers",
    content: (
      <>
        <p>
          We may use third-party providers to operate, maintain,
          secure, and improve MeetTools. Depending on the services
          enabled, these providers may support:
        </p>
        <ul>
          <li>Website hosting and cloud infrastructure.</li>
          <li>File storage, uploads, and processing.</li>
          <li>Authentication and account management.</li>
          <li>Database and background processing services.</li>
          <li>Website analytics and performance monitoring.</li>
        </ul>
        <p>
          These providers may process information on our behalf
          to deliver their services. Their handling of information
          is also subject to their own applicable privacy and
          security policies.
        </p>
        <p>
          We do not authorize service providers acting on our
          behalf to use personal information for purposes
          unrelated to the services they provide to us.
        </p>
      </>
    ),
  },
  {
    title: "8. Data Security",
    content: (
      <>
        <p>
          We use reasonable technical and organizational measures
          designed to protect information against unauthorized
          access, alteration, disclosure, or destruction.
        </p>
        <p>
          These measures may include access controls, secure
          communication, authentication protections, and
          infrastructure security practices.
        </p>
        <p>
          However, no internet transmission or electronic
          storage system can be guaranteed to be completely
          secure. We cannot promise absolute security.
        </p>
      </>
    ),
  },
  {
    title: "9. Data Retention and Deletion",
    content: (
      <>
        <p>
          We retain personal information only for as long as
          reasonably necessary for the purposes described in
          this policy, subject to applicable legal requirements.
        </p>
        <p>
          Uploaded files, temporary processing data, account
          records, and operational logs may have different
          retention periods depending on their purpose and
          the service involved.
        </p>
        <p>
          Where available, users may delete their accounts or
          manage saved content through their account settings.
          Certain records may need to be retained for security,
          legal, or legitimate operational reasons.
        </p>
      </>
    ),
  },
  {
    title: "10. Your Privacy Rights",
    content: (
      <>
        <p>
          Depending on your location and applicable law, you may
          have rights concerning your personal information,
          including the right to:
        </p>
        <ul>
          <li>Request access to personal information we hold about you.</li>
          <li>Request correction of inaccurate information.</li>
          <li>Request deletion of personal information where applicable.</li>
          <li>Withdraw consent for optional data processing where consent is the legal basis.</li>
          <li>Object to or restrict certain processing activities where applicable.</li>
          <li>Request a copy of certain information where legally available.</li>
        </ul>
        <p>
          These rights may be subject to legal limitations and
          verification requirements.
        </p>
      </>
    ),
  },
  {
    title: "11. Children's Privacy",
    content: (
      <p>
        MeetTools is not intentionally designed to collect
        personal information from children in violation of
        applicable laws. If you believe a child has provided
        personal information to us without appropriate
        authorization, please contact us so that we can
        review the matter.
      </p>
    ),
  },
  {
    title: "12. International Data Processing",
    content: (
      <p>
        Depending on the infrastructure and third-party
        providers used to operate MeetTools, information
        may be processed or stored in countries other than
        your country of residence. Where required, appropriate
        safeguards will be considered for international
        transfers of personal information.
      </p>
    ),
  },
  {
    title: "13. Changes to This Privacy Policy",
    content: (
      <p>
        We may update this Privacy Policy to reflect changes
        to our tools, services, technology, or legal
        requirements. Updated versions will be published
        on this page with a revised update date. We encourage
        you to review this policy periodically.
      </p>
    ),
  },
  {
    title: "14. Contact Us",
    content: (
      <>
        <p>
          If you have questions, concerns, or requests relating
          to this Privacy Policy or your personal information,
          please contact the MeetTools team through the
          contact information provided on our website.
        </p>
        <Link
          href="/"
          className="inline-flex font-bold text-[#e87500] hover:underline"
        >
          Visit MeetTools
        </Link>
      </>
    ),
  },
];

export default function PrivacyPage() {
  return (
    <div className="min-h-screen flex flex-col bg-[#fff3ec] text-[#121212] font-sans">
      <Navbar />

      <main className="flex-1 max-w-5xl mx-auto px-6 py-12 w-full">

        {/* Back to Signup */}
        <Link
          href="/signup"
          className="inline-flex items-center gap-2 text-xs font-bold text-[#555555] hover:text-[#fb8500] transition-colors mb-6"
        >
          <ArrowLeftIcon size={16} />
          Back to Sign Up
        </Link>

        {/* Privacy Policy Card */}
        <div className="bg-white rounded-3xl p-8 md:p-12 border border-[#fb8500]/20 shadow-xl shadow-[#fb8500]/5">

          {/* Header */}
          <div className="flex items-center gap-3 mb-6">
            <div className="p-3 bg-[#fb8500]/10 text-[#fb8500] rounded-2xl border border-[#fb8500]/20">
              <ShieldCheckIcon size={28} weight="duotone" />
            </div>

            <div>
              <h1 className="text-3xl md:text-4xl font-black text-[#121212]">
                Privacy Policy
              </h1>

              <p className="text-xs text-[#777777] mt-1">
                MeetTools - Privacy and Data Protection
              </p>

              <p className="text-xs text-[#777777] mt-1">
                Last updated: November 28, 2026
              </p>
            </div>
          </div>

          {/* Introduction */}
          <div className="bg-[#fff7f2] border border-[#fb8500]/10 rounded-2xl p-5 mb-8">
            <p className="text-sm text-[#555555] leading-7">
              Your privacy matters to us. This policy explains
              how MeetTools collects, uses, stores, and protects
              information when you visit our website, create an
              account, upload files, or use our online utilities.
              We aim to handle information responsibly and
              transparently.
            </p>
          </div>

          {/* Quick Overview */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-8">
            <div className="rounded-2xl border border-[#fb8500]/15 p-5">
              <UserIcon
                size={25}
                className="text-[#fb8500] mb-3"
                weight="duotone"
              />
              <h2 className="font-bold text-sm mb-1">
                Account Information
              </h2>
              <p className="text-xs text-[#777777] leading-5">
                Information used to manage your account and
                provide available user features.
              </p>
            </div>

            <div className="rounded-2xl border border-[#fb8500]/15 p-5">
              <CloudArrowUpIcon
                size={25}
                className="text-[#fb8500] mb-3"
                weight="duotone"
              />
              <h2 className="font-bold text-sm mb-1">
                Uploaded Files
              </h2>
              <p className="text-xs text-[#777777] leading-5">
                Files submitted for image processing and
                document conversion.
              </p>
            </div>

            <div className="rounded-2xl border border-[#fb8500]/15 p-5">
              <CookieIcon
                size={25}
                className="text-[#fb8500] mb-3"
                weight="duotone"
              />
              <h2 className="font-bold text-sm mb-1">
                Cookie Preferences
              </h2>
              <p className="text-xs text-[#777777] leading-5">
                Essential technologies and optional cookie
                preferences where enabled.
              </p>
            </div>

            <div className="rounded-2xl border border-[#fb8500]/15 p-5">
              <LockKeyIcon
                size={25}
                className="text-[#fb8500] mb-3"
                weight="duotone"
              />
              <h2 className="font-bold text-sm mb-1">
                Security
              </h2>
              <p className="text-xs text-[#777777] leading-5">
                Reasonable measures designed to protect
                information and platform access.
              </p>
            </div>
          </div>

          {/* Detailed Sections */}
          <div className="space-y-7 border-t border-[#fb8500]/10 pt-7">
            {privacySections.map((section) => (
              <section
                key={section.title}
                className="scroll-mt-8"
              >
                <h2 className="text-lg font-bold text-[#121212] mb-3">
                  {section.title}
                </h2>

                <div className="space-y-3 text-sm text-[#444444] leading-7 [&_ul]:list-disc [&_ul]:pl-5 [&_ul]:space-y-2 [&_li]:pl-1">
                  {section.content}
                </div>
              </section>
            ))}
          </div>

          {/* Related Policies */}
          <div className="mt-10 pt-7 border-t border-[#fb8500]/10">
            <h2 className="text-lg font-bold text-[#121212] mb-3">
              Related Policies
            </h2>

            <p className="text-sm text-[#555555] leading-6 mb-4">
              You can review our other website policies to
              understand the rules and cookie practices
              applicable to MeetTools.
            </p>

            <div className="flex flex-wrap gap-3">
              <Link
                href="/terms"
                className="px-4 py-2.5 rounded-xl bg-[#fff3ec] border border-[#fb8500]/20 text-[#e87500] text-xs font-bold hover:bg-[#fb8500] hover:text-white transition-colors"
              >
                Terms & Conditions
              </Link>

              <Link
                href="/cookie-policy"
                className="px-4 py-2.5 rounded-xl bg-[#fff3ec] border border-[#fb8500]/20 text-[#e87500] text-xs font-bold hover:bg-[#fb8500] hover:text-white transition-colors"
              >
                Cookie Policy
              </Link>
            </div>
          </div>

          {/* Closing Note */}
          <div className="mt-8 bg-[#fff7f2] border border-[#fb8500]/10 rounded-2xl p-5">
            <div className="flex items-start gap-3">
              <ShieldCheckIcon
                size={25}
                className="text-[#fb8500] shrink-0"
                weight="duotone"
              />

              <div>
                <h2 className="font-bold text-sm mb-1">
                  Your Privacy Is Important
                </h2>

                <p className="text-xs text-[#666666] leading-6">
                  We encourage you to review this policy
                  periodically so you understand how information
                  is handled when using MeetTools.
                </p>
              </div>
            </div>
          </div>

        </div>
      </main>
    </div>
  );
}
