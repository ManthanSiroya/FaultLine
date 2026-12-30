"use client";

import * as React from "react";
import { Check, Copy, FileCode2, MessageSquareCode } from "lucide-react";
import type { FollowUpQuestion } from "@/types/assessment";

export interface FollowUpQuestionsCardProps {
  questions: FollowUpQuestion[];
}

export function FollowUpQuestionsCard({
  questions,
}: FollowUpQuestionsCardProps) {
  const [copiedId, setCopiedId] = React.useState<string | null>(null);

  const handleCopy = async (item: FollowUpQuestion) => {
    const text = item.anchorFile
      ? `[${item.anchorFile}] ${item.question}\nWhat to listen for: ${item.rationale}`
      : `${item.question}\nWhat to listen for: ${item.rationale}`;

    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(item.id);
      window.setTimeout(() => {
        setCopiedId((prev) => (prev === item.id ? null : prev));
      }, 1800);
    } catch {
      // Clipboard API unavailable in restricted contexts
    }
  };

  return (
    <section className="print-card surface-frosted rounded-xl border border-[#E2E8F0] p-5 dark:border-white/[0.08] dark:bg-[#111114]">
      <div className="mb-4 flex items-center gap-2">
        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-sky-500/12 text-[#0284C7] dark:bg-cyan-500/15 dark:text-[#22D3EE]">
          <MessageSquareCode className="h-4 w-4" />
        </span>
        <div>
          <h2 className="text-sm font-semibold tracking-tight text-[#0F172A] dark:text-[#F4F4F5]">
            Code-Anchored Recruiter Follow-Up Questions
          </h2>
          <p className="text-xs text-[#475569] dark:text-[#A1A1AA]">
            Tailored debrief prompts grounded in this submission&apos;s exact diff and telemetry.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        {questions.slice(0, 3).map((item, idx) => {
          const isCopied = copiedId === item.id;
          return (
            <article
              key={item.id}
              className="flex flex-col rounded-lg border border-[#E2E8F0] bg-[#F8FAFC] p-4 dark:border-white/[0.08] dark:bg-[#09090B]/60"
            >
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <span className="rounded bg-[#E2E8F0] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#0F172A] dark:bg-[#18181B] dark:text-[#F4F4F5]">
                  Q{idx + 1}
                </span>

                <button
                  type="button"
                  onClick={() => void handleCopy(item)}
                  className="flex cursor-pointer items-center gap-1 rounded border border-[#E2E8F0] bg-white px-2 py-0.5 text-[11px] font-medium text-[#475569] transition-colors hover:text-[#0F172A] print:hidden dark:border-white/[0.1] dark:bg-[#18181B] dark:text-[#A1A1AA] dark:hover:text-[#F4F4F5]"
                >
                  {isCopied ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-500" />
                      <span className="text-emerald-600 dark:text-emerald-400">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>

              {item.anchorFile && (
                <div className="mb-2 inline-flex w-fit max-w-full items-center gap-1 rounded border border-sky-500/25 bg-sky-500/[0.07] px-2 py-0.5 font-mono text-[10.5px] text-sky-700 dark:border-cyan-500/25 dark:bg-cyan-500/[0.08] dark:text-cyan-300">
                  <FileCode2 className="h-3 w-3 shrink-0" />
                  <span className="truncate">{item.anchorFile}</span>
                </div>
              )}

              <p className="flex-1 text-[12.5px] leading-relaxed font-medium text-[#0F172A] dark:text-[#F4F4F5]">
                {item.question}
              </p>

              <p className="mt-3 border-t border-[#E2E8F0] pt-2.5 text-[11px] leading-relaxed text-[#475569] dark:border-white/[0.06] dark:text-[#A1A1AA]">
                <span className="font-semibold text-[#0F172A] dark:text-[#F4F4F5]">
                  What to listen for:{" "}
                </span>
                {item.rationale}
              </p>
            </article>
          );
        })}
      </div>
    </section>
  );
}
