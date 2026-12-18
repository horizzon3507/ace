import ts from 'typescript';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const EXCLUDE = /^(node_modules\/|dist\/|dist-estudio\/|website\/dist\/|website\/node_modules\/|website\/\.agents\/|brand\/skills\/|\.git\/|\.tmp\/|data\/)/;
const EXT = /\.(ts|tsx|js|mjs|cjs|css|html)$/;
const ALLOW_DIRECTIVE = /^(?:@external\b|@license\b|@preserve\b|@ts-(?:expect-error|ignore|nocheck|check)\b|@vite-ignore\b|@__PURE__\b|@jsx(?:ImportSource|Frag|Runtime)?\b|eslint-(?:disable|enable|env|ignore)\b|biome-ignore\b|prettier-ignore\b|webpackIgnore\b|v8 ignore\b|c8 ignore\b|istanbul ignore\b|sourceMappingURL\b|sourceURL\b)/;

function listFiles() {
  const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8' }).split('\n');
  return [...new Set(files)]
    .filter((f) => f && EXT.test(f) && !EXCLUDE.test(f))
    .filter((f) => { try { readFileSync(f); return true; } catch { return false; } });
}

function tsComments(file, text, base = 0) {
  const kind = file.endsWith('.tsx') ? ts.ScriptKind.TSX : /\.(js|mjs|cjs)$/.test(file) ? ts.ScriptKind.JS : ts.ScriptKind.TS;
  const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, kind);
  const seen = new Set();
  const comments = [];
  const add = (ranges) => {
    if (!ranges) return;
    for (const r of ranges) {
      if (seen.has(r.pos)) continue;
      seen.add(r.pos);
      comments.push({ pos: base + r.pos, end: base + r.end });
    }
  };
  const visit = (node) => {
    add(ts.getLeadingCommentRanges(text, node.pos));
    add(ts.getTrailingCommentRanges(text, node.end));
    for (const child of node.getChildren(sf)) visit(child);
  };
  visit(sf);
  add(ts.getLeadingCommentRanges(text, text.length));
  return comments;
}

function cssComments(text, base = 0) {
  const comments = [];
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    if (ch === '"' || ch === "'") {
      const q = ch;
      i++;
      while (i < text.length && text[i] !== q) { if (text[i] === '\\') i++; i++; }
      i++;
      continue;
    }
    if (ch === '/' && text[i + 1] === '*') {
      const start = i;
      const end = text.indexOf('*/', i + 2);
      const stop = end < 0 ? text.length : end + 2;
      comments.push({ pos: base + start, end: base + stop });
      i = stop;
      continue;
    }
    i++;
  }
  return comments;
}

function htmlComments(text) {
  const comments = [];
  const lower = text.toLowerCase();
  let i = 0;
  while (i < text.length) {
    const nextComment = text.indexOf('<!--', i);
    const nextScript = lower.indexOf('<script', i);
    const nextStyle = lower.indexOf('<style', i);
    const candidates = [nextComment, nextScript, nextStyle].filter((n) => n >= 0);
    if (candidates.length === 0) break;
    const at = Math.min(...candidates);
    if (at === nextComment) {
      const end = text.indexOf('-->', at + 4);
      const stop = end < 0 ? text.length : end + 3;
      comments.push({ pos: at, end: stop });
      i = stop;
      continue;
    }
    if (at === nextScript) {
      const openEnd = text.indexOf('>', at);
      if (openEnd < 0) break;
      const close = lower.indexOf('</script', openEnd + 1);
      const bodyEnd = close < 0 ? text.length : close;
      comments.push(...tsComments('inline.js', text.slice(openEnd + 1, bodyEnd), openEnd + 1));
      i = close < 0 ? text.length : (text.indexOf('>', close) + 1 || text.length);
      continue;
    }
    if (at === nextStyle) {
      const openEnd = text.indexOf('>', at);
      if (openEnd < 0) break;
      const close = lower.indexOf('</style', openEnd + 1);
      const bodyEnd = close < 0 ? text.length : close;
      comments.push(...cssComments(text.slice(openEnd + 1, bodyEnd), openEnd + 1));
      i = close < 0 ? text.length : (text.indexOf('>', close) + 1 || text.length);
      continue;
    }
  }
  return comments;
}

function allowed(raw) {
  if (raw.startsWith('#!')) return true;
  if (/^\/\/\/\s*<reference\s+/.test(raw)) return true;
  let body = raw;
  if (body.startsWith('//')) body = body.slice(2);
  else if (body.startsWith('/*')) body = body.slice(2).replace(/\*\/$/, '');
  else if (body.startsWith('<!--')) body = body.slice(4).replace(/-->$/, '');
  body = body
    .split('\n')
    .map((line) => line.trim().replace(/^\*+\s?/, ''))
    .join(' ')
    .trim();
  if (/^SPDX-License-Identifier:/.test(body)) return true;
  return ALLOW_DIRECTIVE.test(body);
}

const violations = [];
for (const file of listFiles()) {
  const text = readFileSync(file, 'utf8');
  const isCss = file.endsWith('.css');
  const isHtml = file.endsWith('.html');
  const comments = isCss ? cssComments(text) : isHtml ? htmlComments(text) : tsComments(file, text);
  for (const c of comments) {
    const raw = text.slice(c.pos, c.end);
    if (allowed(raw)) continue;
    const line = text.slice(0, c.pos).split('\n').length;
    violations.push({ file, line, raw: raw.replace(/\s+/g, ' ').slice(0, 120) });
  }
}

if (violations.length > 0) {
  for (const v of violations) console.error(`${v.file}:${v.line}: comment without @external/@license/directive: ${v.raw}`);
  console.error(`\n${violations.length} forbidden comment(s). Keep only license headers, lint/type directives, or comments marked @external for behavior outside our control.`);
  process.exit(1);
}
console.log('comments: ok');
