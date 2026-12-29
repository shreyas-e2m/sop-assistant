
import Link from "next/link";
import {
  ArrowRight,
  FileText,
  MessageSquareText,
  ShieldCheck,
} from "lucide-react";

const CARDS = [
  {
    href: "/admin",
    title: "Admin Dashboard",
    description:
      "Upload PDF or Markdown SOPs, manage document versions, monitor ingestion, and re-index documents.",
    icon: FileText,
    cta: "Open Admin Dashboard",
    accent: "bg-indigo-50 text-indigo-700",
  },
  {
    href: "/chat",
    title: "Employee Chat",
    description:
      "Ask questions about company SOPs, get grounded answers with clickable citations, view source passages, and submit feedback.",
    icon: MessageSquareText,
    cta: "Start Chatting",
    accent: "bg-emerald-50 text-emerald-700",
  },
];

export default function HomePage() {
  return (
    <div className="space-y-10 py-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-8 shadow-sm sm:p-12">
        <div className="inline-flex items-center gap-2 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">
          <ShieldCheck className="h-3.5 w-3.5" />
          SOP Management & Assistant
        </div>

        <h1 className="mt-4 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
          SOP Assistant with Citations
        </h1>

        <p className="mt-3 max-w-2xl text-base leading-relaxed text-slate-600">
          An AI-powered assistant that helps employees find accurate answers
          from company Standard Operating Procedures. Manage SOP documents,
          track versions, ask questions, and get answers with source citations.
        </p>

        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            href="/chat"
            className="inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-indigo-700"
          >
            Try Employee Chat
            <ArrowRight className="h-4 w-4" />
          </Link>

          <Link
            href="/admin"
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
          >
            Manage SOPs in Admin
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        {CARDS.map(({ href, title, description, icon: Icon, cta, accent }) => (
          <Link
            key={href}
            href={href}
            className="group flex min-h-64 flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 shadow-sm transition hover:border-indigo-300 hover:shadow-md sm:p-8"
          >
            <div>
              <div
                className={`inline-flex h-10 w-10 items-center justify-center rounded-lg ${accent}`}
              >
                <Icon className="h-5 w-5" />
              </div>

              <h2 className="mt-4 text-lg font-semibold text-slate-900">
                {title}
              </h2>

              <p className="mt-2 text-sm leading-relaxed text-slate-600">
                {description}
              </p>
            </div>

            <div className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-indigo-600 group-hover:text-indigo-700">
              {cta}
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
