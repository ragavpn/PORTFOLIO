import React, { useState, useEffect } from "react";
import imgGeminiGeneratedImageBnf70Cbnf70Cbnf71 from "../../assets/a6fe2b506a0a432a9e17a0ef38b5ca4b3fa14f15.png";
import svgPaths from "../../imports/svg-hsdg76jmon";
import { useLayoutMode } from "../hooks/useLayoutMode";
/**
 * Core Application Hero Section.
 * 
 * Functions as the absolute landing viewpoint for the application.
 * Architecturally decoupled from initial React mounts globally masking itself via CSS 
 * transitions until the abstract `heroReveal` trigger is fired by the separate `LoadingScreen` engine. 
 * Orchestrates programmatic Lenis `start()` overrides once staggered layout paints complete.
 * 
 * @returns {JSX.Element} Fully declarative section spanning exact viewport boundaries.
 */
export function Hero() {
  const [revealed, setRevealed] = useState(false);
  const { compact } = useLayoutMode();
  /** Desktop-only vs compact-only visibility (phones, portrait tablets, touch devices). */
  const D = compact ? "hidden" : "block";

  useEffect(() => {
    const onReveal = () => {
      setRevealed(true);
      /**
       * Delay Lenis engine unlock strictly matching CSS stagger sequences statically.
       * (1200ms mask calculation + ~1000ms explicit image/text stagger translation)
       */
      setTimeout(() => {
        if ((window as any).lenis) (window as any).lenis.start();
      }, 2500);
    };
    window.addEventListener("heroReveal", onReveal);

    /** 
     * Safe-fallback hook manually overriding physics locks natively if 
     * Hot-Module Replacement explicitly skips abstract mounting sequences in Dev environments.
     */
    const onReady = () => setRevealed(true);
    window.addEventListener("portfolioReady", onReady);

    /** Terminal safety net arbitrarily snapping components visible linearly over 13s if UI threads block. */
    const fallback = setTimeout(() => setRevealed(true), 13000);

    return () => {
      window.removeEventListener("heroReveal", onReveal);
      window.removeEventListener("portfolioReady", onReady);
      clearTimeout(fallback);
    };
  }, []);

  const baseTransition = "transition-[opacity,transform]";

  return (
    <section
      id="hero-section"
      className={`relative w-full bg-[#fffcf3] z-20 flex items-center justify-center ${compact ? "min-h-[100svh]" : "min-h-screen"}`}
    >
      <div className={`relative flex flex-col items-center justify-center text-center z-10 w-full px-4 ${compact ? "" : "pt-20"}`}>

        {/* ── "Hi, I'm Ragav" title SVG (Desktop: mask reveal) ── */}
        <div
          className={`${D} w-[70vw] max-w-[1100px] mx-auto ${baseTransition}`}
          data-name="Hi, I'm Ragav"
          data-cursor="hero-title"
          style={{
            clipPath: revealed ? "inset(0% 0% 0% 0%)" : "inset(50% 50% 50% 50%)",
            transition: "clip-path 1200ms cubic-bezier(0.76, 0, 0.24, 1)",
          }}
        >
          <svg
            className="block w-full h-auto mx-[-6px] my-[-10px]"
            fill="none"
            preserveAspectRatio="xMidYMid meet"
            viewBox="0 0 1189.46 310.012"
          >
            <path d={svgPaths.p197bf980} fill="#090909" />
            <path d={svgPaths.p39f16080} fill="#090909" />
            <path d={svgPaths.p1c08f280} fill="#090909" />
            <path d={svgPaths.p1e20ca00} fill="#090909" />
            <path d={svgPaths.p37f39db0} fill="#090909" />
            <path d={svgPaths.p32a45080} fill="#090909" />
            <path d={svgPaths.p2c62f780} fill="#090909" />
            <path d={svgPaths.p327ecd00} fill="#090909" />
            <path d={svgPaths.p9226380} fill="#090909" />
            <path d={svgPaths.p38810600} fill="#090909" />
            <path d={svgPaths.p32390800} fill="#090909" />
          </svg>
        </div>

        {/* ── Sub-text (Desktop) ── */}
        <div
          className={`${compact ? "hidden" : "flex"} flex-col font-sans items-center justify-center text-[#090909] tracking-[-0.02em] font-light uppercase whitespace-nowrap z-20 mx-[0px] my-[5px] ${baseTransition}`}
          style={{
            opacity: revealed ? 1 : 0,
            transform: revealed ? "translateY(0px)" : "translateY(50px)",
            transitionDuration: "1000ms",
            transitionTimingFunction: "cubic-bezier(0.25, 0.46, 0.45, 0.94)",
            transitionDelay: revealed ? "800ms" : "0ms",
          }}
        >
          <p className="font-['Inter',sans-serif] font-light m-[0px] text-[clamp(24px,3vw,44px)] tracking-[-0.05em]">
            Creative Developer living in Bangalore,
          </p>
          <p className="font-['Inter',sans-serif] font-light text-[clamp(24px,3vw,44px)] mx-[0px] mt-[-15px] mb-[-15px] tracking-[-0.05em]">
            Freelancer, and working @ CAPITAL ONE
          </p>
        </div>

        {/* ── Compact (phones / portrait tablets / touch): same entrance as desktop ──
             1) title mask-reveals from the centre (clip-path, 1200ms) right after the loader's
                black rectangle collapses, 2) sub-text rises in (800ms delay), 3) the character
                rises in and lands standing on the title (1100ms delay). The title itself sits
                at the exact vertical centre of the hero; image + text hang off it. */}
        {compact && (
          <div className="relative w-[86vw] max-w-[820px] mx-auto" data-name="Hi, I'm Ragav">
            {/* Title + character share a box so the character always stands on the title */}
            <div className="relative">
              {/* Character — stands on top of the title */}
              <div className="absolute left-1/2 -translate-x-1/2 bottom-[calc(100%-5vw)] w-[28vw] max-w-[220px] z-30">
                <div
                  className={`overflow-hidden rounded-xl ${baseTransition}`}
                  data-name="Hero Image Mobile"
                  style={{
                    opacity: revealed ? 1 : 0,
                    transform: revealed ? "translateY(0px)" : "translateY(90px)",
                    transitionDuration: "1000ms",
                    transitionTimingFunction: "cubic-bezier(0.25, 0.46, 0.45, 0.94)",
                    transitionDelay: revealed ? "1100ms" : "0ms",
                  }}
                >
                  <img alt="Hero Graphic" className="w-full h-auto object-cover pointer-events-none" src={imgGeminiGeneratedImageBnf70Cbnf70Cbnf71} />
                </div>
              </div>

              {/* Title — centre-out mask reveal, identical to desktop */}
              <div
                className="relative z-10"
                style={{
                  clipPath: revealed ? "inset(0% 0% 0% 0%)" : "inset(50% 50% 50% 50%)",
                  transition: "clip-path 1200ms cubic-bezier(0.76, 0, 0.24, 1)",
                }}
              >
                  <svg
                    className="block w-full h-auto my-[-10px]"
                    fill="none"
                    preserveAspectRatio="xMidYMid meet"
                    viewBox="0 0 1189.46 310.012"
                  >
                    <path d={svgPaths.p197bf980} fill="#090909" />
                    <path d={svgPaths.p39f16080} fill="#090909" />
                    <path d={svgPaths.p1c08f280} fill="#090909" />
                    <path d={svgPaths.p1e20ca00} fill="#090909" />
                    <path d={svgPaths.p37f39db0} fill="#090909" />
                    <path d={svgPaths.p32a45080} fill="#090909" />
                    <path d={svgPaths.p2c62f780} fill="#090909" />
                    <path d={svgPaths.p327ecd00} fill="#090909" />
                    <path d={svgPaths.p9226380} fill="#090909" />
                    <path d={svgPaths.p38810600} fill="#090909" />
                    <path d={svgPaths.p32390800} fill="#090909" />
                  </svg>
              </div>
            </div>

            {/* Sub-text — hangs below the title */}
            <div
              className={`absolute left-1/2 -translate-x-1/2 top-full mt-[14px] sm:mt-[20px] w-[90vw] max-w-[820px] flex flex-col items-center text-center text-[#090909] uppercase z-20`}
            >
              <div
                className={baseTransition}
                style={{
                  opacity: revealed ? 1 : 0,
                  transform: revealed ? "translateY(0px)" : "translateY(50px)",
                  transitionDuration: "1000ms",
                  transitionTimingFunction: "cubic-bezier(0.25, 0.46, 0.45, 0.94)",
                  transitionDelay: revealed ? "800ms" : "0ms",
                }}
              >
                <p className="font-['Inter',sans-serif] font-light text-[clamp(15px,4.4vw,34px)] leading-[1.05] tracking-[-0.05em]">
                  Creative Developer living in Bangalore,
                </p>
                <p className="font-['Inter',sans-serif] font-light text-[clamp(15px,4.4vw,34px)] leading-[1.05] tracking-[-0.05em]">
                  Freelancer, and working @ CAPITAL ONE
                </p>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ── Compact: thin bobbing down-arrow at the bottom of the hero (scroll hint) ── */}
      {compact && (
        <button
          type="button"
          aria-label="Scroll down"
          onClick={() => {
            const next = document.getElementById("about-section");
            if (!next) return;
            const y = next.getBoundingClientRect().top + window.scrollY;
            const lenis = (window as any).lenis;
            if (lenis) lenis.scrollTo(y, { duration: 1.2 });
            else window.scrollTo({ top: y, behavior: "smooth" });
          }}
          className={`absolute left-1/2 -translate-x-1/2 bottom-[max(20px,3svh)] z-30 p-3 ${baseTransition}`}
          style={{
            opacity: revealed ? 1 : 0,
            transitionDuration: "800ms",
            transitionDelay: revealed ? "1800ms" : "0ms",
          }}
        >
          <style>{`@keyframes heroBob { 0%,100% { transform: translateY(0); } 50% { transform: translateY(5px); } }`}</style>
          <svg viewBox="0 0 16 16" className="size-[22px]" fill="none" style={{ animation: "heroBob 1.8s ease-in-out infinite" }}>
            <path d="M8 2.5v11M3.5 9L8 13.5 12.5 9" stroke="black" strokeWidth="1.1" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </button>
      )}

      {/* ── Hero image (Desktop: absolute positioned) ── */}
      <div
        className={`${D} absolute right-[2%] xl:right-[5%] top-[30%] w-[clamp(100px,25vw,360px)] z-30 overflow-hidden rounded-2xl ${baseTransition}`}
        data-name="Hero Image"
        style={{
          opacity: revealed ? 1 : 0,
          transform: revealed ? "translate(15px, 60px) rotate(0deg)" : "translate(15px, 150px) rotate(0deg)",
          transitionDuration: "1000ms",
          transitionTimingFunction: "cubic-bezier(0.25, 0.46, 0.45, 0.94)",
          transitionDelay: revealed ? "1100ms" : "0ms",
        }}
      >
        <img
          alt="Hero Graphic"
          className="w-[90%] h-auto object-cover pointer-events-none"
          src={imgGeminiGeneratedImageBnf70Cbnf70Cbnf71}
        />
      </div>
    </section>

  );
}
