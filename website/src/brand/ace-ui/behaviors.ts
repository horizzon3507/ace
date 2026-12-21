import { useLayoutEffect, useRef, type ButtonHTMLAttributes, type KeyboardEvent } from "react";

type ButtonEvents = ButtonHTMLAttributes<HTMLButtonElement>;

export function useRepeatPress(action: () => void, disabled: boolean): ButtonEvents {
  const latest = useRef(action);
  const repeated = useRef(false);
  const cancel = useRef(() => {});
  useLayoutEffect(() => { latest.current = action; });
  useLayoutEffect(() => () => cancel.current(), [disabled]);

  return {
    onPointerDown(event) {
      if (disabled || !event.isPrimary || event.button !== 0) return;
      cancel.current();
      repeated.current = false;
      const button = event.currentTarget;
      button.setPointerCapture(event.pointerId);
      let count = 0;
      const tick = () => {
        if (button.disabled || !button.isConnected) return cancel.current();
        repeated.current = true;
        timer = setTimeout(tick, ++count < 8 ? 115 : 55);
        latest.current();
      };
      let timer = setTimeout(tick, 400);
      const stop = () => {
        clearTimeout(timer);
        window.removeEventListener("blur", stop);
        document.removeEventListener("visibilitychange", stop);
      };
      cancel.current = stop;
      window.addEventListener("blur", stop);
      document.addEventListener("visibilitychange", stop);
    },
    onPointerMove(event) {
      if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
      const box = event.currentTarget.getBoundingClientRect();
      if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) {
        cancel.current();
        repeated.current = true;
      }
    },
    onPointerUp: () => cancel.current(),
    onPointerCancel: () => cancel.current(),
    onLostPointerCapture: () => cancel.current(),
    onContextMenu: event => event.preventDefault(),
    onClick(event) {
      if (!event.detail || !repeated.current) action();
    },
  };
}

export function useSwitchDrag(set: (checked: boolean) => void): ButtonEvents {
  const start = useRef<number | null>(null);
  const dragged = useRef(false);
  return {
    onPointerDown(event) {
      if (!event.isPrimary || event.button !== 0) return;
      dragged.current = false;
      start.current = event.clientX;
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    onLostPointerCapture() { start.current = null; },
    onPointerUp(event) {
      if (start.current === null || !event.isPrimary) return;
      const delta = event.clientX - start.current;
      start.current = null;
      if (Math.abs(delta) < 9) return;
      dragged.current = true;
      set(getComputedStyle(event.currentTarget).direction === "rtl" ? delta < 0 : delta > 0);
    },
    onClickCapture(event) {
      if (dragged.current && event.detail) event.stopPropagation();
    },
  };
}

export function navigateGroup(event: KeyboardEvent, group: string, selector: string, activate = false) {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.defaultPrevented) return;
  const root = event.currentTarget.closest(group);
  if (!root) return;
  const items = [...root.querySelectorAll<HTMLElement>(selector)].filter(item => item.closest(group) === root);
  const current = items.indexOf(event.currentTarget as HTMLElement);
  if (current < 0) return;
  let index: number;
  switch (event.key) {
    case "Home": index = 0; break;
    case "End": index = items.length - 1; break;
    case "ArrowDown": if (activate) return; index = (current + 1) % items.length; break;
    case "ArrowUp": if (activate) return; index = (current + items.length - 1) % items.length; break;
    default: return;
  }
  event.preventDefault();
  items[index].focus();
  if (activate) items[index].click();
}
