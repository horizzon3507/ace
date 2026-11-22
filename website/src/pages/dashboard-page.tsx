import { useEffect, useMemo, useState } from "react";
import { CodeSnippet } from "@/components/code-snippet";
import { Badge } from "@/components/lime/ui/badge";
import { Button } from "@/components/lime/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/lime/ui/card";
import { Chip } from "@/components/lime/ui/chip";
import { Field, FieldDescription, FieldLabel } from "@/components/lime/ui/field";
import { Input } from "@/components/lime/ui/input";
import { Segmented, SegmentedItem } from "@/components/lime/ui/segmented";
import { Separator } from "@/components/lime/ui/separator";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/lime/ui/tabs";

type GuildAiStyle = "padrao" | "curto" | "tecnico";
type NewbieTarget = "user" | "all" | "app";
type AutoroleCategory = "user" | "app" | "all";

type GuildSettings = {
  readonly id: string;
  readonly name: string;
  readonly prefix: string;
  readonly ai: {
    readonly enabled: boolean;
    readonly style: GuildAiStyle;
    readonly cooldownSec: number;
    readonly canvas: boolean;
    readonly web: boolean;
    readonly memory: boolean;
    readonly channels: readonly string[];
  };
  readonly autorole: {
    readonly user: readonly string[] | "off";
    readonly app: readonly string[] | "off";
    readonly all: readonly string[] | "off";
  };
  readonly newbie: {
    readonly enabled: boolean;
    readonly role: string;
    readonly duration: string;
    readonly target: NewbieTarget;
  };
};

const STORAGE_KEY = "ace-dashboard-guilds-v1";

const DEFAULT_CHANNELS: readonly string[] = [
  "#papo-ia",
  "#geral",
  "#ajuda",
  "#comandos",
];

const DEFAULT_ROLES: readonly string[] = [
  "@Membro",
  "@Visitante",
  "@Comunidade",
  "@Bot",
];

const NEWBIE_ROLES: readonly string[] = ["@Novato", "@Recém-chegado", "@Visitante"];
const DURATION_PRESETS: readonly string[] = ["10m", "1h", "24h", "3d", "7d", "30d"];
const PREFIX_PRESETS: readonly string[] = ["a.", "!", "?", "."];

const DEFAULT_GUILDS: readonly GuildSettings[] = [
  {
    id: "comunidade-fluxer",
    name: "Comunidade Fluxer",
    prefix: "a.",
    ai: {
      enabled: true,
      style: "padrao",
      cooldownSec: 5,
      canvas: true,
      web: true,
      memory: true,
      channels: ["#papo-ia", "#geral"],
    },
    autorole: {
      user: ["@Membro"],
      app: ["@Bot"],
      all: "off",
    },
    newbie: {
      enabled: true,
      role: "@Novato",
      duration: "24h",
      target: "user",
    },
  },
  {
    id: "servidor-testes",
    name: "Servidor de Testes",
    prefix: "!",
    ai: {
      enabled: true,
      style: "curto",
      cooldownSec: 3,
      canvas: true,
      web: false,
      memory: false,
      channels: [],
    },
    autorole: {
      user: "off",
      app: "off",
      all: ["@Visitante"],
    },
    newbie: {
      enabled: false,
      role: "@Novato",
      duration: "1h",
      target: "all",
    },
  },
];

function loadSavedGuilds(): GuildSettings[] {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [...DEFAULT_GUILDS];
    const parsed = JSON.parse(raw) as GuildSettings[];
    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
  } catch {
    // Fallback to defaults when storage is unavailable or invalid.
  }
  return [...DEFAULT_GUILDS];
}

function buildEquivalentCommands(guild: GuildSettings): string {
  const p = guild.prefix.trim() || "a.";
  const lines: string[] = [];

  if (p !== "a.") {
    lines.push(`a.setprefix ${p}`);
  }

  lines.push(`${p}ia ${guild.ai.enabled ? "on" : "off"}`);
  if (guild.ai.enabled) {
    lines.push(`${p}ia estilo ${guild.ai.style}`);
    lines.push(`${p}ia cooldown ${guild.ai.cooldownSec}`);
    lines.push(`${p}ia canvas ${guild.ai.canvas ? "on" : "off"}`);
    lines.push(`${p}ia web ${guild.ai.web ? "on" : "off"}`);
    lines.push(`${p}ia memoria ${guild.ai.memory ? "on" : "off"}`);
    if (guild.ai.channels.length > 0) {
      lines.push(`${p}ia canais ${guild.ai.channels.join(" ")}`);
    }
  }

  for (const category of ["user", "app", "all"] as const) {
    const value = guild.autorole[category];
    if (value === "off") {
      lines.push(`${p}autorole ${category} off`);
    } else if (value.length > 0) {
      lines.push(`${p}autorole ${category} ${value.join(" ")}`);
    }
  }

  if (guild.newbie.enabled && guild.newbie.role.trim()) {
    lines.push(
      `${p}novato ${guild.newbie.role.trim()} ${guild.newbie.duration.trim() || "24h"} ${guild.newbie.target}`,
    );
  } else {
    lines.push(`${p}novato off`);
  }

  return lines.join("\n");
}

const AUTOROLE_META: readonly {
  readonly key: AutoroleCategory;
  readonly title: string;
  readonly description: string;
}[] = [
  {
    key: "user",
    title: "Pessoas",
    description: "Cargos entregues automaticamente para novos membros humanos.",
  },
  {
    key: "app",
    title: "Bots",
    description: "Cargos entregues quando um bot entra no servidor.",
  },
  {
    key: "all",
    title: "Todos",
    description: "Cargos aplicados tanto para pessoas quanto para bots.",
  },
];

export function DashboardPage() {
  const [savedGuilds, setSavedGuilds] = useState<GuildSettings[]>(() =>
    loadSavedGuilds(),
  );
  const [selectedId, setSelectedId] = useState<string>(
    () => loadSavedGuilds()[0]!.id,
  );
  const [draft, setDraft] = useState<GuildSettings>(
    () => loadSavedGuilds()[0]!,
  );
  const [customChannel, setCustomChannel] = useState("");
  const [customRole, setCustomRole] = useState("");
  const [justSaved, setJustSaved] = useState(false);

  const savedCurrent = useMemo(
    () => savedGuilds.find((g) => g.id === selectedId) ?? savedGuilds[0]!,
    [savedGuilds, selectedId],
  );

  useEffect(() => {
    setDraft(savedCurrent);
    setJustSaved(false);
  }, [savedCurrent]);

  const dirty = JSON.stringify(draft) !== JSON.stringify(savedCurrent);
  const commandsText = useMemo(() => buildEquivalentCommands(draft), [draft]);

  const handleSave = () => {
    const nextGuilds = savedGuilds.map((item) =>
      item.id === draft.id ? draft : item,
    );
    setSavedGuilds(nextGuilds);
    setJustSaved(true);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(nextGuilds));
    } catch {
      // Keep in-memory state if storage is blocked.
    }
  };

  const handleReset = () => {
    setDraft(savedCurrent);
    setJustSaved(false);
  };

  const toggleChannel = (channel: string) => {
    setDraft((prev) => {
      const exists = prev.ai.channels.includes(channel);
      return {
        ...prev,
        ai: {
          ...prev.ai,
          channels: exists
            ? prev.ai.channels.filter((c) => c !== channel)
            : [...prev.ai.channels, channel].slice(0, 20),
        },
      };
    });
  };

  const addCustomChannel = () => {
    const clean = customChannel.trim();
    if (!clean) return;
    const formatted = clean.startsWith("#") || /^\d+$/.test(clean) ? clean : `#${clean}`;
    if (!draft.ai.channels.includes(formatted)) {
      toggleChannel(formatted);
    }
    setCustomChannel("");
  };

  const setAutoroleEnabled = (category: AutoroleCategory, enabled: boolean) => {
    setDraft((prev) => ({
      ...prev,
      autorole: {
        ...prev.autorole,
        [category]: enabled
          ? Array.isArray(prev.autorole[category]) &&
            prev.autorole[category].length > 0
            ? prev.autorole[category]
            : [category === "app" ? "@Bot" : "@Membro"]
          : "off",
      },
    }));
  };

  const toggleAutoroleItem = (category: AutoroleCategory, role: string) => {
    setDraft((prev) => {
      const current = prev.autorole[category];
      const list = Array.isArray(current) ? current : [];
      const exists = list.includes(role);
      const next = exists
        ? list.filter((item) => item !== role)
        : [...list, role].slice(0, 15);
      return {
        ...prev,
        autorole: {
          ...prev.autorole,
          [category]: next.length > 0 ? next : "off",
        },
      };
    });
  };

  const addCustomAutorole = (category: AutoroleCategory) => {
    const clean = customRole.trim();
    if (!clean) return;
    const formatted =
      clean.startsWith("@") || /^\d+$/.test(clean) ? clean : `@${clean}`;
    toggleAutoroleItem(category, formatted);
    setCustomRole("");
  };

  const allKnownChannels = useMemo(
    () => [...new Set([...DEFAULT_CHANNELS, ...draft.ai.channels])],
    [draft.ai.channels],
  );

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-10 px-4 py-10 sm:px-6 sm:py-14">
      <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-balance text-2xl leading-tight font-semibold tracking-tight text-fg sm:text-3xl">
              Painel do servidor
            </h1>
            <Badge variant="outline">Prévia local</Badge>
          </div>
          <p className="max-w-prose text-base text-fg-2">
            Configure o agente, autorole, cargo de novato e prefixo. As mudanças
            salvam localmente e geram os comandos prontos para colar no Fluxer.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {savedGuilds.map((guild) => (
            <Chip
              key={guild.id}
              pressed={guild.id === draft.id}
              onPressedChange={() => setSelectedId(guild.id)}
            >
              {guild.name}
            </Chip>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
        <div className="flex min-w-0 flex-col gap-6 lg:col-span-8">
          <Tabs defaultValue="ai">
            <TabsList>
              <TabsTrigger value="ai">Agente</TabsTrigger>
              <TabsTrigger value="autorole">Autorole</TabsTrigger>
              <TabsTrigger value="newbie">Novato</TabsTrigger>
              <TabsTrigger value="general">Geral</TabsTrigger>
            </TabsList>

            <TabsContent value="ai" className="flex flex-col gap-5 pt-2">
              <Card variant="outline" className="p-6">
                <CardHeader>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <CardTitle>Agente no servidor</CardTitle>
                      <CardDescription>
                        Controla se o Ace responde quando mencionado com @Ace.
                      </CardDescription>
                    </div>
                    <Segmented
                      aria-label="Estado do agente no servidor"
                      value={draft.ai.enabled ? "on" : "off"}
                      onValueChange={(value) =>
                        setDraft((prev) => ({
                          ...prev,
                          ai: { ...prev.ai, enabled: value === "on" },
                        }))
                      }
                    >
                      <SegmentedItem value="on">Ativo</SegmentedItem>
                      <SegmentedItem value="off">Desativado</SegmentedItem>
                    </Segmented>
                  </div>
                </CardHeader>

                <Separator decorative />

                <CardContent className="flex flex-col gap-6">
                  <div className="flex flex-col gap-2">
                    <span className="text-sm font-medium text-fg">
                      Estilo de resposta
                    </span>
                    <Segmented
                      aria-label="Estilo de resposta do agente"
                      value={draft.ai.style}
                      onValueChange={(value) =>
                        setDraft((prev) => ({
                          ...prev,
                          ai: { ...prev.ai, style: value as GuildAiStyle },
                        }))
                      }
                      fill
                    >
                      <SegmentedItem value="padrao">Padrão</SegmentedItem>
                      <SegmentedItem value="curto">Curto</SegmentedItem>
                      <SegmentedItem value="tecnico">Técnico</SegmentedItem>
                    </Segmented>
                  </div>

                  <div className="max-w-xs">
                    <Field name="ai-cooldown">
                      <FieldLabel>Cooldown por usuário (segundos)</FieldLabel>
                      <Input
                        type="number"
                        min={1}
                        max={120}
                        value={String(draft.ai.cooldownSec)}
                        onValueChange={(raw) => {
                          const parsed = Number.parseInt(raw, 10);
                          const clamped = Number.isFinite(parsed)
                            ? Math.min(120, Math.max(1, parsed))
                            : 5;
                          setDraft((prev) => ({
                            ...prev,
                            ai: { ...prev.ai, cooldownSec: clamped },
                          }));
                        }}
                      />
                      <FieldDescription>
                        Entre 1 e 120 segundos entre mensagens da mesma pessoa.
                      </FieldDescription>
                    </Field>
                  </div>

                  <div className="flex flex-col gap-2.5">
                    <span className="text-sm font-medium text-fg">
                      Recursos ativos
                    </span>
                    <div
                      role="group"
                      aria-label="Recursos do agente"
                      className="flex flex-wrap gap-2"
                    >
                      <Chip
                        pressed={draft.ai.canvas}
                        onPressedChange={(pressed) =>
                          setDraft((prev) => ({
                            ...prev,
                            ai: { ...prev.ai, canvas: pressed },
                          }))
                        }
                      >
                        Gráficos e imagens
                      </Chip>
                      <Chip
                        pressed={draft.ai.web}
                        onPressedChange={(pressed) =>
                          setDraft((prev) => ({
                            ...prev,
                            ai: { ...prev.ai, web: pressed },
                          }))
                        }
                      >
                        Pesquisa na web
                      </Chip>
                      <Chip
                        pressed={draft.ai.memory}
                        onPressedChange={(pressed) =>
                          setDraft((prev) => ({
                            ...prev,
                            ai: { ...prev.ai, memory: pressed },
                          }))
                        }
                      >
                        Memória do servidor
                      </Chip>
                    </div>
                  </div>

                  <div className="flex flex-col gap-3">
                    <div className="flex flex-col gap-0.5">
                      <span className="text-sm font-medium text-fg">
                        Canais permitidos
                      </span>
                      <span className="text-xs text-fg-2">
                        Deixe nenhum selecionado para permitir em todos os
                        canais (máximo de 20).
                      </span>
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {allKnownChannels.map((channel) => (
                        <Chip
                          key={channel}
                          pressed={draft.ai.channels.includes(channel)}
                          onPressedChange={() => toggleChannel(channel)}
                        >
                          {channel}
                        </Chip>
                      ))}
                    </div>

                    <div className="flex max-w-sm items-center gap-2">
                      <Input
                        aria-label="Adicionar canal por nome ou ID"
                        value={customChannel}
                        onValueChange={setCustomChannel}
                        placeholder="#novo-canal ou ID"
                      />
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={addCustomChannel}
                      >
                        Adicionar
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="autorole" className="flex flex-col gap-4 pt-2">
              {AUTOROLE_META.map((cat) => {
                const value = draft.autorole[cat.key];
                const enabled = Array.isArray(value) && value.length > 0;
                const activeRoles = Array.isArray(value) ? value : [];
                const roleChoices = [
                  ...new Set([...DEFAULT_ROLES, ...activeRoles]),
                ];

                return (
                  <Card key={cat.key} variant="outline" className="p-6">
                    <CardHeader>
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <div>
                          <CardTitle>{cat.title}</CardTitle>
                          <CardDescription>{cat.description}</CardDescription>
                        </div>
                        <Segmented
                          aria-label={`Autorole para ${cat.title}`}
                          value={enabled ? "on" : "off"}
                          onValueChange={(next) =>
                            setAutoroleEnabled(cat.key, next === "on")
                          }
                        >
                          <SegmentedItem value="on">Ativo</SegmentedItem>
                          <SegmentedItem value="off">Desligado</SegmentedItem>
                        </Segmented>
                      </div>
                    </CardHeader>

                    {enabled && (
                      <CardContent className="flex flex-col gap-3">
                        <div className="flex flex-wrap gap-2">
                          {roleChoices.map((role) => (
                            <Chip
                              key={role}
                              pressed={activeRoles.includes(role)}
                              onPressedChange={() =>
                                toggleAutoroleItem(cat.key, role)
                              }
                            >
                              {role}
                            </Chip>
                          ))}
                        </div>
                      </CardContent>
                    )}
                  </Card>
                );
              })}

              <Card variant="surface" className="p-5">
                <div className="flex flex-wrap items-end gap-2">
                  <div className="min-w-0 flex-1 sm:max-w-xs">
                    <Field name="custom-role">
                      <FieldLabel>Adicionar cargo personalizado</FieldLabel>
                      <Input
                        value={customRole}
                        onValueChange={setCustomRole}
                        placeholder="@Cargo ou ID do cargo"
                      />
                    </Field>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => addCustomAutorole("user")}
                  >
                    + Pessoas
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => addCustomAutorole("app")}
                  >
                    + Bots
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => addCustomAutorole("all")}
                  >
                    + Todos
                  </Button>
                </div>
              </Card>
            </TabsContent>

            <TabsContent value="newbie" className="flex flex-col gap-5 pt-2">
              <Card variant="outline" className="p-6">
                <CardHeader>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <CardTitle>Cargo temporário de novato</CardTitle>
                      <CardDescription>
                        Entrega um cargo ao entrar e remove automaticamente
                        depois do tempo definido (1m até 30d).
                      </CardDescription>
                    </div>
                    <Segmented
                      aria-label="Estado do cargo de novato"
                      value={draft.newbie.enabled ? "on" : "off"}
                      onValueChange={(value) =>
                        setDraft((prev) => ({
                          ...prev,
                          newbie: { ...prev.newbie, enabled: value === "on" },
                        }))
                      }
                    >
                      <SegmentedItem value="on">Ativo</SegmentedItem>
                      <SegmentedItem value="off">Desativado</SegmentedItem>
                    </Segmented>
                  </div>
                </CardHeader>

                <Separator decorative />

                <CardContent className="flex flex-col gap-6">
                  <div className="flex flex-col gap-2.5">
                    <Field name="newbie-role">
                      <FieldLabel>Cargo de novato</FieldLabel>
                      <Input
                        value={draft.newbie.role}
                        onValueChange={(value) =>
                          setDraft((prev) => ({
                            ...prev,
                            newbie: { ...prev.newbie, role: value },
                          }))
                        }
                        placeholder="@Novato ou ID do cargo"
                      />
                    </Field>
                    <div className="flex flex-wrap gap-2">
                      {NEWBIE_ROLES.map((role) => (
                        <Chip
                          key={role}
                          pressed={draft.newbie.role === role}
                          onPressedChange={() =>
                            setDraft((prev) => ({
                              ...prev,
                              newbie: { ...prev.newbie, role },
                            }))
                          }
                        >
                          {role}
                        </Chip>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-col gap-2.5">
                    <Field name="newbie-duration">
                      <FieldLabel>Duração até remover o cargo</FieldLabel>
                      <Input
                        value={draft.newbie.duration}
                        onValueChange={(value) =>
                          setDraft((prev) => ({
                            ...prev,
                            newbie: { ...prev.newbie, duration: value },
                          }))
                        }
                        placeholder="Ex.: 24h, 3d, 7d"
                      />
                      <FieldDescription>
                        Mínimo de 1 minuto (1m) e máximo de 30 dias (30d).
                      </FieldDescription>
                    </Field>
                    <div className="flex flex-wrap gap-2">
                      {DURATION_PRESETS.map((preset) => (
                        <Chip
                          key={preset}
                          pressed={draft.newbie.duration === preset}
                          onPressedChange={() =>
                            setDraft((prev) => ({
                              ...prev,
                              newbie: { ...prev.newbie, duration: preset },
                            }))
                          }
                        >
                          {preset}
                        </Chip>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-col gap-2">
                    <span className="text-sm font-medium text-fg">
                      Quem recebe o cargo
                    </span>
                    <Segmented
                      aria-label="Público alvo do cargo de novato"
                      value={draft.newbie.target}
                      onValueChange={(value) =>
                        setDraft((prev) => ({
                          ...prev,
                          newbie: {
                            ...prev.newbie,
                            target: value as NewbieTarget,
                          },
                        }))
                      }
                      fill
                    >
                      <SegmentedItem value="user">Pessoas</SegmentedItem>
                      <SegmentedItem value="all">Todos</SegmentedItem>
                      <SegmentedItem value="app">Apenas bots</SegmentedItem>
                    </Segmented>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="general" className="flex flex-col gap-5 pt-2">
              <Card variant="outline" className="p-6">
                <CardHeader>
                  <CardTitle>Prefixo do servidor</CardTitle>
                  <CardDescription>
                    Define o caractere usado antes dos comandos neste servidor.
                  </CardDescription>
                </CardHeader>

                <CardContent className="flex flex-col gap-4">
                  <div className="max-w-xs">
                    <Field name="guild-prefix">
                      <FieldLabel>Prefixo atual</FieldLabel>
                      <Input
                        value={draft.prefix}
                        onValueChange={(value) =>
                          setDraft((prev) => ({
                            ...prev,
                            prefix: value.replace(/\s+/g, ""),
                          }))
                        }
                        placeholder="a."
                      />
                      <FieldDescription>
                        Não pode conter espaços. Padrão global: a.
                      </FieldDescription>
                    </Field>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {PREFIX_PRESETS.map((preset) => (
                      <Chip
                        key={preset}
                        pressed={draft.prefix === preset}
                        onPressedChange={() =>
                          setDraft((prev) => ({ ...prev, prefix: preset }))
                        }
                      >
                        {preset}
                      </Chip>
                    ))}
                  </div>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-panel border border-line bg-surface p-4">
            <span className="text-sm text-fg-2">
              {dirty
                ? "Você tem alterações não salvas."
                : justSaved
                  ? "Configurações salvas localmente."
                  : "Tudo sincronizado com a prévia local."}
            </span>

            <div className="flex items-center gap-2">
              <Button
                variant="ghost"
                size="sm"
                disabled={!dirty}
                onClick={handleReset}
              >
                Descartar
              </Button>
              <Button
                variant="primary"
                size="sm"
                disabled={!dirty}
                onClick={handleSave}
              >
                Salvar alterações
              </Button>
            </div>
          </div>
        </div>

        <aside className="flex min-w-0 flex-col gap-5 lg:sticky lg:top-24 lg:col-span-4">
          <Card variant="surface" className="p-5">
            <CardHeader>
              <CardTitle className="text-base">Resumo de {draft.name}</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3 text-sm text-fg-2">
              <div className="flex items-center justify-between gap-2">
                <span>Prefixo</span>
                <code className="font-mono text-fg">{draft.prefix || "a."}</code>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span>Agente</span>
                <Badge variant={draft.ai.enabled ? "success" : "neutral"}>
                  {draft.ai.enabled ? `Ativo (${draft.ai.style})` : "Desativado"}
                </Badge>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span>Novato</span>
                <Badge variant={draft.newbie.enabled ? "accent" : "neutral"}>
                  {draft.newbie.enabled
                    ? `${draft.newbie.role} · ${draft.newbie.duration}`
                    : "Desativado"}
                </Badge>
              </div>
            </CardContent>
          </Card>

          <CodeSnippet
            title="comandos prontos para o chat"
            label="Copiar comandos de configuração"
            code={commandsText}
          />
        </aside>
      </div>
    </main>
  );
}
