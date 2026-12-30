"use client";

import * as React from "react";
import Link from "next/link";
import gsap from "gsap";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  GitBranch,
  Play,
  ShieldAlert,
  ToggleLeft,
  ToggleRight,
} from "lucide-react";

interface CodeLine {
  num: string;
  clean: React.ReactNode;
  fractured?: React.ReactNode;
  isHot?: boolean;
}

const CODE_LINES: CodeLine[] = [
  {
    num: "01",
    clean: (
      <>
        <span className="text-cyan-300">export function</span>{" "}
        <span className="text-white">applyStackablePromos</span>
        <span className="text-zinc-400">(</span>
        <span className="text-zinc-200">subtotalCents</span>
        <span className="text-zinc-500">:</span>{" "}
        <span className="text-teal-300">number</span>
        <span className="text-zinc-400">,</span>{" "}
        <span className="text-zinc-200">promos</span>
        <span className="text-zinc-400">) {"{"}</span>
      </>
    ),
  },
  {
    num: "02",
    clean: (
      <>
        {"  "}
        <span className="text-cyan-300">let</span>{" "}
        <span className="text-zinc-200">running</span>{" "}
        <span className="text-zinc-500">=</span>{" "}
        <span className="text-zinc-200">subtotalCents</span>
        <span className="text-zinc-500">;</span>
      </>
    ),
  },
  {
    num: "03",
    clean: (
      <>
        {"  "}
        <span className="text-cyan-300">let</span>{" "}
        <span className="text-zinc-200">discountCents</span>{" "}
        <span className="text-zinc-500">=</span>{" "}
        <span className="text-amber-300">0</span>
        <span className="text-zinc-500">;</span>
      </>
    ),
  },
  {
    num: "04",
    clean: (
      <>
        {"  "}
        <span className="text-cyan-300">for</span>{" "}
        <span className="text-zinc-400">(</span>
        <span className="text-cyan-300">const</span>{" "}
        <span className="text-zinc-200">promo</span>{" "}
        <span className="text-cyan-300">of</span>{" "}
        <span className="text-zinc-200">promos</span>
        <span className="text-zinc-400">) {"{"}</span>
      </>
    ),
  },
  {
    num: "05",
    clean: (
      <>
        {"    "}
        <span className="text-cyan-300">if</span>{" "}
        <span className="text-zinc-400">(!</span>
        <span className="text-zinc-200">promo.stackable</span>{" "}
        <span className="text-zinc-500">&amp;&amp;</span>{" "}
        <span className="text-zinc-200">discountCents</span>{" "}
        <span className="text-zinc-500">&gt;</span>{" "}
        <span className="text-amber-300">0</span>
        <span className="text-zinc-400">)</span>{" "}
        <span className="text-cyan-300">continue</span>
        <span className="text-zinc-500">;</span>
      </>
    ),
  },
  {
    num: "06",
    isHot: true,
    clean: (
      <>
        {"    "}
        <span className="text-cyan-300">const</span>{" "}
        <span className="text-zinc-200">cut</span>{" "}
        <span className="text-zinc-500">=</span>{" "}
        <span className="text-emerald-300">Math.round</span>
        <span className="text-zinc-400">(</span>
        <span className="text-zinc-200">running</span>{" "}
        <span className="text-zinc-500">*</span>{" "}
        <span className="text-zinc-400">(</span>
        <span className="text-zinc-200">promo.percent</span>{" "}
        <span className="text-zinc-500">/</span>{" "}
        <span className="text-amber-300">100</span>
        <span className="text-zinc-400">));</span>
      </>
    ),
    fractured: (
      <>
        {"    "}
        <span className="text-cyan-300">const</span>{" "}
        <span className="text-zinc-200">cut</span>{" "}
        <span className="text-zinc-500">=</span>{" "}
        <span className="text-rose-300">Math.floor</span>
        <span className="text-zinc-400">(</span>
        <span className="text-rose-200">subtotalCents</span>{" "}
        <span className="text-zinc-500">*</span>{" "}
        <span className="text-zinc-400">(</span>
        <span className="text-zinc-200">promo.percent</span>{" "}
        <span className="text-zinc-500">/</span>{" "}
        <span className="text-amber-300">100</span>
        <span className="text-zinc-400">));</span>
      </>
    ),
  },
  {
    num: "07",
    isHot: true,
    clean: (
      <>
        {"    "}
        <span className="text-zinc-200">discountCents</span>{" "}
        <span className="text-zinc-500">+=</span>{" "}
        <span className="text-emerald-300">Math.min</span>
        <span className="text-zinc-400">(</span>
        <span className="text-zinc-200">cut</span>
        <span className="text-zinc-400">,</span>{" "}
        <span className="text-zinc-200">running</span>
        <span className="text-zinc-400">);</span>
      </>
    ),
    fractured: (
      <>
        {"    "}
        <span className="text-zinc-200">discountCents</span>{" "}
        <span className="text-zinc-500">+=</span>{" "}
        <span className="text-rose-200">cut</span>
        <span className="text-zinc-500">;</span>{" "}
        <span className="text-rose-400/80">/* stale base */</span>
      </>
    ),
  },
  {
    num: "08",
    clean: (
      <>
        {"    "}
        <span className="text-zinc-200">running</span>{" "}
        <span className="text-zinc-500">=</span>{" "}
        <span className="text-zinc-200">subtotalCents</span>{" "}
        <span className="text-zinc-500">-</span>{" "}
        <span className="text-zinc-200">discountCents</span>
        <span className="text-zinc-500">;</span>
      </>
    ),
  },
  {
    num: "09",
    clean: (
      <>
        {"  "}
        <span className="text-zinc-400">{"}"}</span>
      </>
    ),
  },
  {
    num: "10",
    clean: (
      <>
        {"  "}
        <span className="text-cyan-300">return</span>{" "}
        <span className="text-zinc-400">{"{"}</span>{" "}
        <span className="text-zinc-200">discountCents</span>
        <span className="text-zinc-400">,</span>{" "}
        <span className="text-zinc-200">netCents</span>
        <span className="text-zinc-500">:</span>{" "}
        <span className="text-zinc-200">running</span>{" "}
        <span className="text-zinc-400">{"}"};</span>
      </>
    ),
  },
  {
    num: "11",
    clean: <span className="text-zinc-400">{"}"}</span>,
  },
  {
    num: "12",
    clean: (
      <span className="text-zinc-500">
        {"// Linked consumer: src/services/cartCalculator.ts"}
      </span>
    ),
  },
];

const LANGUAGE_PILLS = [
  "TypeScript",
  "C / C++",
  "Python",
  "Go",
  "Rust",
  "Java",
  "1,000-File Repos",
];

export function HeroVideoFractureSection() {
  const sectionRef = React.useRef<HTMLElement>(null);
  const videoRef = React.useRef<HTMLVideoElement>(null);
  const cardRef = React.useRef<HTMLDivElement>(null);
  const ticketRef = React.useRef<HTMLDivElement>(null);
  const fallbackBeamRef = React.useRef<HTMLDivElement>(null);
  const hotLinesRef = React.useRef<Array<HTMLDivElement | null>>([]);
  const prevFracturedRef = React.useRef(false);

  const [videoFailed, setVideoFailed] = React.useState(false);
  const [reducedMotion, setReducedMotion] = React.useState(false);
  const [manualLock, setManualLock] = React.useState<"auto" | "clean" | "fractured">("auto");
  const [autoFractured, setAutoFractured] = React.useState(false);
  const [beamEdgePulse, setBeamEdgePulse] = React.useState(false);

  const isFractured =
    manualLock === "auto" ? autoFractured : manualLock === "fractured";

  // Detect prefers-reduced-motion and pause video cleanly when requested
  React.useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      setReducedMotion(mq.matches);
      if (mq.matches) {
        videoRef.current?.pause();
        setAutoFractured(true);
      } else {
        videoRef.current?.play().catch(() => {
          // Autoplay may be blocked in some browsers; fallback gracefully.
        });
      }
    };
    sync();
    mq.addEventListener("change", sync);
    return () => mq.removeEventListener("change", sync);
  }, []);

  // Entrance stagger on mount
  React.useEffect(() => {
    const root = sectionRef.current;
    if (!root) return;

    const mm = gsap.matchMedia();
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      const ctx = gsap.context(() => {
        gsap.from(".hero-reveal", {
          y: 26,
          opacity: 0,
          duration: 0.72,
          stagger: 0.08,
          ease: "power3.out",
          clearProps: "transform",
        });
      }, root);
      return () => ctx.revert();
    });

    return () => mm.revert();
  }, []);

  // Fallback scanner beam + periodic fracture toggle when video is unavailable
  React.useEffect(() => {
    if (!videoFailed || reducedMotion) return;

    const beamEl = fallbackBeamRef.current;
    const tween = beamEl
      ? gsap.fromTo(
          beamEl,
          { xPercent: 120 },
          {
            xPercent: -120,
            duration: 9.2,
            ease: "none",
            repeat: -1,
          }
        )
      : null;

    const timer = window.setInterval(() => {
      setAutoFractured((prev) => !prev);
    }, 3800);

    return () => {
      tween?.kill();
      window.clearInterval(timer);
    };
  }, [videoFailed, reducedMotion]);

  // Sync fracture transitions strictly to the video's right-to-left sweep
  const handleTimeUpdate = React.useCallback(() => {
    if (manualLock !== "auto" || reducedMotion) return;
    const video = videoRef.current;
    if (!video) return;
    const t = video.currentTime;

    setBeamEdgePulse(t >= 0.0 && t < 1.4);

    if (t >= 1.4 && t < 9.2) {
      if (!prevFracturedRef.current) {
        prevFracturedRef.current = true;
        setAutoFractured(true);
      }
    } else if (prevFracturedRef.current) {
      prevFracturedRef.current = false;
      setAutoFractured(false);
    }
  }, [manualLock, reducedMotion]);

  // Micro-fracture GSAP transition whenever fracture state flips
  React.useEffect(() => {
    const ticketEl = ticketRef.current;
    const cardEl = cardRef.current;
    const lines = hotLinesRef.current.filter(
      (el): el is HTMLDivElement => el !== null
    );

    if (reducedMotion) {
      if (ticketEl) {
        gsap.set(ticketEl, {
          opacity: isFractured ? 1 : 0,
          y: 0,
          scale: 1,
          pointerEvents: isFractured ? "auto" : "none",
        });
      }
      return;
    }

    if (lines.length > 0) {
      gsap.fromTo(
        lines,
        { opacity: 0.35, x: isFractured ? 5 : -4 },
        {
          opacity: 1,
          x: 0,
          duration: 0.32,
          stagger: 0.05,
          ease: "power2.out",
        }
      );
    }

    if (cardEl && isFractured) {
      gsap.fromTo(
        cardEl,
        { borderColor: "rgba(52, 211, 153, 0.55)" },
        {
          borderColor: "rgba(255, 255, 255, 0.12)",
          duration: 0.9,
          ease: "power2.out",
        }
      );
    }

    if (ticketEl) {
      if (isFractured) {
        gsap.to(ticketEl, {
          y: 0,
          scale: 1,
          opacity: 1,
          duration: 0.42,
          ease: "power3.out",
          onStart: () => {
            ticketEl.style.pointerEvents = "auto";
          },
        });
      } else {
        gsap.to(ticketEl, {
          y: 12,
          scale: 0.94,
          opacity: 0,
          duration: 0.28,
          ease: "power2.in",
          onComplete: () => {
            ticketEl.style.pointerEvents = "none";
          },
        });
      }
    }
  }, [isFractured, reducedMotion]);

  const handleToggleFracture = () => {
    setManualLock((prev) => {
      if (prev === "auto") return isFractured ? "clean" : "fractured";
      return prev === "fractured" ? "clean" : "fractured";
    });
  };

  return (
    <section
      ref={sectionRef}
      className="relative flex min-h-[94vh] items-center overflow-hidden bg-black pb-20 pt-24"
    >
      {/* Background video layer — full native resolution, zero blur/filter degradation */}
      {!videoFailed ? (
        <video
          ref={videoRef}
          src="/videos/hero-scan.mp4"
          autoPlay
          loop
          muted
          playsInline
          preload="auto"
          disableRemotePlayback
          aria-hidden="true"
          onTimeUpdate={handleTimeUpdate}
          onError={() => setVideoFailed(true)}
          className="pointer-events-none absolute inset-0 h-full w-full select-none object-cover"
        />
      ) : (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 overflow-hidden bg-black"
        >
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(16,242,180,0.08),transparent_55%)]" />
          <div
            ref={fallbackBeamRef}
            className="absolute inset-y-0 left-0 w-1/2 bg-gradient-to-r from-transparent via-cyan-400/18 to-transparent"
          >
            <div className="absolute inset-y-0 left-1/2 w-[2px] -translate-x-1/2 bg-gradient-to-b from-transparent via-emerald-300 to-transparent shadow-[0_0_48px_12px_rgba(16,242,180,0.45)]" />
          </div>
        </div>
      )}

      {/* Targeted edge scrims so video center/right stays razor-sharp and luminous */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-r from-black/82 via-black/42 to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-b from-black/70 via-black/25 to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-40 bg-gradient-to-t from-[#050508] via-[#050508]/75 to-transparent"
      />

      {/* Foreground 12-column split */}
      <div className="relative z-10 mx-auto grid w-full max-w-7xl grid-cols-1 items-center gap-12 px-5 sm:px-6 lg:grid-cols-12">
        {/* Left: Headline, value prop, CTAs, polyglot pills */}
        <div className="lg:col-span-6">
          <div className="hero-reveal mb-5 inline-flex items-center gap-2 rounded-full border border-white/[0.12] bg-black/50 px-3 py-1 backdrop-blur-md">
            <span className="relative flex h-2 w-2">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-70" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-400" />
            </span>
            <span className="font-mono text-[11px] font-medium tracking-wide text-zinc-200">
              Repository-Native Technical Assessment
            </span>
          </div>

          <h1 className="hero-reveal text-4xl font-bold leading-[1.04] tracking-[-0.035em] text-white sm:text-5xl lg:text-[3.55rem]">
            Stop Testing Algorithm Trivia. Measure{" "}
            <span className="bg-gradient-to-r from-cyan-300 via-teal-300 to-emerald-400 bg-clip-text text-transparent">
              Real Debugging.
            </span>
          </h1>

          <p className="hero-reveal mt-5 max-w-xl text-[15px] leading-relaxed text-zinc-300 sm:text-[16px]">
            Inject realistic multi-file semantic bugs directly into any GitHub
            repository, watch candidates debug with silent telemetry, and score
            patches side-by-side against Actual and Optimal solutions.
          </p>

          <div className="hero-reveal mt-7 flex flex-wrap items-center gap-3">
            <Link
              href="/workspace"
              className="group inline-flex h-11 items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-400 via-teal-300 to-emerald-400 px-5 text-sm font-semibold text-[#041013] shadow-[0_0_32px_rgba(34,211,238,0.3)] transition-all hover:brightness-105 hover:shadow-[0_0_40px_rgba(16,242,180,0.45)]"
            >
              <span>Launch Workspace</span>
              <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
            </Link>
            <Link
              href="/workspace?demo=true"
              className="inline-flex h-11 items-center gap-2 rounded-xl border border-white/[0.15] bg-white/[0.06] px-5 text-sm font-medium text-white backdrop-blur-md transition-all hover:border-emerald-400/40 hover:bg-white/[0.1]"
            >
              <Play className="h-3.5 w-3.5 text-emerald-400" />
              <span>Run Instant Demo</span>
            </Link>
          </div>

          <div className="hero-reveal mt-7 flex flex-wrap items-center gap-2">
            {LANGUAGE_PILLS.map((lang) => (
              <span
                key={lang}
                className="rounded-md border border-white/[0.1] bg-black/45 px-2.5 py-1 font-mono text-[11px] text-zinc-300 backdrop-blur-md"
              >
                {lang}
              </span>
            ))}
          </div>
        </div>

        {/* Right: Beam-synced translucent frosted Code Fracture Card */}
        <div className="hero-reveal relative lg:col-span-6">
          <div
            ref={cardRef}
            className={`relative overflow-hidden rounded-xl border bg-black/50 shadow-[0_24px_80px_rgba(0,0,0,0.8)] backdrop-blur-xl transition-colors duration-300 ${
              beamEdgePulse
                ? "border-emerald-400/50"
                : "border-white/[0.12]"
            }`}
          >
            {/* Card header */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.09] bg-white/[0.03] px-4 py-2.5">
              <div className="flex min-w-0 items-center gap-2">
                <div className="flex items-center gap-1.5" aria-hidden="true">
                  <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
                  <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
                  <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
                </div>
                <span className="ml-1 truncate font-mono text-[11.5px] text-zinc-300">
                  src/services/discountEngine.ts
                </span>
              </div>

              <div className="flex items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-mono text-[10.5px] font-medium transition-colors duration-300 ${
                    isFractured
                      ? "border-rose-500/40 bg-rose-500/15 text-rose-300"
                      : "border-emerald-400/35 bg-emerald-500/15 text-emerald-300"
                  }`}
                >
                  {isFractured ? (
                    <AlertTriangle className="h-3 w-3" />
                  ) : (
                    <CheckCircle2 className="h-3 w-3" />
                  )}
                  {isFractured ? "Fault Injected" : "Baseline Clean"}
                </span>

                <button
                  type="button"
                  onClick={handleToggleFracture}
                  className="inline-flex items-center gap-1 rounded-md border border-white/[0.1] bg-white/[0.04] px-2 py-0.5 font-mono text-[10.5px] text-zinc-300 transition-colors hover:border-cyan-400/40 hover:text-white"
                  title="Manually flip between Clean and Fractured code states"
                >
                  {isFractured ? (
                    <ToggleRight className="h-3.5 w-3.5 text-cyan-300" />
                  ) : (
                    <ToggleLeft className="h-3.5 w-3.5 text-zinc-400" />
                  )}
                  <span>Toggle Fracture</span>
                </button>
              </div>
            </div>

            {/* Code body */}
            <div className="overflow-x-auto px-3 py-3.5 font-mono text-[12px] leading-[1.68] tabular-nums sm:px-4">
              {CODE_LINES.map((line, idx) => {
                const hotActive = isFractured && line.isHot;
                return (
                  <div
                    key={line.num}
                    ref={
                      line.isHot
                        ? (el) => {
                            hotLinesRef.current[idx === 5 ? 0 : 1] = el;
                          }
                        : undefined
                    }
                    className={`flex min-w-max items-start gap-3 rounded-r px-2 transition-colors duration-300 ${
                      hotActive
                        ? "border-l-2 border-rose-500 bg-rose-500/15"
                        : "border-l-2 border-transparent"
                    }`}
                  >
                    <span className="select-none text-zinc-600">
                      {line.num}
                    </span>
                    <code className="whitespace-pre">
                      {hotActive && line.fractured ? line.fractured : line.clean}
                    </code>
                  </div>
                );
              })}
            </div>

            {/* Subtle footer status strip */}
            <div className="flex items-center justify-between border-t border-white/[0.08] bg-white/[0.02] px-4 py-2 font-mono text-[10.5px] text-zinc-400">
              <span className="inline-flex items-center gap-1.5">
                <GitBranch className="h-3 w-3 text-cyan-300" />
                <span>pulsepay-checkout · main</span>
              </span>
              <span className="text-zinc-500">
                {manualLock === "auto"
                  ? "Synced to scanner beam"
                  : "Manual preview lock"}
              </span>
            </div>
          </div>

          {/* Floating P1 Incident Ticket overlay */}
          <div
            ref={ticketRef}
            style={{ opacity: 0, pointerEvents: "none" }}
            className="mt-3 rounded-xl border border-rose-500/35 bg-[#090B0E]/90 p-3.5 shadow-[0_18px_50px_rgba(0,0,0,0.85)] backdrop-blur-xl sm:absolute sm:-bottom-6 sm:right-4 sm:mt-0 sm:max-w-[330px]"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="inline-flex items-center gap-1 rounded border border-rose-500/40 bg-rose-500/15 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-rose-300">
                  <ShieldAlert className="h-3 w-3" />
                  P1 · PAY-418
                </span>
                <span className="font-mono text-[10px] text-zinc-400">
                  Incident Ticket
                </span>
              </div>
              <span className="h-1.5 w-1.5 rounded-full bg-rose-400" />
            </div>
            <p className="mt-2 text-[12px] font-medium leading-snug text-zinc-100">
              Stackable promo drift across 2 files
            </p>
            <p className="mt-1 font-mono text-[11px] text-rose-300/90">
              Hidden verification: 0/4 passing
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
