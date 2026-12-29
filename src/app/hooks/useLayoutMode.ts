import { useEffect, useState } from "react";

/**
 * Shared responsive layout detection.
 *
 * - `phone`   — a phone-sized screen. On touch screens that is a short side under
 *               600px (phones in portrait or landscape); with a mouse it is a window
 *               narrower than 768px.
 * - `touch`   — primary input is a finger (no hover, coarse pointer), or a touch
 *               screen with no hovering pointer attached (iPad, Android tablets).
 * - `compact` — gets the fluid phone layout instead of the 1920×1080 desktop
 *               canvases. Only phones and phone-narrow windows do: tablets in
 *               portrait and landscape (iPad mini through iPad Pro, Android tablets)
 *               get the desktop design, with touch stand-ins for hover effects.
 */
export type LayoutMode = { compact: boolean; phone: boolean; touch: boolean };

export function getLayoutMode(): LayoutMode {
  if (typeof window === "undefined") return { compact: false, phone: false, touch: false };
  const w = window.innerWidth;
  const h = window.innerHeight;
  const mq = (q: string) => window.matchMedia?.(q).matches ?? false;
  const coarseOnly = mq("(hover: none) and (pointer: coarse)");
  // iPadOS reports a desktop UA, and with a trackpad attached it even reports
  // hover; maxTouchPoints still gives the touch screen away.
  const touchScreen = coarseOnly || (navigator.maxTouchPoints ?? 0) > 1 && !mq("(any-hover: hover) and (any-pointer: fine)") || isIPad();
  const touch = coarseOnly || touchScreen;
  const phone = touchScreen ? Math.min(w, h) < 600 : w < 768;
  return { compact: phone, phone, touch };
}

/** iPadOS 13+ Safari presents itself as a Mac; only a real iPad has a touch screen. */
function isIPad(): boolean {
  if (typeof navigator === "undefined") return false;
  return /iPad/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && (navigator.maxTouchPoints ?? 0) > 1);
}

export function useLayoutMode(): LayoutMode {
  const [mode, setMode] = useState<LayoutMode>(getLayoutMode);

  useEffect(() => {
    const update = () => {
      const next = getLayoutMode();
      setMode((prev) =>
        prev.compact === next.compact && prev.phone === next.phone && prev.touch === next.touch ? prev : next
      );
    };
    window.addEventListener("resize", update);
    window.addEventListener("orientationchange", update);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("orientationchange", update);
    };
  }, []);

  return mode;
}
