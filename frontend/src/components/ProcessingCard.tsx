"use client";

import { CheckCircle2, Circle, Loader2 } from "lucide-react";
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
  const pct = steps.length === 0 ? 0 : Math.round((doneCount / steps.length) * 100);

  return (
    <div className="rounded-2xl border border-white/10 bg-[#151515] p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-[#F4F4F5]">{title}</h3>
          <p className="mt-0.5 text-xs text-[#C6C6D0]">{subtitle}</p>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs font-semibold text-[#C9D4FF]">{pct}%</span>
          {isComplete && onClose && (
            <button
              onClick={onClose}
              className="min-h-10 rounded-lg border border-white/10 px-2.5 py-1 text-xs font-medium text-[#F4F4F5] hover:bg-white/[0.06]"
            >
              Dismiss
            </button>
          )}
        </div>
      </div>

      <div
        className="mt-3 h-1.5 w-full overflow-hidden rounded-full bg-white/10"
        role="progressbar"
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={title}
      >
        <div
          className={`h-full rounded-full transition-all duration-500 motion-reduce:transition-none ${
            isComplete ? "bg-[#34D399]" : "bg-gradient-to-r from-[#2F6BFF] to-[#5A4CF5]"
          }`}
          style={{ width: `${pct}%` }}
        />
      </div>

      <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        {steps.map((step) => (
          <div
            key={step.id}
            className={`flex items-start gap-2.5 rounded-xl border bg-[#1D1D1D] p-3 ${
              step.status === "active"
                ? "border-[#7C97FF]"
                : step.status === "done"
                  ? "border-[#34D399]/40"
                  : "border-white/10"
            }`}
          >
            <div className="mt-0.5 shrink-0" aria-hidden="true">
              {step.status === "done" && <CheckCircle2 className="h-4 w-4 text-[#34D399]" />}
              {step.status === "active" && (
                <Loader2 className="h-4 w-4 animate-spin text-[#9DB4FF] motion-reduce:animate-none" />
              )}
              {step.status === "pending" && <Circle className="h-4 w-4 text-[#8D8D98]" />}
            </div>
            <div className="min-w-0">
              <div className="text-xs font-semibold text-[#F4F4F5]">
                {step.id}. {step.label}
              </div>
              <div className="mt-0.5 text-[11px] leading-snug text-[#C6C6D0]">{step.detail}</div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
