"use client";

import { CheckCircle2, Circle, Loader2, Sparkles } from "lucide-react";
import { ProcessingStep } from "@/types/sop";

interface ProcessingCardProps {
  title: string;
  subtitle: string;
  steps: ProcessingStep[];
  isComplete: boolean;
  onClose?: () => void;
}

export function ProcessingCard({
  title,
  subtitle,
  steps,
  isComplete,
  onClose,
}: ProcessingCardProps) {
  const doneCount = steps.filter((s) => s.status === "done").length;
  const pct = Math.round((doneCount / steps.length) * 100);

  return (
    <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            {isComplete ? (
              <CheckCircle2 className="h-5 w-5 text-emerald-600" />
            ) : (
              <Sparkles className="h-5 w-5 text-indigo-600" />
            )}
            <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
          </div>
          <p className="mt-0.5 text-xs text-slate-600">{subtitle}</p>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-xs font-semibold text-indigo-700">{pct}%</span>
          {isComplete && onClose && (
            <button
              onClick={onClose}
              className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              Dismiss
            </button>
          )}
        </div>
      </div>

      <div className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-indigo-100">
        <div
          className={`h-full rounded-full transition-all duration-500 ${
            isComplete ? "bg-emerald-500" : "bg-indigo-600"
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>

      <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        {steps.map((step) => (
          <div
            key={step.id}
            className={`flex items-start gap-2.5 rounded-lg border bg-white p-3 transition ${
              step.status === "active"
                ? "border-indigo-400 ring-1 ring-indigo-200"
                : step.status === "done"
                ? "border-emerald-200"
                : "border-slate-200 opacity-75"
            }`}
          >
            <div className="mt-0.5 shrink-0">
              {step.status === "done" && (
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              )}
              {step.status === "active" && (
                <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
              )}
              {step.status === "pending" && (
                <Circle className="h-4 w-4 text-slate-300" />
              )}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-slate-900">
                {step.id}. {step.label}
              </div>
              <div className="mt-0.5 text-[11px] leading-snug text-slate-500">
                {step.detail}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
