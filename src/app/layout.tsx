import type { Metadata, Viewport } from "next";
import { Atkinson_Hyperlegible_Next } from "next/font/google";
import { headers } from "next/headers";
import "./globals.css";
import { RegisterWorker } from "@/components/RegisterWorker";
import { BottomNav } from "@/components/BottomNav";

// next/font downloads the font at build time and serves it from our own origin.
const atkinson = Atkinson_Hyperlegible_Next({
  subsets: ["latin", "latin-ext"],
  variable: "--font-atkinson",
  display: "swap",
});

export const metadata: Metadata = {
  title: { default: "HoldLine", template: "%s · HoldLine" },
  description: "Before you click, pay or reply, check with HoldLine. Paste a message, link or screenshot and get a plain answer with the exact words that worry us, then bring in someone you trust. Free, no sign-up.",
  metadataBase: new URL(process.env.BETTER_AUTH_URL ?? "https://holdline-pi.vercel.app"),
  applicationName: "HoldLine",
  openGraph: {
    type: "website",
    siteName: "HoldLine",
    title: "HoldLine: check before you click, pay or reply",
    description: "Paste a message, link or screenshot. HoldLine shows the exact words that worry it, and helps you bring in someone you trust.",
  },
  twitter: { card: "summary_large_image", title: "HoldLine: check before you click, pay or reply" },
  // Stop phones turning scammers' numbers and addresses into tap-to-call links.
  formatDetection: { telephone: false, email: false, address: false },
  appleWebApp: { capable: true, title: "HoldLine", statusBarStyle: "default" },
  icons: { apple: "/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  themeColor: "#f2f5f8",
  width: "device-width",
  initialScale: 1,
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Reading headers makes every page dynamic so the per-request CSP nonce applies.
  await headers();
  return (
    <html lang="en" className={atkinson.variable}>
      <body className="min-h-dvh antialiased">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-4 focus:py-3"
        >
          Skip to main content
        </a>
        {children}
        <BottomNav />
        <RegisterWorker />
      </body>
    </html>
  );
}
