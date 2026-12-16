import type { SKRSContext2D } from 'yuzuha/canvas';
import {
  MAX_DIM,
  isRecord,
  toNum,
  toStr,
  clamp,
  resolveColor,
  withAlpha,
  formatCompactNumber,
  setFont,
  wrapText,
  drawRoundedRectPath,
} from './shared.js';
import type { ThemeTokens } from './shared.js';

type CardPair = { readonly label: string; readonly value: string };
type CardSection = { readonly title: string; readonly text: string };

function extractCardContent(args: Record<string, unknown>): {
  title: string;
  subtitle: string;
  badge: string;
  body: string;
  footer: string;
  stats: Record<string, unknown>[];
  bars: Record<string, unknown>[];
  pairs: CardPair[];
  bullets: string[];
  sections: CardSection[];
} {
  const title = toStr(args.title);
  const subtitle = toStr(args.subtitle);
  const badge = toStr(args.badge);
  const body = toStr(args.body ?? args.description);
  const footer = toStr(args.footer);
  const stats = Array.isArray(args.stats) ? args.stats.filter(isRecord).slice(0, 8) : [];
  const bars = Array.isArray(args.bars) ? args.bars.filter(isRecord).slice(0, 8) : [];

  const pairs: CardPair[] = [];
  if (Array.isArray(args.pairs)) {
    for (const p of args.pairs.slice(0, 12)) {
      if (!isRecord(p)) continue;
      const lbl = toStr(p.label ?? p.key ?? p.name);
      const val = toStr(p.value ?? p.val);
      if (lbl || val) pairs.push({ label: lbl, value: val });
    }
  } else if (isRecord(args.pairs)) {
    for (const [k, v] of Object.entries(args.pairs).slice(0, 12)) {
      pairs.push({ label: k, value: toStr(v) });
    }
  }

  const bullets: string[] = Array.isArray(args.bullets)
    ? args.bullets.slice(0, 12).map((b) => toStr(b)).filter(Boolean)
    : [];

  const sections: CardSection[] = [];
  if (Array.isArray(args.sections)) {
    for (const s of args.sections.slice(0, 6)) {
      if (typeof s === 'string' && s.trim()) {
        sections.push({ title: '', text: s.trim() });
        continue;
      }
      if (!isRecord(s)) continue;
      const sTitle = toStr(s.title ?? s.heading ?? s.label);
      const sText = Array.isArray(s.items)
        ? s.items.map((x) => `• ${toStr(x)}`).filter(Boolean).join('\n')
        : toStr(s.body ?? s.text ?? s.content);
      if (sTitle || sText) sections.push({ title: sTitle, text: sText });
    }
  }

  return { title, subtitle, badge, body, footer, stats, bars, pairs, bullets, sections };
}

export function estimateCardHeight(
  ctx: SKRSContext2D,
  width: number,
  theme: ThemeTokens,
  args: Record<string, unknown>,
): number {
  const c = extractCardContent(args);
  const pad = 36;
  const innerW = Math.max(120, width - (pad + 32) * 2);
  let y = pad + 26;

  if (c.badge) y += 38;
  if (c.title) {
    setFont(ctx, 28, 700, theme);
    y += wrapText(ctx, c.title, innerW, 2).length * 35;
  }
  if (c.subtitle) {
    setFont(ctx, 15, 400, theme);
    y += wrapText(ctx, c.subtitle, innerW, 2).length * 22;
  }
  y += 14;

  if (c.stats.length > 0) {
    const cols = Math.min(c.stats.length, 4);
    const rows = Math.ceil(c.stats.length / cols);
    y += rows * (88 + 14) + 6;
  }

  if (c.bars.length > 0) {
    y += c.bars.length * 44 + 4;
  }

  if (c.pairs.length > 0) {
    const pairRows = Math.ceil(c.pairs.length / 2);
    y += pairRows * 38 + 10;
  }

  if (c.bullets.length > 0) {
    setFont(ctx, 14, 400, theme);
    for (const b of c.bullets) {
      y += wrapText(ctx, b, innerW - 22, 2).length * 20 + 6;
    }
    y += 8;
  }

  if (c.sections.length > 0) {
    for (const sec of c.sections) {
      if (sec.title) y += 22;
      if (sec.text) {
        setFont(ctx, 14, 400, theme);
        y += wrapText(ctx, sec.text, innerW - 18, 4).length * 20;
      }
      y += 14;
    }
  }

  if (c.body) {
    setFont(ctx, 15, 400, theme);
    y += wrapText(ctx, c.body, innerW, 12).length * 22 + 8;
  }

  if (c.footer) y += 32;
  y += pad + 18;
  return clamp(Math.ceil(y), 480, MAX_DIM);
}

export function renderCardMode(
  ctx: SKRSContext2D,
  width: number,
  height: number,
  theme: ThemeTokens,
  args: Record<string, unknown>,
): string | null {
  const { title, subtitle, badge, body, footer, stats, bars, pairs, bullets, sections } = extractCardContent(args);
  const accent = resolveColor(args.accentColor ?? args.color, theme.palette[0]!);

  if (!title && !body && stats.length === 0 && bars.length === 0 && pairs.length === 0 && bullets.length === 0 && sections.length === 0) {
    return 'Informe pelo menos title, body, stats, bars, pairs, bullets ou sections para gerar o card.';
  }

  const pad = 36;
  ctx.save();
  ctx.shadowColor = theme.shadow;
  ctx.shadowBlur = 22;
  ctx.shadowOffsetY = 8;
  drawRoundedRectPath(ctx, pad, pad, width - pad * 2, height - pad * 2, 18);
  ctx.fillStyle = theme.surface;
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.strokeStyle = theme.border;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.restore();

  // Top accent strip
  drawRoundedRectPath(ctx, pad + 24, pad, width - pad * 2 - 48, 4, 2);
  ctx.fillStyle = accent;
  ctx.fill();

  let y = pad + 26;
  const innerX = pad + 32;
  const innerW = width - (pad + 32) * 2;
  const bottomSafe = height - pad - (footer ? 44 : 20);

  if (badge) {
    setFont(ctx, 12, 700, theme);
    const shortBadge = wrapText(ctx, badge, innerW - 24, 1)[0] ?? badge;
    const bw = ctx.measureText(shortBadge).width + 22;
    drawRoundedRectPath(ctx, innerX, y, bw, 26, 13);
    ctx.fillStyle = withAlpha(accent, 0.2);
    ctx.fill();
    ctx.fillStyle = accent;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(shortBadge, innerX + 11, y + 13);
    y += 38;
  }

  if (title) {
    setFont(ctx, 28, 700, theme);
    ctx.fillStyle = theme.text;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    for (const line of wrapText(ctx, title, innerW, 2)) {
      ctx.fillText(line, innerX, y);
      y += 35;
    }
  }
  if (subtitle) {
    setFont(ctx, 15, 400, theme);
    ctx.fillStyle = theme.muted;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    for (const line of wrapText(ctx, subtitle, innerW, 2)) {
      ctx.fillText(line, innerX, y + 2);
      y += 22;
    }
  }
  y += 14;

  if (stats.length > 0) {
    const cols = Math.min(stats.length, 4);
    const rows = Math.ceil(stats.length / cols);
    const gap = 14;
    const tileW = (innerW - gap * (cols - 1)) / cols;
    const tileH = 88;
    for (let i = 0; i < stats.length; i += 1) {
      const s = stats[i]!;
      const col = i % cols;
      const row = Math.floor(i / cols);
      const tx = innerX + col * (tileW + gap);
      const ty = y + row * (tileH + gap);
      const sColor = resolveColor(s.color, accent);

      drawRoundedRectPath(ctx, tx, ty, tileW, tileH, 12);
      ctx.fillStyle = theme.surfaceAlt;
      ctx.fill();
      ctx.strokeStyle = theme.border;
      ctx.lineWidth = 1;
      ctx.stroke();

      setFont(ctx, 12, 400, theme);
      ctx.fillStyle = theme.muted;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(wrapText(ctx, toStr(s.label ?? s.name ?? s.title), tileW - 24, 1)[0] ?? '', tx + 14, ty + 14);

      setFont(ctx, 24, 700, theme);
      ctx.fillStyle = sColor;
      const rawVal = s.value ?? s.val ?? s.number;
      const valStr = typeof rawVal === 'number' ? formatCompactNumber(rawVal) : toStr(rawVal);
      ctx.fillText(wrapText(ctx, valStr, tileW - 24, 1)[0] ?? '', tx + 14, ty + 36);

      const delta = toStr(s.delta ?? s.change ?? s.trend);
      if (delta) {
        setFont(ctx, 12, 700, theme);
        ctx.fillStyle = delta.startsWith('-') ? '#f43f5e' : '#34b878';
        ctx.fillText(wrapText(ctx, delta, tileW - 24, 1)[0] ?? delta, tx + 14, ty + 66);
      }
    }
    y += rows * (tileH + gap) + 6;
  }

  if (bars.length > 0) {
    for (let i = 0; i < bars.length; i += 1) {
      if (y > bottomSafe - 36) break;
      const b = bars[i]!;
      const bLabel = toStr(b.label ?? b.name, `Item ${i + 1}`);
      const val = toNum(b.value, 0);
      const max = Math.max(0.0001, toNum(b.max, 100));
      const pct = clamp(val / max, 0, 1);
      const bColor = resolveColor(b.color ?? b.fill, theme.palette[i % theme.palette.length]!);

      const valLabel = `${formatCompactNumber(val)} / ${formatCompactNumber(max)}`;
      setFont(ctx, 13, 700, theme);
      const valW = ctx.measureText(valLabel).width;
      ctx.fillStyle = theme.text;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      ctx.fillText(wrapText(ctx, bLabel, Math.max(60, innerW - valW - 14), 1)[0] ?? bLabel, innerX, y);

      ctx.textAlign = 'right';
      ctx.fillStyle = theme.muted;
      ctx.fillText(valLabel, innerX + innerW, y);

      y += 20;
      drawRoundedRectPath(ctx, innerX, y, innerW, 12, 6);
      ctx.fillStyle = theme.surfaceAlt;
      ctx.fill();
      if (pct > 0) {
        drawRoundedRectPath(ctx, innerX, y, Math.max(12, innerW * pct), 12, 6);
        ctx.fillStyle = bColor;
        ctx.fill();
      }
      y += 24;
    }
  }

  if (pairs.length > 0 && y < bottomSafe - 30) {
    const gap = 12;
    const colW = (innerW - gap) / 2;
    const rowH = 34;
    for (let i = 0; i < pairs.length; i += 1) {
      const col = i % 2;
      const row = Math.floor(i / 2);
      const px = innerX + col * (colW + gap);
      const py = y + row * (rowH + 6);
      if (py + rowH > bottomSafe) break;

      drawRoundedRectPath(ctx, px, py, colW, rowH, 8);
      ctx.fillStyle = theme.surfaceAlt;
      ctx.fill();
      ctx.strokeStyle = theme.border;
      ctx.lineWidth = 1;
      ctx.stroke();

      setFont(ctx, 12, 400, theme);
      ctx.fillStyle = theme.muted;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(wrapText(ctx, pairs[i]!.label, colW * 0.48, 1)[0] ?? '', px + 12, py + rowH / 2);

      setFont(ctx, 13, 700, theme);
      ctx.fillStyle = theme.text;
      ctx.textAlign = 'right';
      ctx.fillText(wrapText(ctx, pairs[i]!.value, colW * 0.48, 1)[0] ?? '', px + colW - 12, py + rowH / 2);
    }
    const pairRows = Math.ceil(pairs.length / 2);
    y += pairRows * (rowH + 6) + 8;
  }

  if (bullets.length > 0 && y < bottomSafe - 20) {
    setFont(ctx, 14, 400, theme);
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    for (const item of bullets) {
      if (y > bottomSafe - 18) break;
      ctx.beginPath();
      ctx.arc(innerX + 6, y + 8, 3.5, 0, Math.PI * 2);
      ctx.fillStyle = accent;
      ctx.fill();
      ctx.fillStyle = theme.text;
      const lines = wrapText(ctx, item, innerW - 22, 2);
      for (const ln of lines) {
        if (y > bottomSafe - 16) break;
        ctx.fillText(ln, innerX + 18, y);
        y += 20;
      }
      y += 6;
    }
    y += 6;
  }

  if (sections.length > 0 && y < bottomSafe - 24) {
    for (const sec of sections) {
      if (y > bottomSafe - 24) break;
      const secStartY = y;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';
      if (sec.title) {
        setFont(ctx, 14, 700, theme);
        ctx.fillStyle = accent;
        ctx.fillText(wrapText(ctx, sec.title, innerW - 18, 1)[0] ?? sec.title, innerX + 14, y);
        y += 21;
      }
      if (sec.text) {
        setFont(ctx, 14, 400, theme);
        ctx.fillStyle = theme.text;
        for (const ln of wrapText(ctx, sec.text, innerW - 18, 4)) {
          if (y > bottomSafe - 16) break;
          ctx.fillText(ln, innerX + 14, y);
          y += 20;
        }
      }
      // Left vertical accent rule for section
      drawRoundedRectPath(ctx, innerX, secStartY + 2, 3, Math.max(16, y - secStartY - 4), 1.5);
      ctx.fillStyle = withAlpha(accent, 0.7);
      ctx.fill();
      y += 12;
    }
  }

  if (body) {
    setFont(ctx, 15, 400, theme);
    ctx.fillStyle = theme.text;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    for (const line of wrapText(ctx, body, innerW, 12)) {
      if (y > bottomSafe - 18) break;
      ctx.fillText(line, innerX, y);
      y += 22;
    }
  }

  if (footer) {
    setFont(ctx, 12, 400, theme);
    ctx.fillStyle = theme.muted;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'bottom';
    ctx.fillText(wrapText(ctx, footer, innerW, 1)[0] ?? footer, innerX, height - pad - 18);
  }

  return null;
}

// ---------------------------------------------------------------------------
// 6. FREEFORM / OVERLAY OPS ENGINE (draw anything!)
// ---------------------------------------------------------------------------

