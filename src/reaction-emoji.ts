const CUSTOM_TAG_RE = /^<(a?):(\w+):(\d+)>$/;
const CUSTOM_KEY_RE = /^(a:)?(\w+):(\d+)$/;
const SHORTCODE_RE = /^:\w+:$/;
const NO_SPACE_OR_CONTROL_RE = /[\s\x00-\x1f]/u;

export type ReactionEmojiPayload = {
  id?: string;
  name?: string;
  animated?: boolean;
};

export function parseReactionEmojiInput(raw: string | undefined): string | undefined {
  const input = (raw ?? '').trim();
  if (!input || input.length > 128 || SHORTCODE_RE.test(input) || NO_SPACE_OR_CONTROL_RE.test(input)) return undefined;
  const tag = CUSTOM_TAG_RE.exec(input);
  if (tag) return `${tag[1] ? 'a:' : ''}${tag[2]}:${tag[3]}`;
  const direct = CUSTOM_KEY_RE.exec(input);
  if (direct) return `${direct[1] ?? ''}${direct[2]}:${direct[3]}`;
  return input;
}

export function reactionEmojiKey(emoji: ReactionEmojiPayload | null | undefined): string | undefined {
  if (!emoji || typeof emoji.name !== 'string' || !emoji.name) return undefined;
  if (typeof emoji.id === 'string' && emoji.id) {
    return `${emoji.animated ? 'a:' : ''}${emoji.name}:${emoji.id}`;
  }
  return emoji.name;
}

export function reactionEmojiTag(key: string): string {
  const custom = CUSTOM_KEY_RE.exec(key);
  if (!custom) return key;
  return `<${custom[1] ? 'a' : ''}:${custom[2]}:${custom[3]}>`;
}

export function reactionEmojiIdentity(key: string): string {
  const custom = CUSTOM_KEY_RE.exec(key);
  return custom ? `custom:${custom[3]}` : `unicode:${key}`;
}

export function sameReactionEmoji(left: string, right: string): boolean {
  if (left === right) return true;
  const custom = CUSTOM_KEY_RE.exec(left);
  return custom !== null && custom[3] === CUSTOM_KEY_RE.exec(right)?.[3];
}
