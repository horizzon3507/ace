import type { ReactNode } from "react";
import { DitherBand, type DitherBandVariant } from "./dither-band";
import { HalftoneSky } from "./halftone-sky";
import { useHomeDark } from "./home-theme";

export function ArrowUpRightIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 14 14"
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M3.5 10.5 10.5 3.5M10.5 3.5H4.75M10.5 3.5v5.75"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

type SubpageHeroProps = {
  readonly seed: number;
  readonly kicker: string;
  readonly title: string;
  readonly titleId: string;
  readonly lede: ReactNode;
  readonly meta?: ReactNode;
};

export function SubpageHero({
  seed,
  kicker,
  title,
  titleId,
  lede,
  meta,
}: SubpageHeroProps) {
  const dark = useHomeDark();

  return (
    <section className="subpage-hero" aria-labelledby={titleId}>
      <div className="hero-sky" aria-hidden="true">
        <HalftoneSky
          seed={seed}
          mode="field"
          dark={dark}
          className="hero-halftone"
        />
      </div>
      <div className="hero-scrim" aria-hidden="true" />

      <div className="wrap subpage-inner">
        <p className="subpage-kicker">{kicker}</p>
        <h1 id={titleId}>{title}</h1>
        <p className="subpage-lede">{lede}</p>
        {meta && <div className="subpage-meta">{meta}</div>}
      </div>
    </section>
  );
}

export function PageBand({
  variant = "ridge",
  accent = false,
  compact = false,
}: {
  readonly variant?: DitherBandVariant;
  readonly accent?: boolean;
  readonly compact?: boolean;
}) {
  const dark = useHomeDark();

  return (
    <div
      className={compact ? "band band-compact" : "band"}
      aria-hidden="true"
    >
      <div className="band-dots">
        <DitherBand dark={dark} variant={variant} accent={accent} tone="body" />
      </div>
      {!compact && <div className="band-hatch" />}
    </div>
  );
}
