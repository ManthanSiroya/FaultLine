"use client";

import * as React from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { BentoCapabilitiesSection } from "@/components/landing/BentoCapabilitiesSection";
import { ClosingFractureCta } from "@/components/landing/ClosingFractureCta";
import { HeroVideoFractureSection } from "@/components/landing/HeroVideoFractureSection";
import { LandingNavBar } from "@/components/landing/LandingNavBar";
import { PipelineScrollSection } from "@/components/landing/PipelineScrollSection";
import { ThreeWayPreviewSection } from "@/components/landing/ThreeWayPreviewSection";

export function LandingPageView() {
  const containerRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    const root = containerRef.current;
    if (!root) return;

    gsap.registerPlugin(ScrollTrigger);

    const mm = gsap.matchMedia();
    mm.add("(prefers-reduced-motion: no-preference)", () => {
      const ctx = gsap.context(() => {
        // Section 2: Scrubbed vertical cyan-emerald spine (no pin hijacking)
        gsap.fromTo(
          ".pipeline-spine",
          { scaleY: 0 },
          {
            scaleY: 1,
            ease: "none",
            scrollTrigger: {
              trigger: ".pipeline-track",
              start: "top 72%",
              end: "bottom 65%",
              scrub: 0.6,
            },
          }
        );

        // Section 2: Milestone card illumination reveals
        gsap.utils.toArray<HTMLElement>(".pipeline-step").forEach((step) => {
          gsap.from(step, {
            y: 22,
            opacity: 0,
            duration: 0.65,
            ease: "power3.out",
            clearProps: "transform",
            scrollTrigger: {
              trigger: step,
              start: "top 84%",
              once: true,
            },
          });
        });

        // Section 4: Bento grid stagger reveal
        gsap.from(".bento-card", {
          y: 26,
          opacity: 0,
          duration: 0.65,
          stagger: 0.1,
          ease: "power3.out",
          clearProps: "transform",
          scrollTrigger: {
            trigger: ".bento-grid",
            start: "top 82%",
            once: true,
          },
        });
      }, root);

      return () => ctx.revert();
    });

    return () => mm.revert();
  }, []);

  return (
    <div
      ref={containerRef}
      className="dark min-h-screen overflow-x-clip bg-[#050508] text-[#F4F4F5] selection:bg-cyan-500/25 selection:text-cyan-100"
    >
      <LandingNavBar />
      <main>
        <HeroVideoFractureSection />
        <PipelineScrollSection />
        <ThreeWayPreviewSection />
        <BentoCapabilitiesSection />
        <ClosingFractureCta />
      </main>
    </div>
  );
}
