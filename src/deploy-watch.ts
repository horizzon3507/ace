import { execSync } from 'node:child_process';

const REQUEST_TIMEOUT_MS = 10_000;
const GITHUB_SLUG_RE = /^(?:(?:https?|ssh|git):\/\/(?:[^/@]+@)?|git@)?github\.com[/:]([\w.-]+\/[\w.-]+?)(?:\.git)?\/?$/i;

export function parseGitHubSlug(url: string): string | undefined {
  return GITHUB_SLUG_RE.exec(url)?.[1];
}

function git(args: string): string | undefined {
  try {
    return execSync(`git ${args}`, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() || undefined;
  } catch {
    return undefined;
  }
}

function remoteSlug(): string | undefined {
  const url = git('remote get-url origin');
  return url ? parseGitHubSlug(url) : undefined;
}

async function remoteSha(slug: string, branch: string, etag?: string): Promise<{ sha?: string; etag?: string }> {
  const res = await fetch(`https://api.github.com/repos/${slug}/commits/${branch}`, {
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    headers: {
      'User-Agent': 'ace-deploy-watch',
      Accept: 'application/vnd.github+json',
      ...(etag ? { 'If-None-Match': etag } : {}),
    },
  });
  const nextEtag = res.headers.get('etag') ?? etag;
  if (!res.ok) {
    await res.body?.cancel();
    return { etag };
  }
  const body = await res.json() as { sha?: string };
  return { sha: body.sha, etag: nextEtag };
}

export function watchDeploys(onDeploy: () => void): void {
  const slug = remoteSlug();
  const branch = git('rev-parse --abbrev-ref HEAD');
  if (!slug || !branch || branch === 'HEAD') return;
  let etag: string | undefined;
  let baseline: string | undefined;
  let inFlight = false;
  const tick = async () => {
    if (inFlight) return;
    inFlight = true;
    try {
      baseline ??= git('rev-parse HEAD');
      const result = await remoteSha(slug, branch, etag);
      etag = result.etag;
      if (result.sha && baseline && result.sha !== baseline) onDeploy();
    } catch {
    } finally {
      inFlight = false;
    }
  };
  void tick();
  const interval = Number(process.env.DEPLOY_POLL_SECONDS) * 1000;
  setInterval(tick, interval >= 1000 && interval <= 2_147_483_647 ? interval : 60_000).unref();
}
