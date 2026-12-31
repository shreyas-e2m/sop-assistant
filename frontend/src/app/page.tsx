import Link from "next/link";
import { ArrowRight, FileText, MessageSquareText, ShieldCheck } from "lucide-react";
import { GlassOrb } from "@/components/GlassOrb";
import { panelClass, primaryBtn, quietBtn } from "@/components/styles";

const CARDS = [
  {
    href: "/chat",
    title: "Employee Chat",
    description:
      "Ask questions about company SOPs, get grounded answers with citations, inspect source passages, and leave feedback.",
    icon: MessageSquareText,
    cta: "Start chatting",
  },
  {
    href: "/admin",
    title: "Admin Dashboard",
    description:
      "Upload PDF or Markdown SOPs, manage versions, approve drafts, re-index documents, and review indexed chunks.",
    icon: FileText,
    cta: "Open admin",
  },
];

export default function HomePage() {
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-1 flex-col justify-center px-4 py-10 sm:px-6 sm:py-16">
      <section className={`${panelClass} overflow-hidden px-6 py-8 sm:px-10 sm:py-12`}>
        <div className="grid items-center gap-10 lg:grid-cols-[1.3fr_0.7fr]">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-xs font-semibold text-[#C9D4FF]">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
              Approved SOP answers
            </div>
            <h1 className="mt-5 max-w-xl text-4xl font-semibold tracking-tight text-[#F7F7F8] sm:text-5xl">
              Find the procedure. Keep the source.
            </h1>
            <p className="mt-4 max-w-xl text-base leading-relaxed text-[#C6C6D0]">
              SOP Assistant helps employees get answers from current approved
              procedures and gives administrators a clear place to upload,
              version, and approve those documents.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <Link href="/chat" className={primaryBtn}>
                Try Employee Chat
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link href="/admin" className={quietBtn}>
                Manage SOPs
              </Link>
            </div>
          </div>
          <div className="flex justify-center lg:justify-end">
            <GlassOrb />
          </div>
        </div>
      </section>

      <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
        {CARDS.map(({ href, title, description, icon: Icon, cta }) => (
          <Link
            key={href}
            href={href}
            className={`${panelClass} group flex min-h-56 flex-col justify-between p-6 transition duration-200 hover:border-[#7C97FF]/50 motion-reduce:transition-none sm:p-8`}
          >
            <div>
              <div className="inline-flex h-11 w-11 items-center justify-center rounded-xl border border-white/10 bg-gradient-to-br from-[#2F6BFF]/20 to-[#5A4CF5]/20 text-[#D6DEFF]">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </div>
              <h2 className="mt-5 text-lg font-semibold text-[#F4F4F5]">{title}</h2>
              <p className="mt-2 max-w-md text-sm leading-relaxed text-[#C6C6D0]">{description}</p>
            </div>
            <div className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-[#C9D4FF]">
              {cta}
              <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5 motion-reduce:transition-none" aria-hidden="true" />
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
