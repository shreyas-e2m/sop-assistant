import type { Metadata } from "next";
import "./globals.css";
import { AuthProvider } from "@/context/AuthContext";
import { SOPProvider } from "@/context/SOPContext";
import { Navbar } from "@/components/Navbar";

export const metadata: Metadata = {
  title: "SOP Assistant with Citations — Frontend POC",
  description:
    "Interactive frontend-only prototype demonstrating SOP ingestion, version management, grounded Q&A with citations, and planned production architecture.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 font-sans text-slate-900 antialiased">
        <AuthProvider>
          <SOPProvider>
            <Navbar />
            <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
              {children}
            </main>
          </SOPProvider>
        </AuthProvider>
      </body>
    </html>
  );
}
