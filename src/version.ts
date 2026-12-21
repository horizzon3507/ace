import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export function readPackageVersion(relativePath = 'package.json', fallback = '0.0.0'): string {
  const candidates = [join(process.cwd(), relativePath)];
  if (relativePath === 'package.json') {
    candidates.push(fileURLToPath(new URL('../package.json', import.meta.url)));
  }
  for (let i = 0; i < candidates.length; i += 1) {
    try {
      const parsed = JSON.parse(readFileSync(candidates[i]!, 'utf8')) as { version?: string };
      if (parsed.version) return parsed.version;
    } catch {
    }
  }
  return fallback;
}

export function formatVersion(raw: string): string {
  const match = /^v?(\d+)\.(\d+)(?:\.(\d+))?(?:-([a-z]+))?$/i.exec(raw);
  if (!match) return raw;
  const patch = match[3];
  const base = patch && patch !== '0' ? `${match[1]}.${match[2]}.${patch}` : `${match[1]}.${match[2]}`;
  const channel = match[4];
  return channel ? `${base} (${channel[0]!.toUpperCase()}${channel.slice(1).toLowerCase()})` : base;
}

export const version: string = readPackageVersion();
