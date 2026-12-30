import { createSignal, onSettled } from "solid-js";

export function createStuckHeader() {
  const [stuck, setStuck] = createSignal(false);
  let pageTop: HTMLElement | undefined;

  onSettled(() => {
    if (!pageTop || !globalThis.IntersectionObserver) return;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry) setStuck(!entry.isIntersecting);
    });
    observer.observe(pageTop);
    return () => observer.disconnect();
  });

  return {
    stuckAttribute: () => (stuck() ? "" : undefined),
    pageTopRef: (element: HTMLElement) => {
      pageTop = element;
    },
  };
}
