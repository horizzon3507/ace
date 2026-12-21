import { BLINK_MS, blinkWeight } from "./ace-blink";
import { useEffect, useState } from "react";
import { aceBrandHex } from "@/brand/ace-brand";
import { aceStaticEyePaths } from "./ace-eyes";
import { cancelAnimation, scheduleAnimation } from "./animation-scheduler";

export function AceStaticSvg({
  color = aceBrandHex.blue,
  size = 32,
  className,
  decorative = true,
  blinkAt = 0,
}: {
  readonly color?: string;
  readonly size?: number;
  readonly className?: string;
  readonly decorative?: boolean;
  readonly blinkAt?: number;
}) {
  const [blink, setBlink] = useState(0);

  useEffect(() => {
    if (!blinkAt || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const tick = (now: number) => {
      const elapsed = now - blinkAt;
      setBlink(blinkWeight(elapsed));
      if (elapsed < BLINK_MS) scheduleAnimation(tick);
    };
    scheduleAnimation(tick);
    return () => cancelAnimation(tick);
  }, [blinkAt]);

  return (
    <svg className={className} viewBox="0 0 100 100" width={size} height={size}
      role={decorative ? undefined : "img"} aria-hidden={decorative ? true : undefined}
      aria-label={decorative ? undefined : "Ace em SVG"}
      style={{ display: "block", maxWidth: "100%", height: "auto" }}>
      <circle cx={50} cy={50} r={44} fill={color} />
      {aceStaticEyePaths(1 - 0.93 * blink).map((d, i) => (
        <path key={i} d={d} fill={aceBrandHex.eye} />
      ))}
    </svg>
  );
}
