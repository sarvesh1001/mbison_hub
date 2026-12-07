import type { Metadata } from "next";
import "./globals.css";

const SITE_URL = "https://mbisontechnologies.com";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: {
    default: "MBison Technologies — Factory Store & Business Automation Software",
    template: "%s | MBison Technologies",
  },
  description:
    "Factory store inventory management (MR Store Manager), QR stock issue, offline PWA, CA MIS reports, HR, billing, and custom business software in India.",
  keywords: [
    "MBison Technologies",
    "MR Store Manager",
    "factory store management software",
    "godown inventory software India",
    "QR stock issue software",
    "custom ERP automation India",
    "factory inventory PWA",
  ],
  alternates: {
    canonical: "/",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
  icons: {
    icon: "/icons/icon-192.png",
    apple: "/icons/apple-touch-icon.png",
  },
  openGraph: {
    type: "website",
    url: SITE_URL,
    siteName: "MBison Technologies",
    title: "MBison Technologies — Factory Store & Business Automation Software",
    description:
      "Start with MR Store Manager for factory godowns, QR stock issues & CA MIS — or request custom business software.",
    images: [
      {
        url: "/icons/og-image.png",
        width: 1200,
        height: 630,
        alt: "MBison Technologies",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "MBison Technologies — Factory Store & Business Automation Software",
    description:
      "Factory store inventory management, offline PWA, CA MIS, and custom business automation.",
    images: ["/icons/og-image.png"],
  },
};

const jsonLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "Organization",
      name: "MBison Technologies",
      url: SITE_URL,
      logo: `${SITE_URL}/icons/logo.png`,
      email: "support@mbisontechnologies.com",
      address: {
        "@type": "PostalAddress",
        addressCountry: "IN",
      },
    },
    {
      "@type": "SoftwareApplication",
      name: "MR Store Manager",
      applicationCategory: "BusinessApplication",
      operatingSystem: "Web, Android, iOS",
      url: "https://store.mbisontechnologies.com",
      publisher: {
        "@type": "Organization",
        name: "MBison Technologies",
      },
      description:
        "Factory store & godown inventory management with QR stock issue, offline sync, and CA MIS reporting.",
    },
  ],
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="bg-slate-50 text-slate-900 antialiased">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
        {children}
      </body>
    </html>
  );
}