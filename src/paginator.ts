import { EmbedBuilder, Message, ReactionCollector } from '@fluxerjs/core';
import type { Embed } from 'yuzuha';
import type { AceContext } from './context.js';

// @external O coletor filtra e devolve votos pelo NOME do emoji, não pela tag.
const LEFT = 'arrowleftfill';
const RIGHT = 'arrowrightfill';
const HOME = 'home4fill';
const DEFAULT_LEFT_TAG = '<:arrowleftfill:1566639260100997120>';
const DEFAULT_RIGHT_TAG = '<:arrowrightfill:1566639126151700482>';
const DEFAULT_HOME_TAG = '<:home4fill:1570905409848344576>';
const NAMES = [LEFT, RIGHT, HOME];
const WANTED_NAMES = new Set(NAMES);
const DEFAULT_TIMEOUT_MS = 5 * 60_000;

export type PaginatorOptions = { timeoutMs?: number; startPage?: number; showHome?: boolean };

const safe = <T>(fn: () => Promise<T>): Promise<T | null> => Promise.resolve().then(fn).catch(() => null);

type Button = { name: string; tag: string };

const DEFAULT_BUTTONS: Record<string, Button> = Object.freeze({
  [LEFT]: Object.freeze({ name: LEFT, tag: DEFAULT_LEFT_TAG }),
  [RIGHT]: Object.freeze({ name: RIGHT, tag: DEFAULT_RIGHT_TAG }),
  [HOME]: Object.freeze({ name: HOME, tag: DEFAULT_HOME_TAG }),
});

function buttons(ctx: AceContext, showHome: boolean): Record<string, Button> {
  const leftTag = ctx.emoji.arrowLeft ?? DEFAULT_LEFT_TAG;
  const rightTag = ctx.emoji.arrowRight ?? DEFAULT_RIGHT_TAG;
  const homeTag = ctx.emoji.home ?? DEFAULT_HOME_TAG;
  if (showHome && leftTag === DEFAULT_LEFT_TAG && rightTag === DEFAULT_RIGHT_TAG && homeTag === DEFAULT_HOME_TAG) {
    return DEFAULT_BUTTONS;
  }
  const all: Record<string, Button> = {
    [LEFT]: { name: LEFT, tag: leftTag },
    [RIGHT]: { name: RIGHT, tag: rightTag },
  };
  if (showHome) all[HOME] = { name: HOME, tag: homeTag };
  return all;
}

function barFor(page: number, total: number, all: Record<string, Button>): Button[] {
  const bar: Button[] = [];
  if (page > 0) bar.push(all[LEFT]!);
  if (page < total - 1) bar.push(all[RIGHT]!);
  const home = all[HOME];
  if (home) bar.push(home);
  return bar;
}

const sameBar = (a: readonly Button[], b: readonly Button[]) =>
  a.length === b.length && a.every((button, i) => button.name === b[i]?.name);

// @external Embed da yuzuha usa iconURL: precisa do builder pra editar via Message nativa.
const media = (item: { url: string; description?: string }) =>
  item.description === undefined ? item.url : { url: item.url, description: item.description };

function toBuilder(e: Embed): EmbedBuilder {
  const b = new EmbedBuilder();
  if (e.url !== undefined) b.setURL(e.url);
  if (e.title !== undefined) b.setTitle(e.title);
  if (e.description !== undefined) b.setDescription(e.description);
  if (e.color !== undefined) b.setColor(e.color);
  if (e.timestamp !== undefined) b.setTimestamp(new Date(e.timestamp));
  if (e.author) {
    b.setAuthor({
      name: e.author.name,
      ...(e.author.url === undefined ? {} : { url: e.author.url }),
      ...(e.author.iconURL === undefined ? {} : { iconURL: e.author.iconURL }),
    });
  }
  if (e.fields) b.setFields(...e.fields);
  if (e.footer) {
    b.setFooter({
      text: e.footer.text,
      ...(e.footer.iconURL === undefined ? {} : { iconURL: e.footer.iconURL }),
    });
  }
  if (e.image) b.setImage(media(e.image));
  if (e.thumbnail) b.setThumbnail(media(e.thumbnail));
  return b;
}

type Ops = {
  react(tag: string): Promise<unknown>;
  edit(page: Embed): Promise<unknown>;
  removeReaction(tag: string, userID?: string): Promise<unknown>;
  wipe(): Promise<unknown>;
};

// @external Cada método da Message nativa é uma request só — sem fetchMessage prévio.
const nativeOps = (msg: Message): Ops => ({
  react: (tag) => msg.react(tag),
  edit: (page) => msg.edit({ embeds: [toBuilder(page)] }),
  removeReaction: (tag, userID) => msg.removeReaction(tag, userID),
  wipe: () => msg.removeAllReactions(),
});

async function makeOps(ctx: AceContext, id: string): Promise<Ops> {
  const msg = await safe(async () => {
    const client = ctx.client;
    if (!client?.isReady()) return null;
    const channel = await client.channels.resolve(ctx.channelID);
    if (!channel.isTextBased()) return null;
    return channel.messages.resolve(id);
  });
  if (!msg) {
    return {
      react: (tag: string) => ctx.react(tag, id),
      edit: (page: Embed) => ctx.edit(id, { embeds: [page] }),
      removeReaction: (tag, userID) =>
        ctx.resources.messages.removeReaction(ctx.channelID, id, tag, userID),
      wipe: () => ctx.resources.messages.clearReactions(ctx.channelID, id),
    };
  }
  return nativeOps(msg);
}

type Vote = { emoji: string; userID: string };
type VoteSource = { next(): Promise<Vote | null>; close(): void };

function nativeVotes(msg: Message, authorID: string, timeoutMs: number): VoteSource {
  const queue: (Vote | null)[] = [];
  let wake: (() => void) | undefined;
  const collector = new ReactionCollector(msg.client, msg.id, msg.channelId, {
    time: timeoutMs,
    filter: (reaction, user) =>
      user.id === authorID && WANTED_NAMES.has(reaction.emoji.name.toLowerCase()),
  });
  const push = (vote: Vote | null) => {
    queue.push(vote);
    const notify = wake;
    wake = undefined;
    notify?.();
  };
  collector.on('collect', (reaction, user) => {
    collector.collected.delete(`${user.id}:${reaction.emoji.id ?? reaction.emoji.name}`);
    push({ emoji: reaction.emoji.name.toLowerCase(), userID: user.id });
  });
  collector.on('end', () => push(null));
  return {
    next() {
      const vote = queue.shift();
      if (vote !== undefined) return Promise.resolve(vote);
      return new Promise<Vote | null>((resolve) => {
        wake = () => {
          wake = undefined;
          resolve(queue.shift() ?? null);
        };
      });
    },
    close: () => collector.stop('user'),
  };
}

function portVotes(ctx: AceContext, id: string, deadline: number): VoteSource {
  return {
    next() {
      const remaining = deadline - Date.now();
      if (remaining <= 0) return Promise.resolve(null);
      return safe(() =>
        ctx.resources.collectors.awaitReaction(ctx.channelID, id, NAMES, remaining, ctx.authorID));
    },
    close() {},
  };
}

async function place(ops: Ops, bar: Button[]): Promise<void> {
  for (const button of bar) await safe(() => ops.react(button.tag));
}

export async function startPaginator(ctx: AceContext, pages: readonly Embed[], { timeoutMs = DEFAULT_TIMEOUT_MS, startPage = 0, showHome = true }: PaginatorOptions = {}): Promise<void> {
  if (pages.length === 0) return;
  const start = Number.isInteger(startPage) ? Math.min(Math.max(startPage, 0), pages.length - 1) : 0;
  const raw = ctx.message?.raw;
  const sent = raw instanceof Message
    ? await safe(() => raw.reply({ embeds: [toBuilder(pages[start])] }, { ping: false }))
    : null;

  if (pages.length === 1) {
    if (!sent) await ctx.reply({ embeds: [pages[start]] });
    return;
  }
  const all = buttons(ctx, showHome);
  const bar = barFor(start, pages.length, all);
  if (sent) {
    const ops = nativeOps(sent);
    void watch(pages, all, ops, bar, nativeVotes(sent, ctx.authorID, timeoutMs), place(ops, bar), start);
    return;
  }

  const id = await ctx.reply({ embeds: [pages[start]] });
  const ops = await makeOps(ctx, id);
  await place(ops, bar);
  void watch(pages, all, ops, bar, portVotes(ctx, id, Date.now() + timeoutMs), Promise.resolve(), start);
}

async function watch(
  pages: readonly Embed[],
  all: Record<string, Button>,
  ops: Ops,
  bar: Button[],
  source: VoteSource,
  initialTail: Promise<unknown>,
  startPage: number,
): Promise<void> {
  let tail = initialTail;
  let page = startPage;
  let currentBar = bar;
  const warn = (error: unknown) => console.warn('[paginador] flip falhou:', error);
  try {
    for (;;) {
      const vote = await source.next();
      if (!vote) break;
      const clicked = all[vote.emoji];
      if (!clicked) continue;
      tail = tail.then(async () => {
        const target = clicked.name === LEFT ? Math.max(0, page - 1)
          : clicked.name === RIGHT ? Math.min(pages.length - 1, page + 1)
          : 0;
        if (target === page) {
          await safe(() => ops.removeReaction(clicked.tag, vote.userID));
          return;
        }
        const nextBar = barFor(target, pages.length, all);
        if (sameBar(currentBar, nextBar)) {
          const [editResult, removeResult] = await Promise.allSettled([
            ops.edit(pages[target]),
            ops.removeReaction(clicked.tag, vote.userID),
          ]);
          if (editResult?.status === 'rejected') {
            warn(editResult.reason);
            return;
          }
          if (removeResult?.status === 'rejected') warn(removeResult.reason);
        } else {
          try {
            await ops.edit(pages[target]);
          } catch (error) {
            warn(error);
            await safe(() => ops.removeReaction(clicked.tag, vote.userID));
            return;
          }
          await safe(() => ops.wipe());
          await place(ops, nextBar);
        }
        page = target;
        currentBar = nextBar;
      });
    }
  } finally {
    source.close();
    await tail;
    await safe(() => ops.wipe());
  }
}
