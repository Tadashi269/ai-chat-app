import type { Metadata } from "next";
import Script from "next/script";
import { DM_Mono, Instrument_Sans, Schibsted_Grotesk } from "next/font/google";
import "./globals.css";

const body = Instrument_Sans({ variable: "--font-body", subsets: ["latin"] });
const heading = Schibsted_Grotesk({ variable: "--font-heading", subsets: ["latin"] });
const code = DM_Mono({ variable: "--font-code", subsets: ["latin"], weight: ["400"] });

export const metadata: Metadata = {
  title: "Orbit",
  description: "Ask anything. Replies stream in and are saved to your account.",
};

const themeInitScript = `
(() => {
  try {
    const stored = localStorage.getItem('orbit-theme');
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    const theme = stored === 'light' || stored === 'dark' ? stored : (prefersDark ? 'dark' : 'light');
    document.documentElement.classList.toggle('dark', theme === 'dark');
  } catch {}
})();
`;

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${body.variable} ${heading.variable} ${code.variable} h-full`}
      suppressHydrationWarning
    >
      <body className="min-h-full font-sans">
        <Script
          id="orbit-theme-init"
          strategy="beforeInteractive"
          dangerouslySetInnerHTML={{ __html: themeInitScript }}
        />
        <a
          href="#main"
          className="sr-only focus:not-sr-only focus:absolute focus:left-3 focus:top-3 focus:z-50 focus:bg-[var(--panel)] focus:px-3 focus:py-2"
        >
          Skip to content
        </a>
        {children}
      </body>
    </html>
  );
}
