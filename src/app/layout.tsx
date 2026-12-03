import type { Metadata, Viewport } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { ShellProvider } from "@/components/shell/ShellContext";
import { TopBar } from "@/components/shell/TopBar";
import { Sidebar } from "@/components/shell/Sidebar";
import { CommandPalette } from "@/components/shell/CommandPalette";
import { themeScript } from "@/components/shell/ThemeToggle";
import { AdRail } from "@/components/shell/AdRail";
import { SiteFooter } from "@/components/shell/SiteFooter";
import { TOOL_COUNT } from "@/lib/registry";
import { SITE_URL, X_HANDLE } from "@/lib/site";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: `alttab: ${TOOL_COUNT}+ free developer tools that run in your browser`, template: "%s · alttab" },
  description: `${TOOL_COUNT}+ developer tools (formatters, converters, encoders, generators, log analysers) that run entirely in your browser. No sign-up, no uploads.`,
  openGraph: { siteName: "alttab", type: "website", images: [{ url: "/og/home.jpg", width: 1200, height: 630, alt: "alttab: developer tools that run in your browser" }] },
  twitter: { card: "summary_large_image", creator: `@${X_HANDLE}`, images: ["/og/home.jpg"] },
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fcfcfd" },
    { media: "(prefers-color-scheme: dark)", color: "#141418" },
  ],
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className={`${geistSans.variable} ${geistMono.variable} antialiased`}>
        <ShellProvider>
          <TopBar />
          <div className="flex">
            <Sidebar />
            <main className="min-w-0 flex-1">
              {children}
              <SiteFooter />
            </main>
            <AdRail />
          </div>
          <CommandPalette />
        </ShellProvider>
      </body>
    </html>
  );
}
