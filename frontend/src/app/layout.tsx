
import type { Metadata } from "next";
import Script from "next/script";
import "./globals.css";

import Footer from "@/components/layout/Footer";
import { AuthProvider } from "@/context/AuthContext";
import { Toaster } from "sonner";

export const metadata: Metadata = {
  metadataBase: new URL("https://www.meetools.online"),

  title: {
    default: "Free Online Image & PDF Tools | MeetTools",
    template: "%s | MeetTools",
  },

  description:
    "MeetTools offers free online image and document tools. Resize and enhance images, convert PDF to Word, Word to PDF, Excel to PDF and PDF to Excel, and simplify your everyday file tasks.",

  applicationName: "MeetTools",

  keywords: [
    "MeetTools",
    "free online tools",
    "image tools",
    "image resizer",
    "image enhancer",
    "PDF converter",
    "PDF to Word",
    "Word to PDF",
    "PDF to Excel",
    "Excel to PDF",
    "PDF to JPG",
    "JPG to PDF",
    "PDF to PNG",
    "online document converter",
    "free file converter",
  ],

  alternates: {
    canonical: "https://www.meetools.online/",
  },

  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
      "max-video-preview": -1,
    },
  },

  openGraph: {
    title: "MeetTools - Free Online Image & Document Tools",
    description:
      "Explore free online image and document tools with MeetTools. Resize and enhance images, convert PDF, Word and Excel files, and simplify file processing.",
    url: "https://www.meetools.online/",
    siteName: "MeetTools",
    locale: "en_US",
    type: "website",
    images: [
      {
        url: "/images/og-image.png",
        width: 1200,
        height: 630,
        alt: "MeetTools - Free Online Image & Document Tools",
      },
    ],
  },

  twitter: {
    card: "summary_large_image",
    title: "MeetTools - Free Online Image & Document Tools",
    description:
      "Resize images, enhance pictures and convert PDF, Word and Excel files online for free with MeetTools.",
    images: ["/images/og-image.png"],
  },

  icons: {
    icon: [
      {
        url: "/images/favicon-96x96.png",
        sizes: "96x96",
        type: "image/png",
      },
      {
        url: "/images/favicon.svg",
        type: "image/svg+xml",
      },
    ],
    shortcut: "/images/favicon.ico",
    apple: [
      {
        url: "/images/apple-touch-icon.png",
        sizes: "180x180",
        type: "image/png",
      },
    ],
    other: [
      {
        rel: "icon",
        url: "/images/web-app-manifest-192x192.png",
        sizes: "192x192",
        type: "image/png",
      },
      {
        rel: "icon",
        url: "/images/web-app-manifest-512x512.png",
        sizes: "512x512",
        type: "image/png",
      },
    ],
  },

  manifest: "/images/site.webmanifest",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="antialiased min-h-screen flex flex-col justify-between bg-[#fff3ec] text-[#121212] font-sans">

        {/* Google Tag Manager */}
        <noscript>
          <iframe
            src="https://www.googletagmanager.com/ns.html?id=GTM-5FZ999RK"
            height="0"
            width="0"
            style={{ display: "none", visibility: "hidden" }}
            title="Google Tag Manager"
          />
        </noscript>

        <Script
          id="google-tag-manager"
          strategy="afterInteractive"
          dangerouslySetInnerHTML={{
            __html: `
              (function(w,d,s,l,i){
                w[l]=w[l]||[];
                w[l].push({'gtm.start': new Date().getTime(), event:'gtm.js'});
                var f=d.getElementsByTagName(s)[0],
                j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';
                j.async=true;
                j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;
                f.parentNode.insertBefore(j,f);
              })(window,document,'script','dataLayer','GTM-5FZ999RK');
            `,
          }}
        />

        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "WebSite",
              name: "MeetTools",
              url: "https://www.meetools.online",
              description:
                "Free online image and document tools for resizing, enhancing and converting files.",
            }),
          }}
        />

        <AuthProvider>
          <div className="flex-1">{children}</div>
          <Footer />
        </AuthProvider>

        <Toaster
          position="top-right"
          richColors
          closeButton
          duration={4000}
          visibleToasts={3}
        />
      </body>
    </html>
  );
}
