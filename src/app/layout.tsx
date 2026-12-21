import type { Metadata, Viewport } from "next";
import { Newsreader, Geist } from "next/font/google";
import "./globals.css";
import AppShell from "@/components/AppShell";

const newsreader = Newsreader({
  subsets: ["latin"],
  style: ["normal", "italic"],
  variable: "--font-newsreader",
  display: "swap",
});

const geist = Geist({
  subsets: ["latin"],
  variable: "--font-geist",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Lomo",
  description: "Tu biblioteca, sin ruido.",
  manifest: "/manifest.json",
  applicationName: "Lomo",
  openGraph: {
    title: "Lomo",
    description: "Tu biblioteca, sin ruido.",
    siteName: "Lomo",
    type: "website",
    locale: "es_AR",
  },
  appleWebApp: {
    capable: true,
    title: "Lomo",
    statusBarStyle: "black-translucent",
  },
  formatDetection: { telephone: false },
  other: { "mobile-web-app-capable": "yes" },
};

export const viewport: Viewport = {
  themeColor: "#111110",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={`${newsreader.variable} ${geist.variable}`}>
      <body className="min-h-dvh bg-bg text-fg antialiased">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
