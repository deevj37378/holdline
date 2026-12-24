import type { Metadata, Viewport } from "next";
import { Atkinson_Hyperlegible_Next, Noto_Sans_Devanagari } from "next/font/google";
import { headers } from "next/headers";
import "./globals.css";
import { RegisterWorker } from "@/components/RegisterWorker";
import { BottomNav } from "@/components/BottomNav";
import { LangProvider } from "@/components/LangProvider";
import { dictFor, getLang } from "@/lib/i18n/server";
import { LANG_TAGS } from "@/lib/i18n/core";

// next/font downloads the font at build time and serves it from our own origin.
const atkinson = Atkinson_Hyperlegible_Next({
  subsets: ["latin", "latin-ext"],
  variable: "--font-atkinson",
  display: "swap",
});

// Hindi: Atkinson has no Devanagari letters. Only downloaded when Hindi text is on the page (unicode-range).
const devanagari = Noto_Sans_Devanagari({ subsets: ["devanagari"], variable: "--font-deva", display: "swap", weight: ["400", "700"] });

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
  const lang = await getLang();
  return (
    <html lang={LANG_TAGS[lang]} className={`${atkinson.variable} ${devanagari.variable}`}>
      <body className="min-h-dvh antialiased">
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-surface focus:px-4 focus:py-3"
        >
          {lang === "es" ? "Ir al contenido principal" : lang === "hi" ? "मुख्य सामग्री पर जाएँ" : "Skip to main content"}
        </a>
        <LangProvider lang={lang} dict={dictFor(lang)}>
          {children}
          <BottomNav />
        </LangProvider>
        <RegisterWorker />
      </body>
    </html>
  );
}
