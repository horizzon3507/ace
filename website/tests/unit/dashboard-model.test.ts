import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_GUILDS,
  LOG_CATEGORIES,
  mapApiConfigToGuild,
  normalizeAiRuntime,
  normalizeAuthState,
  normalizeGuildMemos,
  normalizeGuildResources,
  normalizePendingNewbies,
  parseDurationToMs,
  parseSavedGuilds,
  type GuildConfigApiResponse,
  type GuildSettings,
} from "../../src/home/dashboard-model";

function assertGuildContract(guild: GuildSettings): void {
  assert.equal(typeof guild.id, "string");
  assert.equal(typeof guild.name, "string");
  assert.ok(guild.prefix.length >= 1 && guild.prefix.length <= 10);
  assert.ok(["padrao", "curto", "tecnico"].includes(guild.ai.style));
  assert.ok(Number.isFinite(guild.ai.cooldownSec));
  assert.ok(guild.ai.cooldownSec >= 1 && guild.ai.cooldownSec <= 120);
  assert.ok(guild.ai.channels.every((id) => /^\d+$/.test(id)));
  for (const selection of Object.values(guild.autorole)) {
    assert.ok(selection === "off" || selection.every((id) => /^\d+$/.test(id)));
  }
  assert.ok(!guild.newbie.role || /^\d+$/.test(guild.newbie.role));
  assert.ok(parseDurationToMs(guild.newbie.duration) >= 60_000);
  assert.ok(parseDurationToMs(guild.newbie.duration) <= 30 * 86_400_000);
  assert.ok(["user", "all", "app"].includes(guild.newbie.target));
  assert.ok(guild.logs.disabled.every((id) => LOG_CATEGORIES.some((category) => category.id === id)));
  assert.ok(guild.logs.ignoredChannels.every((id) => /^\d+$/.test(id)));
  for (const id of Object.values(guild.logs.channels)) assert.ok(!id || /^\d+$/.test(id));
}

test("saved guild parsing falls back for malformed top-level values", () => {
  for (const raw of [null, "", "{", "{}", "[]", "42", "null"]) {
    assert.deepEqual(parseSavedGuilds(raw), DEFAULT_GUILDS);
  }
});

test("auxiliary API payloads reject malformed entries and preserve valid data", () => {
  for (const value of [null, [], false, "bad", 42]) {
    assert.equal(normalizeAiRuntime(value), null);
    assert.deepEqual(normalizePendingNewbies(value), { count: 0, entries: [] });
    assert.deepEqual(normalizeGuildMemos(value), []);
    assert.equal(normalizeGuildResources(value), null);
  }
  assert.equal(normalizeAiRuntime({ enabled: true, accountsCount: 1, models: {} }), null);
  assert.deepEqual(normalizeGuildMemos([null, "memo", 1]), ["memo"]);
  assert.deepEqual(normalizePendingNewbies({
    count: -1,
    entries: [null, { userId: "1", roleId: "2", expiresAt: 123 }, { userId: 1 }],
  }), { count: 1, entries: [{ userId: "1", roleId: "2", expiresAt: 123 }] });
  const resources = normalizeGuildResources({
    channels: [null, { id: "1", name: "geral", type: 0, position: 0 }],
    roles: [null, { id: "2", name: "Membro", color: 0, position: 1, managed: false }],
  });
  assert.equal(resources?.channels.length, 1);
  assert.equal(resources?.roles.length, 1);
  assert.throws(() => normalizeAuthState(null, "https://tryace.site"));
  const auth = normalizeAuthState({
    configured: true,
    authenticated: true,
    user: null,
    guilds: [null, { id: "1", name: "Guild", botPresent: true }],
  }, "https://tryace.site");
  assert.equal(auth.authenticated, false);
  assert.equal(auth.guilds.length, 1);
  assert.equal(auth.redirectUri, "https://tryace.site/api/auth/callback");
});

test("saved guild parsing preserves valid values and sanitizes nested contracts", () => {
  const [guild] = parseSavedGuilds(JSON.stringify([{
    id: "local",
    name: "Local",
    prefix: "!",
    ai: {
      enabled: false,
      style: "curto",
      cooldownSec: 9,
      channels: ["123", "123", "bad", 456],
    },
    autorole: { user: ["222", "bad"], app: "off", all: "invalid" },
    newbie: { enabled: true, role: "333", duration: "2h", target: "app" },
    logs: {
      enabled: true,
      channelId: "444",
      channels: { messages: "555", voice: "bad", unknown: "666" },
      disabled: ["voice", "voice", "unknown"],
      ignoredChannels: ["777", "bad"],
      ignoreBots: false,
    },
  }]))!;
  assert.equal(guild.id, "local");
  assert.equal(guild.ai.enabled, false);
  assert.deepEqual(guild.ai.channels, ["123"]);
  assert.deepEqual(guild.autorole.user, ["222"]);
  assert.deepEqual(guild.autorole.all, DEFAULT_GUILDS[0]!.autorole.all);
  assert.deepEqual(guild.logs.channels, { messages: "555" });
  assert.deepEqual(guild.logs.disabled, ["voice"]);
  assert.deepEqual(guild.logs.ignoredChannels, ["777"]);
  assertGuildContract(guild);
});

test("storage and API fuzzing never produces invalid guild contracts", () => {
  const values: unknown[] = [
    null, true, false, 0, -1, Number.NaN, Number.POSITIVE_INFINITY, "", "bad", [], {},
    [null, "123", 42], { enabled: "yes", channels: "123", cooldownSec: -50 },
  ];
  for (let index = 0; index < 240; index += 1) {
    const value = values[index % values.length];
    const candidate = {
      id: value,
      prefix: value,
      ai: value,
      autorole: value,
      newbie: value,
      logs: value,
      reactionRoles: value,
    };
    const [stored] = parseSavedGuilds(JSON.stringify([candidate]))!;
    assertGuildContract(stored);
    const api = mapApiConfigToGuild(
      { id: "guild", name: "Guild" },
      candidate as GuildConfigApiResponse,
    );
    assertGuildContract(api);
  }
  for (const value of values) {
    const api = mapApiConfigToGuild({ id: "guild", name: "Guild" }, value as GuildConfigApiResponse);
    assertGuildContract(api);
  }
});
