import { defineCommand, embed } from 'yuzuha';
import { credentialProvider, loadAiConfig, summarizeAiProviders } from '../src/ai/config.js';
import {
  clearChannelMemory,
  clearGuildMemory,
  clearUserMemory,
  readChannelSummary,
  readGuildMemos,
  readUserMemos,
} from '../src/ai/memory.js';
import { brand as palette } from '../src/brand.js';
import { parseChannelRef } from '../src/channel-lock.js';
import {
  guildAiConfig,
  MAX_GUILD_AI_CHANNELS,
  MAX_GUILD_AI_COOLDOWN_SEC,
  MIN_GUILD_AI_COOLDOWN_SEC,
  normalizeGuildAiConfig,
  setGuildAiCache,
  type GuildAiConfig,
  type GuildAiStyle,
} from '../src/guild-ai.js';
import { guildPrefix } from '../src/guild-prefix.js';
import { brand, prefix } from '../src/live.js';
import { shortModelName } from '../src/metrics.js';
import { betaOnly } from '../src/guild-beta.js';

const ADMIN_BIT = 0x8n;
const MANAGE_GUILD_BIT = 0x20n;

const ON_RE = /^(on|ligar|ligado|ativar|ativo|enable|sim|true|1)$/i;
const OFF_RE = /^(off|desligar|desligado|desativar|inativo|disable|n[aã]o|false|0)$/i;
const RESET_RE = /^(reset|padr[aã]o|default|limpar|todos|all)$/i;

const STYLE_ALIASES: Readonly<Record<string, GuildAiStyle>> = Object.freeze({
  padrao: 'padrao',
  default: 'padrao',
  normal: 'padrao',
  curto: 'curto',
  curta: 'curto',
  rapido: 'curto',
  direto: 'curto',
  tecnico: 'tecnico',
  dev: 'tecnico',
  profundo: 'tecnico',
});

type Toggle = 'canvas' | 'web' | 'memory' | 'bots';

const TOGGLES: Readonly<Record<string, Toggle>> = {
  canvas: 'canvas',
  imagens: 'canvas',
  imagem: 'canvas',
  web: 'web',
  pesquisa: 'web',
  memoria: 'memory',
  bots: 'bots',
};

const TOGGLE_LABELS: Record<Toggle, string> = {
  canvas: 'Canvas (imagens e gráficos)',
  web: 'Pesquisa web',
  bots: 'Respostas a outros bots',
  memory: 'Memória persistente',
};

const STYLE_LABELS: Readonly<Record<GuildAiStyle, string>> = Object.freeze({
  padrao: 'padrão',
  curto: 'curto',
  tecnico: 'técnico',
});

const normalizeArg = (raw?: string): string =>
  (raw ?? '')
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

type PermissionCheckContext = {
  readonly authorID: string;
  readonly resources: {
    readonly users: {
      guild(guildID: string): Promise<{ ownerID: string }>;
      member(guildID: string, userID: string): Promise<{ permissions: string }>;
    };
  };
};

async function hasManageGuild(ctx: PermissionCheckContext, guildID: string): Promise<boolean> {
  try {
    const [guild, member] = await Promise.all([
      ctx.resources.users.guild(guildID),
      ctx.resources.users.member(guildID, ctx.authorID),
    ]);
    if (guild.ownerID === ctx.authorID) return true;
    const perms = BigInt(member.permissions);
    return (perms & ADMIN_BIT) !== 0n || (perms & MANAGE_GUILD_BIT) !== 0n;
  } catch {
    return false;
  }
}

function formatToggle(value: boolean): string {
  return value ? 'ligado' : 'desligado';
}

function formatChannels(channels?: readonly string[]): string {
  if (!channels || channels.length === 0) return 'todos os canais';
  return channels.map((id) => `<#${id}>`).join(' ');
}

function memoFields(name: string, items: readonly string[]) {
  const fields: { name: string; value: string; inline: boolean }[] = [];
  let value = '';
  for (let i = 0; i < Math.min(items.length, 10); i++) {
    const line = `${i + 1}. ${items[i]}`;
    if (value.length + line.length + 1 > 1_024) {
      fields.push({ name, value, inline: false });
      value = '';
    }
    value = value ? `${value}\n${line}` : line;
  }
  fields.push({ name, value: value || '_nenhuma salva ainda._', inline: false });
  return fields;
}

export default defineCommand({
  name: 'agente',
  description: 'Mostra informações e configura o agente de IA no servidor.',
  aliases: Object.freeze([
    'agent',
    'ia',
    'ai',
    'botia',
    'configagente',
    'agenteconfig',
    'aiinfo',
  ]) as string[],
  cooldown: 3_000,
  checks: Object.freeze([betaOnly]) as import('yuzuha').CommandCheck[],
  examples: Object.freeze([
    'agente',
    'agente modelos',
    'agente off',
    'agente canais #ia',
    'agente cooldown 10',
    'agente estilo curto',
    'agente bots off',
    'agente memorias',
    'agente limpar eu',
  ]) as string[],
  async run(ctx) {
    const guildID = ctx.guildID;
    const p = (await guildPrefix(guildID)) ?? prefix();
    const [actionRaw, ...rest] = ctx.tokens;
    const action = normalizeArg(actionRaw);

    const readMemory = () => Promise.all([
      readUserMemos(ctx.authorID),
      readGuildMemos(guildID),
      readChannelSummary(ctx.channelID),
    ]);

    const saveGuildConfig = async (targetGuildID: string, patch?: GuildAiConfig): Promise<void> => {
      const next = await ctx.data.transaction(data => {
        const updated = patch && normalizeGuildAiConfig({
          ...normalizeGuildAiConfig(data.guild.get('ai_config')),
          ...patch,
        });
        if (updated) data.guild.set('ai_config', updated);
        else data.guild.delete('ai_config');
        return updated;
      });
      setGuildAiCache(targetGuildID, next);
    };

    const requireGuildAdmin = async (): Promise<string | null> => {
      if (!guildID) {
        await ctx.reply(`${ctx.emoji.unhappy} Essa configuração só funciona dentro de um servidor!`);
        return null;
      }
      if (!(await hasManageGuild(ctx, guildID))) {
        await ctx.reply(
          `${ctx.emoji.unhappy} Você precisa da permissão **Gerenciar Servidor** para alterar o agente aqui...`,
        );
        return null;
      }
      return guildID;
    };

    if (!action || action === 'info' || action === 'status') {
      const aiConfig = loadAiConfig();
      const [settings, [userMemos, guildMemos, summary]] = await Promise.all([guildAiConfig(guildID), readMemory()]);
      const current = settings ?? {};
      const globalOnline = aiConfig.enabled;
      const guildEnabled = current.enabled !== false;
      const isOnlineHere = globalOnline && guildEnabled;
      const cooldownSec = current.cooldownSec ?? Math.round(aiConfig.userCooldownMs / 1_000);
      const style = current.style ?? 'padrao';
      const canvasOn = current.canvas !== false;
      const webOn = current.web !== false;
      const memoryOn = current.memory !== false;
      const botsOn = current.bots !== false;

      const statusText = !globalOnline
        ? 'indisponível (sem credenciais de IA configuradas)'
        : guildEnabled
          ? 'ativo neste servidor'
          : 'desligado neste servidor';

      const color = !globalOnline
        ? palette.unstable
        : isOnlineHere
          ? brand.primary
          : palette.error;

      const card = embed({
        color,
        title: `${ctx.emoji.sparkling} Agente IA — Ace`,
        description: [
          `Fale comigo me mencionando, respondendo uma mensagem minha${aiConfig.allowDms ? ' ou na DM' : ''}.`,
          '',
          `${ctx.emoji.dot} **Status**: ${statusText}`,
          ...(guildID ? [`${ctx.emoji.dot} **Canais**: ${formatChannels(current.channels)}`] : []),
          `${ctx.emoji.dot} **Estilo**: \`${STYLE_LABELS[style]}\``,
          `${ctx.emoji.dot} **Cooldown**: \`${cooldownSec}s\` por usuário · até \`${aiConfig.maxConcurrentAuthors}\` em paralelo · \`${aiConfig.guildMaxPerMinute}/min\` no servidor`,
          `${ctx.emoji.dot} **Recursos**: canvas **${formatToggle(canvasOn)}** · web **${formatToggle(webOn)}** · memória **${formatToggle(memoryOn)}** · bots **${formatToggle(botsOn)}**`,
          `${ctx.emoji.dot} **Memórias**: ${userMemos.length} suas${guildID ? ` · ${guildMemos.length} do servidor` : ''}${summary ? ' · resumo ativo neste canal' : ''}`,
        ].join('\n'),
        fields: [
          {
            name: `${ctx.emoji.commandline} Modelos ativos`,
            value: [
              `\`ultra_fast\`: \`${shortModelName(aiConfig.models.ultra_fast)}\``,
              `\`fast\`: \`${shortModelName(aiConfig.models.fast)}\``,
              `\`agent\`: \`${shortModelName(aiConfig.models.agent)}\``,
              `\`deep\`: \`${shortModelName(aiConfig.models.deep)}\``,
              `\`roteador\`: ${aiConfig.classifierEnabled ? `\`${shortModelName(aiConfig.classifierModel)}\`` : 'desligado'}`,
            ].join('\n'),
            inline: false,
          },
          {
            name: `${ctx.emoji.settings} Como configurar`,
            value: [
              `\`${p}agente on\` / \`${p}agente off\` — liga ou desliga no servidor`,
              `\`${p}agente canais #canal\` / \`todos\` — limita onde o agente responde`,
              `\`${p}agente cooldown <1-120|padrao>\` — ajusta cooldown por usuário`,
              `\`${p}agente estilo <padrao|curto|tecnico>\` — muda o estilo das respostas`,
              `\`${p}agente canvas|web|memoria|bots <on|off>\` — liga/desliga recursos`,
              `\`${p}agente modelos\` · \`${p}agente memorias\` · \`${p}agente limpar <eu|canal|servidor>\` · \`${p}agente reset\``,
            ].join('\n'),
            inline: false,
          },
        ],
        footer: {
          text: `${summarizeAiProviders(aiConfig.credentials) || 'sem credenciais'} no pool · Gerenciar Servidor necessário para alterar`,
        },
      });

      await ctx.reply({ embeds: [card] });
      return;
    }

    if (action === 'modelos' || action === 'models' || action === 'modelo') {
      const aiConfig = loadAiConfig();
      const cerebrasModel = aiConfig.credentials.find((credential) => credentialProvider(credential) === 'cerebras')?.model;
      const nvidiaModel = aiConfig.credentials.find((credential) => credentialProvider(credential) === 'nvidia')?.model;
      const card = embed({
        color: brand.primary,
        title: `${ctx.emoji.commandline} Modelos e roteamento do Agente`,
        fields: [
          {
            name: 'Perfis de resposta',
            value: [
              `${ctx.emoji.dot} **ultra_fast**: \`${shortModelName(aiConfig.models.ultra_fast)}\` — papo curto e compactação`,
              `${ctx.emoji.dot} **fast**: \`${shortModelName(aiConfig.models.fast)}\` — dúvidas médias e opiniões`,
              `${ctx.emoji.dot} **agent**: \`${shortModelName(aiConfig.models.agent)}\` — tool calling (canvas, web, clima, cotações)`,
              `${ctx.emoji.dot} **deep**: \`${shortModelName(aiConfig.models.deep)}\` — análises profundas e arquitetura`,
              `${ctx.emoji.dot} **fallback**: \`${shortModelName(aiConfig.models.fallback)}\` — reserva automática`,
              `${ctx.emoji.dot} **classificador**: ${aiConfig.classifierEnabled ? `\`${shortModelName(aiConfig.classifierModel)}\`` : 'desligado'} — roteamento rápido em prompts ambíguos`,
            ].join('\n'),
            inline: false,
          },
          {
            name: 'Limites e infraestrutura',
            value: [
              `${ctx.emoji.dot} **Pool de IA**: ${summarizeAiProviders(aiConfig.credentials) || 'sem credenciais'} · gateway ${aiConfig.gateway ? 'ativo' : 'direto'}${cerebrasModel ? ` · Cerebras \`${shortModelName(cerebrasModel)}\`` : ''}${nvidiaModel ? ` · NIM \`${shortModelName(nvidiaModel)}\`` : ''}`,
              `${ctx.emoji.dot} **Ferramentas**: \`calculate\`, \`weather\`, \`market_quote\`, \`sports\`, \`web_search\`, \`fetch_page\`, \`create_embed\`, \`render_canvas\``,
              `${ctx.emoji.dot} **Orçamento**: até \`${aiConfig.maxToolSteps}\` passos de tool · TTFT \`${Math.round(aiConfig.firstByteTimeoutMs / 1_000)}s\` · timeout \`${Math.round(aiConfig.requestTimeoutMs / 1_000)}s\``,
              `${ctx.emoji.dot} **Memória**: \`${aiConfig.maxMemoryTurns}\` turnos em RAM · TTL de canal \`${Math.round(aiConfig.memoryTtlMs / 60_000)}min\` · resumo \`${Math.round((aiConfig.memorySummaryTtlMs ?? 0) / 86_400_000)}d\` · memos \`${Math.round((aiConfig.memoryMemoTtlMs ?? 0) / 86_400_000)}d\` · Tavily: ${aiConfig.tavilyApiKeys.length} chave(s)`,
            ].join('\n'),
            inline: false,
          },
        ],
        footer: { text: `Use ${p}agente para ver as configurações deste servidor` },
      });

      await ctx.reply({ embeds: [card] });
      return;
    }

    if (action === 'memorias' || action === 'memos' || action === 'memo') {
      const [userMemos, guildMemos, summary] = await readMemory();

      const fields = memoFields(`${ctx.emoji.accountCircle} Suas memórias (${userMemos.length})`, userMemos);
      if (guildID) {
        fields.push(...memoFields(`${ctx.emoji.idCard} Memórias do servidor (${guildMemos.length})`, guildMemos));
      }
      if (summary?.summary) {
        fields.push({
          name: `${ctx.emoji.stickyNote} Resumo recente deste canal`,
          value: summary.summary.slice(0, 900),
          inline: false,
        });
      }

      const card = embed({
        color: brand.primary,
        title: `${ctx.emoji.bookmark} Memórias do Agente`,
        fields,
        footer: {
          text: `Limpe as suas com ${p}agente limpar eu${guildID ? ` · canal/servidor: ${p}agente limpar canal` : ''}`,
        },
      });
      await ctx.reply({ embeds: [card] });
      return;
    }

    if (action === 'esquecer' || action === 'forget') {
      await clearUserMemory(ctx.authorID);
      await ctx.reply(`${ctx.emoji.happy} Prontinho — apaguei todas as suas memórias salvas!`);
      return;
    }

    if (action === 'limpar' || action === 'clear') {
      const target = normalizeArg(rest[0]);
      if (!target) {
        await ctx.reply(
          `${ctx.emoji.information} Escolha o que limpar: \`eu\` (suas memórias), \`canal\` (histórico deste canal) ou \`servidor\` (memórias do servidor)...\n-# ╰ Ex: \`${p}agente limpar eu\``,
        );
        return;
      }
      if (target === 'eu' || target === 'minhas' || target === 'pessoal' || target === 'user' || target === 'me') {
        await clearUserMemory(ctx.authorID);
        await ctx.reply(`${ctx.emoji.happy} Suas memórias pessoais foram apagadas!`);
        return;
      }
      if (target === 'canal' || target === 'channel' || target === 'historico' || target === 'chat') {
        const targetGuild = await requireGuildAdmin();
        if (!targetGuild) return;
        await clearChannelMemory(ctx.channelID);
        await ctx.reply(`${ctx.emoji.happy} Histórico e resumo deste canal foram limpos!`);
        return;
      }
      if (target === 'servidor' || target === 'guild' || target === 'server') {
        const targetGuild = await requireGuildAdmin();
        if (!targetGuild) return;
        await clearGuildMemory(targetGuild);
        await ctx.reply(`${ctx.emoji.happy} Memórias salvas deste servidor foram apagadas!`);
        return;
      }
      await ctx.reply(
        `${ctx.emoji.unhappy} Alvo desconhecido! Use \`eu\`, \`canal\` ou \`servidor\`...\n-# ╰ Ex: \`${p}agente limpar canal\``,
      );
      return;
    }

    if (ON_RE.test(actionRaw ?? '')) {
      const targetGuild = await requireGuildAdmin();
      if (!targetGuild) return;
      await saveGuildConfig(targetGuild, { enabled: undefined });
      await ctx.reply(`${ctx.emoji.happy} Agente de IA **ativado** neste servidor!`);
      return;
    }

    if (OFF_RE.test(actionRaw ?? '')) {
      const targetGuild = await requireGuildAdmin();
      if (!targetGuild) return;
      await saveGuildConfig(targetGuild, { enabled: false });
      await ctx.reply(`${ctx.emoji.happy} Agente de IA **desligado** neste servidor! Use \`${p}agente on\` quando quiser religar.`);
      return;
    }

    if (action === 'canais' || action === 'canal' || action === 'channels' || action === 'channel') {
      const targetGuild = await requireGuildAdmin();
      if (!targetGuild) return;

      if (rest.length === 0) {
        const current = await guildAiConfig(targetGuild);
        await ctx.reply(
          `${ctx.emoji.information} Canais liberados pro agente: ${formatChannels(current?.channels)}\n-# ╰ Use \`${p}agente canais #canal1 #canal2\` ou \`${p}agente canais todos\``,
        );
        return;
      }

      if (rest.length === 1 && RESET_RE.test(rest[0]!)) {
        await saveGuildConfig(targetGuild, { channels: undefined });
        await ctx.reply(`${ctx.emoji.happy} Agente liberado em **todos os canais** deste servidor!`);
        return;
      }

      if (rest.length > MAX_GUILD_AI_CHANNELS) {
        await ctx.reply(
          `${ctx.emoji.unhappy} São até ${MAX_GUILD_AI_CHANNELS} canais por servidor! Você mandou ${rest.length}...`,
        );
        return;
      }

      const seen = new Set<string>();
      for (const token of rest) {
        const id = parseChannelRef(token);
        if (!id) {
          await ctx.reply(
            `${ctx.emoji.unhappy} Não reconheci o canal ${token}! Use menção (\`#canal\`) ou ID do canal...\n-# ╰ Ex: \`${p}agente canais #geral\``,
          );
          return;
        }
        seen.add(id);
      }

      const ids = [...seen];
      await saveGuildConfig(targetGuild, { channels: ids });
      await ctx.reply(`${ctx.emoji.happy} Agente restrito aos canais: ${formatChannels(ids)}!`);
      return;
    }

    if (action === 'cooldown' || action === 'cd') {
      const targetGuild = await requireGuildAdmin();
      if (!targetGuild) return;

      const value = rest[0];
      if (!value) {
        const activeSec = (await guildAiConfig(targetGuild))?.cooldownSec ?? Math.round(loadAiConfig().userCooldownMs / 1_000);
        await ctx.reply(
          `${ctx.emoji.time} Cooldown atual por usuário: **\`${activeSec}s\`**.\n-# ╰ Altere com \`${p}agente cooldown <${MIN_GUILD_AI_COOLDOWN_SEC}-${MAX_GUILD_AI_COOLDOWN_SEC}>\` ou \`${p}agente cooldown padrao\``,
        );
        return;
      }

      if (RESET_RE.test(value)) {
        await saveGuildConfig(targetGuild, { cooldownSec: undefined });
        await ctx.reply(
          `${ctx.emoji.happy} Cooldown do agente voltou para o padrão (**\`${Math.round(loadAiConfig().userCooldownMs / 1_000)}s\`**)!`,
        );
        return;
      }

      const cleaned = value.replace(/s$/i, '');
      const parsed = /^\d+$/.test(cleaned) ? Number.parseInt(cleaned, 10) : Number.NaN;
      if (!Number.isSafeInteger(parsed) || parsed < MIN_GUILD_AI_COOLDOWN_SEC || parsed > MAX_GUILD_AI_COOLDOWN_SEC) {
        await ctx.reply(
          `${ctx.emoji.unhappy} Informe um cooldown entre **${MIN_GUILD_AI_COOLDOWN_SEC}** e **${MAX_GUILD_AI_COOLDOWN_SEC}** segundos (ou \`padrao\`)...\n-# ╰ Ex: \`${p}agente cooldown 10\``,
        );
        return;
      }

      await saveGuildConfig(targetGuild, { cooldownSec: parsed });
      await ctx.reply(`${ctx.emoji.happy} Cooldown por usuário do agente definido para **\`${parsed}s\`**!`);
      return;
    }

    if (action === 'estilo' || action === 'style' || action === 'tom' || action === 'personalidade') {
      const targetGuild = await requireGuildAdmin();
      if (!targetGuild) return;

      const rawStyle = normalizeArg(rest[0]);
      if (!rawStyle) {
        const activeStyle = (await guildAiConfig(targetGuild))?.style ?? 'padrao';
        await ctx.reply(
          `${ctx.emoji.information} Estilo atual neste servidor: **\`${STYLE_LABELS[activeStyle]}\`**.\n-# ╰ Opções: \`padrao\`, \`curto\` ou \`tecnico\` — Ex: \`${p}agente estilo curto\``,
        );
        return;
      }

      const mapped = Object.hasOwn(STYLE_ALIASES, rawStyle) ? STYLE_ALIASES[rawStyle] : undefined;
      if (!mapped) {
        await ctx.reply(
          `${ctx.emoji.unhappy} Estilo inválido! Escolha entre \`padrao\`, \`curto\` ou \`tecnico\`...\n-# ╰ Ex: \`${p}agente estilo tecnico\``,
        );
        return;
      }

      await saveGuildConfig(targetGuild, { style: mapped === 'padrao' ? undefined : mapped });
      await ctx.reply(`${ctx.emoji.happy} Estilo do agente neste servidor definido para **\`${STYLE_LABELS[mapped]}\`**!`);
      return;
    }

    const fieldKey = Object.hasOwn(TOGGLES, action) ? TOGGLES[action] : undefined;
    if (fieldKey) {
      const targetGuild = await requireGuildAdmin();
      if (!targetGuild) return;

      const fieldLabel = TOGGLE_LABELS[fieldKey];
      const toggleArg = rest[0];
      if (!toggleArg) {
        const state = (await guildAiConfig(targetGuild))?.[fieldKey] !== false;
        await ctx.reply(
          `${ctx.emoji.information} **${fieldLabel}** está **${formatToggle(state)}** neste servidor.\n-# ╰ Altere com \`${p}agente ${action} on\` ou \`${p}agente ${action} off\``,
        );
        return;
      }

      const enabled = ON_RE.test(toggleArg);
      if (enabled || OFF_RE.test(toggleArg)) {
        await saveGuildConfig(targetGuild, { [fieldKey]: enabled ? undefined : false });
        await ctx.reply(`${ctx.emoji.happy} **${fieldLabel}** **${formatToggle(enabled)}** neste servidor!`);
        return;
      }

      await ctx.reply(
        `${ctx.emoji.unhappy} Use \`on\` ou \`off\` para alterar **${fieldLabel}**...\n-# ╰ Ex: \`${p}agente ${action} off\``,
      );
      return;
    }

    if (action === 'reset' || action === 'padrao' || action === 'default') {
      const targetGuild = await requireGuildAdmin();
      if (!targetGuild) return;
      await saveGuildConfig(targetGuild);
      await ctx.reply(`${ctx.emoji.happy} Todas as configurações do agente neste servidor voltaram ao padrão!`);
      return;
    }

    await ctx.reply(
      `${ctx.emoji.unhappy} Não reconheci a opção \`${actionRaw}\`!\n-# ╰ Use \`${p}agente\` para ver o painel e os subcomandos disponíveis.`,
    );
  },
});
