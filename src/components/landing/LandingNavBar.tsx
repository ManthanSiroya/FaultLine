"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowRight, Play } from "lucide-react";
import { BRAND } from "@/config/brand";

function LandingFaultLineMark() {
  return (
    <svg
      width="26"
      height="26"
      viewBox="0 0 28 28"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect x="1" y="1" width="26" height="26" rx="7" fill="#0B0F12" />
      <rect
        x="1.5"
        y="1.5"
        width="25"
        height="25"
        rx="6.5"
        stroke="rgba(255,255,255,0.14)"
      />
      <path
        d="M6 7.5H15L11.5 14L14.5 15L10.5 20.5H6V7.5Z"
        fill="rgba(34,211,238,0.18)"
        stroke="#22D3EE"
        strokeWidth="1.25"
        strokeLinejoin="round"
      />
      <path
        d="M17.5 7.5H22V20.5H13.5L17.5 14.5L14.5 13.5L17.5 7.5Z"
        fill="rgba(16,185,129,0.16)"
        stroke="#E4E4E7"
        strokeWidth="1.25"
        strokeLinejoin="round"
      />
      <path
        d="M16.2 5.5L13 13.4L16 14.4L11.8 22.5"
        stroke="#10F2B4"
        strokeWidth="1.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

const NAV_LINKS = [
  { href: "#pipeline", label: "Pipeline" },
  { href: "#comparison", label: "3-Way Diff" },
  { href: "#architecture", label: "Architecture" },
];

export function LandingNavBar() {
  const handleAnchorClick = (
    event: React.MouseEvent<HTMLAnchorElement>,
    href: string
  ) => {
    const target = document.querySelector(href);
    if (!target) return;
    event.preventDefault();
    const prefersReduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    target.scrollIntoView({
      behavior: prefersReduced ? "auto" : "smooth",
      block: "start",
    });
  };

  return (
    <header className="fixed inset-x-0 top-0 z-50 h-16 border-b border-white/[0.07] bg-black/55 backdrop-blur-xl">
      <div className="mx-auto flex h-full max-w-7xl items-center justify-between gap-4 px-5 sm:px-6">
        {/* Left: Brand mark + wordmark + version pill */}
        <Link
          href="/"
          className="group flex items-center gap-2.5 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400/50"
        >
          <LandingFaultLineMark />
          <div className="flex items-center gap-2">
            <span className="text-[15px] font-semibold tracking-tight text-white transition-colors group-hover:text-cyan-200">
              {BRAND.name}
            </span>
            <span className="hidden rounded border border-white/[0.1] bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10px] font-medium text-zinc-400 sm:inline-block">
              {BRAND.version}
            </span>
          </div>
        </Link>

        {/* Center: Smooth-scroll anchor links */}
        <nav
          aria-label="Landing sections"
          className="hidden items-center gap-1 rounded-full border border-white/[0.07] bg-white/[0.03] p-1 md:flex"
        >
          {NAV_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              onClick={(e) => handleAnchorClick(e, link.href)}
              className="rounded-full px-3.5 py-1.5 text-[13px] font-medium text-zinc-400 transition-colors hover:bg-white/[0.06] hover:text-white"
            >
              {link.label}
            </a>
          ))}
        </nav>

        {/* Right: Ghost Instant Demo + Primary Launch Workspace */}
        <div className="flex items-center gap-2.5">
          <Link
            href="/workspace?demo=true"
            className="hidden items-center gap-1.5 rounded-lg border border-white/[0.12] bg-white/[0.04] px-3 py-1.5 text-[13px] font-medium text-zinc-200 transition-all hover:border-emerald-400/35 hover:bg-white/[0.08] hover:text-white sm:inline-flex"
          >
            <Play className="h-3 w-3 text-emerald-400" />
            <span>Instant Demo</span>
          </Link>
          <Link
            href="/workspace"
            className="group inline-flex items-center gap-1.5 rounded-lg bg-gradient-to-r from-cyan-400 via-teal-300 to-emerald-400 px-3.5 py-1.5 text-[13px] font-semibold text-[#041013] shadow-[0_0_24px_rgba(34,211,238,0.28)] transition-all hover:brightness-105 hover:shadow-[0_0_32px_rgba(16,242,180,0.4)]"
          >
            <span>Launch Workspace</span>
            <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
          </Link>
        </div>
      </div>
    </header>
  );
}
