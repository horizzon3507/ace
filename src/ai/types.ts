import type { Embed, SDK, Store } from 'yuzuha';

export type AiProvider = 'cloudflare' | 'cerebras' | 'groq' | 'nvidia';

export type AiCredential = {
  readonly accountId: string;
  readonly apiToken: string;
  readonly provider?: AiProvider;
  readonly baseUrl?: string;
  readonly model?: string;
};

export type AiProfile = 'ultra_fast' | 'fast' | 'agent' | 'deep' | 'fallback';

export type AiModelMap = Readonly<Record<AiProfile, string>>;

export type AiToolName =
  | 'calculate'
  | 'weather'
  | 'market_quote'
  | 'sports'
  | 'web_search'
  | 'fetch_page'
  | 'create_embed'
  | 'render_canvas';

export type AiAttachment = {
  readonly name: string;
  readonly data: Uint8Array;
  readonly description?: string;
};

export type AiConfig = {
  readonly enabled: boolean;
  readonly credentials: readonly AiCredential[];
  readonly gateway?: string;
  readonly models: AiModelMap;
  readonly classifierEnabled: boolean;
  readonly classifierModel: string;
  readonly reasoningEffort: 'low' | 'medium' | 'high';
  readonly tavilyApiKeys: readonly string[];
  readonly brapiToken?: string;
  readonly allowDms: boolean;
  readonly ownersOnly: boolean;
  readonly userCooldownMs: number;
  readonly userMaxPerMinute: number;
  readonly guildMaxPerMinute: number;
  readonly maxConcurrentAuthors: number;
  readonly maxToolSteps: number;
  readonly requestTimeoutMs: number;
  readonly firstByteTimeoutMs: number;
  readonly toolTimeoutMs: number;
  readonly maxCompletionTokens: number;
  readonly maxMemoryTurns: number;
  readonly memoryTtlMs: number;
  readonly memorySummaryTtlMs?: number;
  readonly memoryMemoTtlMs?: number;
  readonly accountCooldownMs: number;
};

export type ChatRole = 'system' | 'user' | 'assistant' | 'tool';

export type ToolCall = {
  readonly id: string;
  readonly type: 'function';
  readonly function: {
    readonly name: string;
    readonly arguments: string;
  };
};

export type ChatMessage = {
  readonly vision?: { models: string[]; urls: string[] };
  readonly role: ChatRole;
  readonly content: string | null;
  readonly name?: string;
  readonly tool_call_id?: string;
  readonly tool_calls?: readonly ToolCall[];
};

export type ToolSchema = {
  readonly type: 'function';
  readonly function: {
    readonly name: AiToolName;
    readonly description: string;
    readonly parameters: Record<string, unknown>;
  };
};

export type ToolChoice =
  | 'auto'
  | 'none'
  | 'required'
  | { readonly type: 'function'; readonly function: { readonly name: AiToolName } };

export type ChatCompletionPayload = {
  readonly model: string;
  readonly messages: readonly ChatMessage[];
  readonly tools?: readonly ToolSchema[];
  readonly tool_choice?: ToolChoice;
  readonly parallel_tool_calls?: boolean;
  readonly max_tokens?: number;
  readonly max_completion_tokens?: number;
  readonly temperature?: number;
  readonly stream?: boolean;
  readonly stream_options?: { readonly include_usage?: boolean };
  readonly chat_template_kwargs?: { readonly enable_thinking?: boolean };
  readonly reasoning_effort?: 'low' | 'medium' | 'high' | 'xhigh';
};

export type ChatCompletionResult = {
  readonly content: string | null;
  readonly toolCalls: readonly ToolCall[];
  readonly model: string;
  readonly accountIndex: number;
  readonly latencyMs: number;
  readonly ttftMs?: number;
  readonly genMs?: number;
  readonly inputTokPerSec?: number;
  readonly outputTokPerSec?: number;
  readonly streamed?: boolean;
  readonly usage?: {
    readonly promptTokens?: number;
    readonly completionTokens?: number;
    readonly totalTokens?: number;
    readonly neurons?: number;
  };
};

export type PoolAttemptDiagnostic = {
  readonly accountIndex: number;
  readonly model: string;
  readonly latencyMs: number;
  readonly status?: number;
  readonly ok: boolean;
  readonly error?: string;
  readonly retryAfterSec?: number;
  readonly requestId?: string;
};

export type RouteDecision = {
  readonly profile: AiProfile;
  readonly tools: readonly AiToolName[];
  readonly disableThinking: boolean;
  readonly reason: string;
};

export type AiTurn = {
  readonly role: 'user' | 'assistant';
  readonly author?: string;
  readonly authorId?: string;
  readonly content: string;
  readonly at: number;
};

export type MemoScope = 'user' | 'guild';

export type ParsedMemo = {
  readonly scope: MemoScope;
  readonly fact: string;
};

export type ChannelMemoryRecord = {
  readonly summary: string;
  readonly updatedAt: number;
  readonly compactedCount: number;
  readonly schemaVersion?: number;
  readonly guildId?: string | null;
  readonly participantIds?: readonly string[];
};

export type SourceLink = {
  readonly title: string;
  readonly url: string;
};

export type ToolExecutionContext = {
  readonly config: AiConfig;
  readonly channelId: string;
  readonly guildId: string | null;
  readonly userId: string;
  readonly now?: () => number;
  readonly fetchImpl?: typeof fetch;
};

export type ToolResult = {
  readonly ok: boolean;
  readonly data?: unknown;
  readonly error?: string;
  readonly sources?: readonly SourceLink[];
  readonly embeds?: readonly Embed[];
  readonly files?: readonly AiAttachment[];
  readonly externalData?: boolean;
};

export type ToolDefinition = {
  readonly name: AiToolName;
  readonly schema: ToolSchema;
  readonly execute: (args: Record<string, unknown>, ctx: ToolExecutionContext) => Promise<ToolResult>;
};

export type AiMessageLike = {
  readonly attachments?: unknown;
  readonly id: string;
  readonly content?: string | null;
  readonly channelId?: string;
  readonly channelID?: string;
  readonly guildId?: string | null;
  readonly guildID?: string | null;
  readonly author: {
    readonly id: string;
    readonly bot?: boolean;
    readonly username?: string;
    readonly globalName?: string | null;
  };
  readonly mentions?: readonly { readonly id: string }[] | { some: (fn: (u: { id: string }) => boolean) => boolean };
  readonly referencedMessage?: {
    readonly attachments?: unknown;
    readonly id?: string;
    readonly content?: string | null;
    readonly author?: {
      readonly id?: string;
      readonly username?: string;
      readonly globalName?: string | null;
    } | null;
  } | null;
  readonly channel?: {
    readonly sendTyping?: () => Promise<unknown>;
  } | null;
  reply(
    payload:
      | string
      | {
          content?: string;
          embeds?: SDK.EmbedBuilder[];
          files?: SDK.AttachmentBuilder[];
          allowedMentions?: Record<string, unknown>;
          flags?: number;
        },
    options?: { ping?: boolean },
  ): Promise<unknown>;
};

export type AiBotLike = {
  readonly resources?: {
    channels: { create(guild: string, input: { name: string; type: 0 }): Promise<unknown> };
    roles: { create(guild: string, input: { name: string }): Promise<unknown> };
  };
  readonly isOwner?: (id: string) => boolean;
  readonly client: {
    readonly user?: { readonly id: string } | null;
  };
  readonly owners?: readonly string[];
  readonly store?: Store;
};
