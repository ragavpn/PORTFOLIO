import { useEffect, useRef, type RefObject } from "react";

/**
 * Tracks whether an element is on (or near) the screen, WITHOUT re-rendering.
 * Animation loops read `visible.current` and simply skip their work while the
 * element is off-screen; they pick up from where they were when it scrolls back.
 */
export function useOnScreen<T extends Element>(target: RefObject<T | null>, rootMargin = "150px") {
  const visible = useRef(true);
  useEffect(() => {
    const el = target.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver(([entry]) => { visible.current = entry.isIntersecting; }, { rootMargin });
    io.observe(el);
    return () => io.disconnect();
  });
  return visible;
}
