import { defineCommand, embed } from 'yuzuha';
import { loadAiConfig, summarizeAiProviders } from '../src/ai/config.js';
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
  setGuildAiCache,
  type GuildAiConfig,
  type GuildAiStyle,
} from '../src/guild-ai.js';
import { guildPrefix } from '../src/guild-prefix.js';
import { brand, prefix } from '../src/live.js';
import { shortModelName } from '../src/metrics.js';

const ADMIN_BIT = 0x8n;
const MANAGE_GUILD_BIT = 0x20n;

const ON_RE = /^(on|ligar|ligado|ativar|ativo|enable|sim|true|1)$/i;
const OFF_RE = /^(off|desligar|desligado|desativar|inativo|disable|n[aã]o|false|0)$/i;
const RESET_RE = /^(reset|padr[aã]o|default|limpar|todos|all)$/i;

const STYLE_ALIASES: Readonly<Record<string, GuildAiStyle>> = Object.freeze({
  padrao: 'padrao',
  padrão: 'padrao',
  default: 'padrao',
  normal: 'padrao',
  curto: 'curto',
  curta: 'curto',
  rapido: 'curto',
  rápido: 'curto',
  direto: 'curto',
  tecnico: 'tecnico',
  técnico: 'tecnico',
  dev: 'tecnico',
  profundo: 'tecnico',
});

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

function formatMemoList(items: readonly string[]): string {
  if (items.length === 0) return '_nenhuma salva ainda._';
  return items.slice(0, 10).map((item, idx) => `${idx + 1}. ${item}`).join('\n');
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
    const p = (await guildPrefix(ctx.guildID)) ?? prefix();
    const aiConfig = loadAiConfig();
    const guildID = ctx.guildID;
    const current = (await guildAiConfig(guildID)) ?? {};

    const actionRaw = ctx.tokens[0];
    const action = normalizeArg(actionRaw);
    const rest = ctx.tokens.slice(1);

    const saveGuildConfig = async (targetGuildID: string, next: GuildAiConfig | undefined): Promise<void> => {
      if (!next || Object.keys(next).length === 0) {
        await ctx.data.guild.delete('ai_config');
        setGuildAiCache(targetGuildID, undefined);
      } else {
        await ctx.data.guild.set('ai_config', next);
        setGuildAiCache(targetGuildID, next);
      }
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

    // 1. Painel principal: `a.agente` ou `a.agente info` / `status`
    if (!action || action === 'info' || action === 'status') {
      const [userMemos, guildMemos, summary] = await Promise.all([
        readUserMemos(ctx.authorID),
        guildID ? readGuildMemos(guildID) : Promise.resolve<string[]>([]),
        readChannelSummary(ctx.channelID),
      ]);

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
              `\`fast\` / \`agent\`: \`${shortModelName(aiConfig.models.fast)}\``,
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
          text: `${aiConfig.credentials.length} conta(s) no pool · Gerenciar Servidor necessário para alterar`,
        },
      });

      await ctx.reply({ embeds: [card] });
      return;
    }

    // 2. Detalhes dos modelos e limites: `a.agente modelos`
    if (action === 'modelos' || action === 'models' || action === 'modelo') {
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
              `${ctx.emoji.dot} **Pool de IA**: ${summarizeAiProviders(aiConfig.credentials)} · gateway ${aiConfig.gateway ? 'ativo' : 'direto'}`,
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

    // 3. Ver memórias salvas: `a.agente memorias`
    if (action === 'memorias' || action === 'memos' || action === 'memo') {
      const [userMemos, guildMemos, summary] = await Promise.all([
        readUserMemos(ctx.authorID),
        guildID ? readGuildMemos(guildID) : Promise.resolve<string[]>([]),
        readChannelSummary(ctx.channelID),
      ]);

      const fields: { name: string; value: string; inline?: boolean }[] = [
        {
          name: `${ctx.emoji.accountCircle} Suas memórias (${userMemos.length})`,
          value: formatMemoList(userMemos),
          inline: false,
        },
      ];
      if (guildID) {
        fields.push({
          name: `${ctx.emoji.idCard} Memórias do servidor (${guildMemos.length})`,
          value: formatMemoList(guildMemos),
          inline: false,
        });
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

    // 4. Esquecer memórias pessoais (atalho livre para qualquer usuário)
    if (action === 'esquecer' || action === 'forget') {
      await clearUserMemory(ctx.authorID);
      await ctx.reply(`${ctx.emoji.happy} Prontinho — apaguei todas as suas memórias salvas!`);
      return;
    }

    // 5. Limpar memórias/contexto: `a.agente limpar <eu|canal|servidor>`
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

    // 6. Liga / desliga no servidor: `a.agente on` | `a.agente off`
    if (ON_RE.test(actionRaw ?? '')) {
      const targetGuild = await requireGuildAdmin();
      if (!targetGuild) return;
      const { enabled: _removed, ...withoutEnabled } = current;
      await saveGuildConfig(targetGuild, withoutEnabled);
      await ctx.reply(`${ctx.emoji.happy} Agente de IA **ativado** neste servidor!`);
      return;
    }

    if (OFF_RE.test(actionRaw ?? '')) {
      const targetGuild = await requireGuildAdmin();
      if (!targetGuild) return;
      await saveGuildConfig(targetGuild, { ...current, enabled: false });
      await ctx.reply(`${ctx.emoji.happy} Agente de IA **desligado** neste servidor! Use \`${p}agente on\` quando quiser religar.`);
      return;
    }

    // 7. Canais permitidos: `a.agente canais <#canal...> | todos`
    if (action === 'canais' || action === 'canal' || action === 'channels' || action === 'channel') {
      const targetGuild = await requireGuildAdmin();
      if (!targetGuild) return;

      if (rest.length === 0) {
        await ctx.reply(
          `${ctx.emoji.information} Canais liberados pro agente: ${formatChannels(current.channels)}\n-# ╰ Use \`${p}agente canais #canal1 #canal2\` ou \`${p}agente canais todos\``,
        );
        return;
      }

      if (rest.length === 1 && RESET_RE.test(rest[0]!)) {
        const { channels: _removed, ...withoutChannels } = current;
        await saveGuildConfig(targetGuild, withoutChannels);
        await ctx.reply(`${ctx.emoji.happy} Agente liberado em **todos os canais** deste servidor!`);
        return;
      }

      if (rest.length > MAX_GUILD_AI_CHANNELS) {
        await ctx.reply(
          `${ctx.emoji.unhappy} São até ${MAX_GUILD_AI_CHANNELS} canais por servidor! Você mandou ${rest.length}...`,
        );
        return;
      }

      const ids: string[] = [];
      const seen = new Set<string>();
      for (const token of rest) {
        const id = parseChannelRef(token);
        if (!id) {
          await ctx.reply(
            `${ctx.emoji.unhappy} Não reconheci o canal ${token}! Use menção (\`#canal\`) ou ID do canal...\n-# ╰ Ex: \`${p}agente canais #geral\``,
          );
          return;
        }
        if (seen.has(id)) continue;
        seen.add(id);
        ids.push(id);
      }

      await saveGuildConfig(targetGuild, { ...current, channels: ids });
      await ctx.reply(`${ctx.emoji.happy} Agente restrito aos canais: ${formatChannels(ids)}!`);
      return;
    }

    // 8. Cooldown por usuário: `a.agente cooldown <segundos|padrao>`
    if (action === 'cooldown' || action === 'cd') {
      const targetGuild = await requireGuildAdmin();
      if (!targetGuild) return;

      const value = rest[0];
      if (!value) {
        const activeSec = current.cooldownSec ?? Math.round(aiConfig.userCooldownMs / 1_000);
        await ctx.reply(
          `${ctx.emoji.time} Cooldown atual por usuário: **\`${activeSec}s\`**.\n-# ╰ Altere com \`${p}agente cooldown <${MIN_GUILD_AI_COOLDOWN_SEC}-${MAX_GUILD_AI_COOLDOWN_SEC}>\` ou \`${p}agente cooldown padrao\``,
        );
        return;
      }

      if (RESET_RE.test(value)) {
        const { cooldownSec: _removed, ...withoutCooldown } = current;
        await saveGuildConfig(targetGuild, withoutCooldown);
        await ctx.reply(
          `${ctx.emoji.happy} Cooldown do agente voltou para o padrão (**\`${Math.round(aiConfig.userCooldownMs / 1_000)}s\`**)!`,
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

      await saveGuildConfig(targetGuild, { ...current, cooldownSec: parsed });
      await ctx.reply(`${ctx.emoji.happy} Cooldown por usuário do agente definido para **\`${parsed}s\`**!`);
      return;
    }

    // 9. Estilo de resposta: `a.agente estilo <padrao|curto|tecnico>`
    if (action === 'estilo' || action === 'style' || action === 'tom' || action === 'personalidade') {
      const targetGuild = await requireGuildAdmin();
      if (!targetGuild) return;

      const rawStyle = rest[0]?.trim().toLowerCase();
      if (!rawStyle) {
        const activeStyle = current.style ?? 'padrao';
        await ctx.reply(
          `${ctx.emoji.information} Estilo atual neste servidor: **\`${STYLE_LABELS[activeStyle]}\`**.\n-# ╰ Opções: \`padrao\`, \`curto\` ou \`tecnico\` — Ex: \`${p}agente estilo curto\``,
        );
        return;
      }

      const mapped = STYLE_ALIASES[rawStyle];
      if (!mapped) {
        await ctx.reply(
          `${ctx.emoji.unhappy} Estilo inválido! Escolha entre \`padrao\`, \`curto\` ou \`tecnico\`...\n-# ╰ Ex: \`${p}agente estilo tecnico\``,
        );
        return;
      }

      if (mapped === 'padrao') {
        const { style: _removed, ...withoutStyle } = current;
        await saveGuildConfig(targetGuild, withoutStyle);
      } else {
        await saveGuildConfig(targetGuild, { ...current, style: mapped });
      }
      await ctx.reply(`${ctx.emoji.happy} Estilo do agente neste servidor definido para **\`${STYLE_LABELS[mapped]}\`**!`);
      return;
    }

    // 10. Toggles de recursos: `a.agente canvas|web|memoria|bots <on|off>`
    if (
      action === 'canvas' ||
      action === 'imagens' ||
      action === 'imagem' ||
      action === 'web' ||
      action === 'pesquisa' ||
      action === 'memoria' ||
      action === 'bots'
    ) {
      const targetGuild = await requireGuildAdmin();
      if (!targetGuild) return;

      const fieldKey: 'canvas' | 'web' | 'memory' | 'bots' =
        action === 'canvas' || action === 'imagens' || action === 'imagem'
          ? 'canvas'
          : action === 'web' || action === 'pesquisa'
            ? 'web'
            : action === 'bots'
              ? 'bots'
              : 'memory';
      const fieldLabel =
        fieldKey === 'canvas'
          ? 'Canvas (imagens e gráficos)'
          : fieldKey === 'web'
            ? 'Pesquisa web'
            : fieldKey === 'bots'
              ? 'Respostas a outros bots'
              : 'Memória persistente';

      const toggleArg = rest[0];
      if (!toggleArg) {
        const state = current[fieldKey] !== false;
        await ctx.reply(
          `${ctx.emoji.information} **${fieldLabel}** está **${formatToggle(state)}** neste servidor.\n-# ╰ Altere com \`${p}agente ${action} on\` ou \`${p}agente ${action} off\``,
        );
        return;
      }

      if (ON_RE.test(toggleArg)) {
        const next = { ...current };
        delete (next as Record<string, unknown>)[fieldKey];
        await saveGuildConfig(targetGuild, next);
        await ctx.reply(`${ctx.emoji.happy} **${fieldLabel}** **ligado** neste servidor!`);
        return;
      }

      if (OFF_RE.test(toggleArg)) {
        await saveGuildConfig(targetGuild, { ...current, [fieldKey]: false });
        await ctx.reply(`${ctx.emoji.happy} **${fieldLabel}** **desligado** neste servidor!`);
        return;
      }

      await ctx.reply(
        `${ctx.emoji.unhappy} Use \`on\` ou \`off\` para alterar **${fieldLabel}**...\n-# ╰ Ex: \`${p}agente ${action} off\``,
      );
      return;
    }

    // 11. Reset total do servidor: `a.agente reset`
    if (action === 'reset' || action === 'padrao' || action === 'default') {
      const targetGuild = await requireGuildAdmin();
      if (!targetGuild) return;
      await saveGuildConfig(targetGuild, undefined);
      await ctx.reply(`${ctx.emoji.happy} Todas as configurações do agente neste servidor voltaram ao padrão!`);
      return;
    }

    // Subcomando desconhecido
    await ctx.reply(
      `${ctx.emoji.unhappy} Não reconheci a opção \`${actionRaw}\`!\n-# ╰ Use \`${p}agente\` para ver o painel e os subcomandos disponíveis.`,
    );
  },
});
