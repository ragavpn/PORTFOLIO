import { useEffect, useState } from "react";

/**
 * Shared responsive layout detection.
 *
 * - `phone`   — viewport narrower than 768px.
 * - `touch`   — primary input is a finger (no hover, coarse pointer).
 * - `compact` — anything that should NOT get the 1920×1080 desktop canvases:
 *               phones, portrait tablets, narrow windows and touch-only devices.
 *               Desktop browsers with a mouse at ≥1024px landscape keep the
 *               original desktop experience untouched.
 */
export type LayoutMode = { compact: boolean; phone: boolean; touch: boolean };

export function getLayoutMode(): LayoutMode {
  if (typeof window === "undefined") return { compact: false, phone: false, touch: false };
  const w = window.innerWidth;
  const h = window.innerHeight;
  const touch = window.matchMedia?.("(hover: none) and (pointer: coarse)").matches ?? false;
  const phone = w < 768;
  const compact = w < 1024 || (h > w && w < 1200) || touch;
  return { compact, phone, touch };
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
