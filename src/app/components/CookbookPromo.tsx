import { useEffect, useState } from "react";
import { useLocation } from "react-router";
import { motion, AnimatePresence } from "motion/react";

/**
 * A small note in the bottom-right corner that points to the cookbook site.
 *
 * Once the loader and the hero's entrance have finished, a banner with a preview of
 * the cookbook's tray page slides in. After 5 seconds it shrinks into a small round
 * button. Pressing that button opens a popup with a link to the cookbook. Scrolling
 * the portfolio folds the banner or the popup back into the button.
 */
type Mode = "off" | "banner" | "mini" | "open";

const COOKBOOK = "/cooklikeanadultcuziguessyouareone/";
const HERO_ANIMS_MS = 2700; // the hero's title, text and character take ~2.5s after the loader lifts
const BANNER_MS = 5000;
const ease = [0.22, 1, 0.36, 1] as const;

export function CookbookPromo() {
  const { pathname } = useLocation();
  const [mode, setMode] = useState<Mode>("off");

  /* appear once the landing animations are done */
  useEffect(() => {
    let t = 0;
    const show = () => {
      clearTimeout(t);
      t = window.setTimeout(() => setMode((m) => (m !== "off" ? m : window.scrollY < window.innerHeight * 0.5 ? "banner" : "mini")), HERO_ANIMS_MS);
    };
    window.addEventListener("portfolioReady", show, { once: true });
    const fallback = window.setTimeout(show, 14000);
    return () => { window.removeEventListener("portfolioReady", show); clearTimeout(t); clearTimeout(fallback); };
  }, []);

  /* the banner folds into the button after 5 seconds */
  useEffect(() => {
    if (mode !== "banner") return;
    const t = window.setTimeout(() => setMode((m) => (m === "banner" ? "mini" : m)), BANNER_MS);
    return () => clearTimeout(t);
  }, [mode]);

  /* scrolling folds the banner or popup away; Escape closes the popup */
  useEffect(() => {
    if (mode !== "banner" && mode !== "open") return;
    const y0 = window.scrollY;
    const fold = () => setMode("mini");
    const onScroll = () => { if (Math.abs(window.scrollY - y0) > 8) fold(); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") fold(); };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("wheel", fold, { passive: true });
    window.addEventListener("touchmove", fold, { passive: true });
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("wheel", fold);
      window.removeEventListener("touchmove", fold);
      window.removeEventListener("keydown", onKey);
    };
  }, [mode]);

  if (pathname !== "/" || mode === "off") return null;

  const card = "fixed z-[40000] right-4 sm:right-6 bottom-[calc(16px+env(safe-area-inset-bottom))] sm:bottom-6 bg-[#090909] text-[#fffcf3] rounded-[18px] shadow-[0_18px_50px_rgba(0,0,0,0.35)] origin-bottom-right font-['Inter',sans-serif] cursor-none";

  return (
    <AnimatePresence mode="wait">
      {mode === "banner" && (
        <motion.div
          key="banner"
          role="complementary"
          aria-label="Cookbook site"
          data-cursor="dot-only"
          className={`${card} w-[min(300px,calc(100vw-32px))] p-[10px]`}
          initial={{ opacity: 0, y: 40, scale: 0.9 }}
          animate={{ opacity: 1, y: 0, scale: 1, transition: { duration: 0.6, ease } }}
          exit={{ opacity: 0, scale: 0.2, transition: { duration: 0.35, ease } }}
        >
          <button type="button" onClick={() => setMode("open")} className="block w-full text-left cursor-none" aria-label="Check out my cookbook site">
            <img src="/cookbook-preview.webp" alt="" className="block w-full aspect-[760/398] object-cover rounded-[11px]" />
            <span className="flex items-center justify-between gap-3 px-[6px] pt-[10px] pb-[4px] text-[15px] font-medium tracking-[-0.02em]">
              Check out my cookbook site
              <span aria-hidden="true" className="text-[#EFB22B] text-[18px] leading-none">↗</span>
            </span>
          </button>
          <Timer />
        </motion.div>
      )}

      {mode === "mini" && (
        <motion.button
          key="mini"
          type="button"
          data-cursor="dot-only"
          onClick={() => setMode("open")}
          aria-label="Check out my cookbook site"
          title="Check out my cookbook site"
          className="fixed z-[40000] right-4 sm:right-6 bottom-[calc(16px+env(safe-area-inset-bottom))] sm:bottom-6 w-[46px] h-[46px] rounded-full p-[3px] bg-[#090909] shadow-[0_8px_24px_rgba(0,0,0,0.3)] cursor-none"
          initial={{ opacity: 0, scale: 0.4 }}
          animate={{ opacity: 1, scale: 1, transition: { duration: 0.45, ease } }}
          exit={{ opacity: 0, scale: 0.4, transition: { duration: 0.2 } }}
          whileHover={{ scale: 1.08 }}
        >
          <img src="/cookbook-tray-thumb.webp" alt="" className="block w-full h-full rounded-full object-cover" />
          <span aria-hidden="true" className="absolute -top-[2px] -right-[2px] w-[12px] h-[12px] rounded-full bg-[#EFB22B] border-2 border-[#090909]" />
        </motion.button>
      )}

      {mode === "open" && (
        <motion.div
          key="open"
          role="dialog"
          aria-label="Check out my cookbook site"
          data-cursor="dot-only"
          className={`${card} w-[min(340px,calc(100vw-32px))] p-[12px]`}
          initial={{ opacity: 0, scale: 0.3 }}
          animate={{ opacity: 1, scale: 1, transition: { duration: 0.5, ease } }}
          exit={{ opacity: 0, scale: 0.3, transition: { duration: 0.3, ease } }}
        >
          <button
            type="button"
            onClick={() => setMode("mini")}
            aria-label="Close"
            className="absolute top-[20px] right-[20px] z-10 w-[30px] h-[30px] rounded-full bg-[#090909]/80 text-[#fffcf3] text-[18px] leading-none flex items-center justify-center cursor-none"
          >
            ×
          </button>
          <img src="/cookbook-preview.webp" alt="The tray page of the cookbook site" className="block w-full aspect-[760/398] object-cover rounded-[12px]" />
          <div className="px-[6px] pt-[14px] pb-[6px]">
            <p className="m-0 text-[19px] font-medium tracking-[-0.03em] leading-[1.15]">Check out my cookbook site</p>
            <p className="m-0 mt-[6px] text-[13.5px] font-light text-[#fffcf3]/70 leading-[1.4]">
              Cook like an adult, cuz I guess you are one. Recipes from reels I've saved, and a tray that tells you what you can cook.
            </p>
            <a
              href={COOKBOOK}
              className="mt-[14px] flex items-center justify-center gap-2 w-full h-[44px] rounded-full bg-[#EFB22B] text-[#090909] text-[15px] font-medium tracking-[-0.02em] no-underline hover:bg-[#f5c552] transition-colors cursor-none"
            >
              Open the cookbook <span aria-hidden="true">↗</span>
            </a>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** a thin line along the banner's bottom that runs out over the 5 seconds */
function Timer() {
  return (
    <motion.span
      aria-hidden="true"
      className="absolute left-[16px] right-[16px] bottom-[5px] h-[2px] rounded-full bg-[#EFB22B] origin-left"
      initial={{ scaleX: 1 }}
      animate={{ scaleX: 0, transition: { duration: BANNER_MS / 1000, ease: "linear" } }}
    />
  );
}
