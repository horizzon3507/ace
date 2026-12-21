import { useLayoutEffect, useRef } from "react";

const batchDelay = (order: number) => Math.round(520 * (1 - 0.8 ** order));

const revealed = new Set<string>();
let sharedObserver: IntersectionObserver | null = null;

function revealObserver(): IntersectionObserver {
  if (sharedObserver) return sharedObserver;
  const observer = new IntersectionObserver(
    (entries) => {
      const entering = entries
        .filter((entry) => entry.isIntersecting)
        .sort(
          (a, b) =>
            a.boundingClientRect.top - b.boundingClientRect.top ||
            a.boundingClientRect.left - b.boundingClientRect.left,
        );
      let order = 0;
      for (const entry of entering) {
        observer.unobserve(entry.target);
        const node = entry.target;
        if (!(node instanceof HTMLElement) || !node.dataset.revealKey) continue;
        revealed.add(node.dataset.revealKey);
        if (entry.boundingClientRect.top < 0) {
          node.dataset.reveal = "seen";
          continue;
        }
        node.style.setProperty("--reveal-delay", `${batchDelay(order++)}ms`);
        node.dataset.reveal = "shown";
      }
    },
    // @preserve Include skipped sections above the viewport when jumping to an anchor.
    { rootMargin: "10000% 0px 0px 0px" },
  );
  sharedObserver = observer;
  return observer;
}

export function useReveal<T extends HTMLElement>(key: string) {
  const ref = useRef<T | null>(null);

  useLayoutEffect(() => {
    const node = ref.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    node.dataset.revealKey = key;
    if (revealed.has(key)) {
      node.dataset.reveal = "seen";
      return;
    }
    node.dataset.reveal = "pending";
    const observer = revealObserver();
    observer.observe(node);
    return () => observer.unobserve(node);
  }, [key]);

  return ref;
}
