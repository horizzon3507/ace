import { useLayoutEffect, useRef } from "react";

const batchDelay = (order: number) => Math.round(520 * (1 - 0.8 ** order));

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
      entering.forEach((entry, order) => {
        observer.unobserve(entry.target);
        if (!(entry.target instanceof HTMLElement)) return;
        entry.target.style.setProperty("--reveal-delay", `${batchDelay(order)}ms`);
        entry.target.dataset.reveal = "shown";
      });
    },
    { rootMargin: "0px 0px -12% 0px" },
  );
  sharedObserver = observer;
  return observer;
}

export function useReveal<T extends HTMLElement>() {
  const ref = useRef<T | null>(null);

  useLayoutEffect(() => {
    const node = ref.current;
    if (!node || typeof IntersectionObserver === "undefined") return;
    if (node.dataset.reveal === "shown") return;
    node.dataset.reveal = "pending";
    const observer = revealObserver();
    observer.observe(node);
    return () => observer.unobserve(node);
  }, []);

  return ref;
}
