import { convertUnit, evaluateMath } from './tools/calc.js';

const HTTP_URL_RE = /^https?:\/\//i;
const EXTRACT_URL_RE = /\bhttps?:\/\/[a-z0-9.-]+[^\s<>]*/i;
const TRAILING_URL_PUNCT_RE = /[.,);!?]+$/;

const FAST_CALC_PREFIX_RE =
  /^(?:quanto\s+(?:e|é|da|dá)|calcula|calcule|calcular|converta|converte|converter)\s+/i;
const FAST_CALC_TRAILING_RE = /[?!.\s]+$/;
const FAST_CONVERT_RE =
  /^([+-]?\d+(?:[.,]\d+)?)\s*(?:graus?\s+)?(°?[a-zA-ZçÇáàâãéêíóôõúü]+)\s+(?:para|pra|em|to|in)\s+(?:graus?\s+)?(°?[a-zA-ZçÇáàâãéêíóôõúü]+)$/i;
const FAST_MATH_OPERATOR_RE =
  /[+\-*×÷/^%!]|(?:\b(?:sqrt|cbrt|abs|sin|cos|tan|asin|acos|atan|log|ln|log2|exp|pow|min|max|round|floor|ceil)\s*\()/i;

function formatFastNumberPtBr(value: number, formatted: string): string {
  if (
    Number.isInteger(value) ||
    Math.abs(value) >= 1e15 ||
    (value !== 0 && Math.abs(value) < 1e-6)
  ) {
    return formatted;
  }
  const rounded = Number(value.toFixed(6));
  return String(rounded).replace('.', ',');
}

export function tryFastCalculate(prompt: string): { readonly reply: string } | null {
  const cleaned = prompt
    .trim()
    .replace(FAST_CALC_PREFIX_RE, '')
    .replace(FAST_CALC_TRAILING_RE, '')
    .trim();
  if (!cleaned || cleaned.length > 160 || cleaned.includes('\n')) {
    return null;
  }

  const convMatch = FAST_CONVERT_RE.exec(cleaned);
  if (convMatch) {
    const num = Number(convMatch[1]!.replace(',', '.'));
    if (Number.isFinite(num)) {
      try {
        const res = convertUnit(num, convMatch[2]!, convMatch[3]!);
        const spaceIdx = res.formatted.indexOf(' ');
        const unitLabel = spaceIdx !== -1 ? res.formatted.slice(spaceIdx) : '';
        const numberText = formatFastNumberPtBr(
          res.value,
          spaceIdx !== -1 ? res.formatted.slice(0, spaceIdx) : res.formatted,
        );
        return { reply: `dá ${numberText}${unitLabel}` };
      } catch {
        return null;
      }
    }
  }

  if (!FAST_MATH_OPERATOR_RE.test(cleaned)) {
    return null;
  }

  try {
    const res = evaluateMath(cleaned);
    return { reply: `dá ${formatFastNumberPtBr(res.value, res.formatted)}` };
  } catch {
    return null;
  }
}

export function extractFirstUrl(text: string): string | null {
  const match = EXTRACT_URL_RE.exec(text);
  if (!match?.[0]) return null;
  const cleaned = match[0].replace(TRAILING_URL_PUNCT_RE, '');
  return HTTP_URL_RE.test(cleaned) ? cleaned : null;
}
