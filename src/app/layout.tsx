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

/** Base para las URLs absolutas de la vista previa (WhatsApp, X, Instagram). En Vercel sale sola. */
const SITE_URL =
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000");

const DESCRIPTION = "Tu biblioteca, sin ruido. Registrá lo que leés, lo que querés leer y lo que ya terminaste.";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: "Lomo",
  description: DESCRIPTION,
  manifest: "/manifest.json",
  applicationName: "Lomo",
  openGraph: {
    title: "Lomo",
    description: DESCRIPTION,
    url: "/",
    siteName: "Lomo",
    type: "website",
    locale: "es_AR",
  },
  twitter: {
    card: "summary_large_image",
    title: "Lomo",
    description: DESCRIPTION,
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
