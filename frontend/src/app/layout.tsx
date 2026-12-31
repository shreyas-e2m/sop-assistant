import type { Metadata } from "next";
import { Inter_Tight } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/context/AuthContext";
import { SOPProvider } from "@/context/SOPContext";
import { Navbar } from "@/components/Navbar";

const interTight = Inter_Tight({
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "SOP Assistant",
  description:
    "Ask questions about approved company SOPs and manage document versions, citations, and feedback.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={interTight.className}>
      <body className="min-h-dvh bg-[#0E0E0E] text-[#F4F4F5] antialiased">
        <div className="iris-atmosphere" aria-hidden="true" />
        <AuthProvider>
          <SOPProvider>
            <div className="relative flex min-h-dvh flex-col">
              <a
                href="#main"
                className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-3 focus:z-50 focus:rounded-lg focus:bg-[#151515] focus:px-3 focus:py-2"
              >
                Skip to content
              </a>
              <Navbar />
              <main id="main" className="relative flex min-h-0 flex-1 flex-col">
                {children}
              </main>
            </div>
          </SOPProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
