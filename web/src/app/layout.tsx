import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "MBison Technologies — Business Software & Custom Automation",
  description:
    "Factory store management, HR, billing, and custom business software.",
  icons: {
    icon: "/icons/icon-192.png",
    apple: "/icons/apple-touch-icon.png",
  },
  openGraph: {
    title: "MBison Technologies — Business Software & Custom Automation",
    description:
      "Factory store management, HR, billing, and custom business software.",
    images: [
      {
        url: "/icons/og-image.png",
        width: 1200,
        height: 630,
        alt: "MBison Technologies",
      },
    ],
  },
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="bg-slate-50 text-slate-900 antialiased">{children}</body>
    </html>
  );
}