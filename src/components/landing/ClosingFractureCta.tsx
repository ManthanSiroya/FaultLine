"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, Play } from "lucide-react";
import { BRAND } from "@/config/brand";

export function ClosingFractureCta() {
  return (
    <section className="relative bg-[#050508] px-5 pb-16 pt-12 sm:px-6">
      <div className="mx-auto max-w-3xl">
        <div className="relative overflow-hidden rounded-2xl border border-white/10 bg-white/[0.03] p-8 text-center backdrop-blur-xl sm:p-11">
          {/* Razor-thin glowing cyan-emerald fracture beam along top edge */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-emerald-300 to-transparent shadow-[0_0_24px_2px_rgba(16,242,180,0.55)]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 left-1/2 h-48 w-96 -translate-x-1/2 rounded-full bg-gradient-to-r from-cyan-500/20 via-teal-400/20 to-emerald-400/20 blur-3xl"
          />

          <div className="relative z-10">
            <h2 className="text-2xl font-bold tracking-[-0.03em] text-white sm:text-4xl">
              Test it on your own GitHub repo in 30 seconds.
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-[14.5px] leading-relaxed text-zinc-400">
              Paste any public repository URL or launch an offline pre-verified
              FinTech / Workflow scenario instantly.
            </p>

            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <Link
                href="/workspace"
                className="group inline-flex h-11 items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-400 via-teal-300 to-emerald-400 px-5 text-sm font-semibold text-[#041013] shadow-[0_0_28px_rgba(34,211,238,0.28)] transition-all hover:brightness-105 hover:shadow-[0_0_38px_rgba(16,242,180,0.42)]"
              >
                <span>Launch Workspace</span>
                <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
              </Link>
              <Link
                href="/workspace?demo=true"
                className="inline-flex h-11 items-center gap-2 rounded-xl border border-white/[0.15] bg-white/[0.05] px-5 text-sm font-medium text-white backdrop-blur-md transition-all hover:border-emerald-400/40 hover:bg-white/[0.1]"
              >
                <Play className="h-3.5 w-3.5 text-emerald-400" />
                <span>Try Instant Demo</span>
              </Link>
            </div>
          </div>
        </div>
      </div>

      {/* Minimal footer strip */}
      <footer className="mx-auto mt-16 max-w-6xl border-t border-white/[0.07] py-8">
        <div className="flex flex-col items-center justify-between gap-4 text-[12.5px] text-zinc-500 sm:flex-row">
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <span className="font-semibold text-zinc-200">{BRAND.name}</span>
            <span aria-hidden="true" className="text-zinc-700">
              ·
            </span>
            <span>{BRAND.tagline}</span>
            <span className="rounded border border-white/[0.08] bg-white/[0.03] px-1.5 py-0.5 font-mono text-[10px] text-zinc-400">
              {BRAND.version}
            </span>
          </div>

          <Link
            href="/workspace"
            className="inline-flex items-center gap-1.5 font-mono text-[12px] text-zinc-400 transition-colors hover:text-cyan-300"
          >
            <span>/workspace</span>
            <ArrowRight className="h-3 w-3" />
          </Link>
        </div>
      </footer>
    </section>
  );
}
