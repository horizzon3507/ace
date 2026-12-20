import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from "react";
import "@/home/dashboard.css";
import { Renew } from "@/brand/ace-icons";
import { AceButton, AceCard, AceIcon } from "@/brand/ace-ui";
import type { DashboardHeaderSession } from "@/lib/dashboard-session";
import {
  DashboardNavigation, dashboardRoute, sections, useDraftGuard,
} from "@/home/dashboard-navigation";
import { DashboardContentSkeleton, DashboardSkeleton } from "@/home/page-skeleton";
import { DashboardLogin } from "@/home/dashboard-login";
import { DashboardDirectory } from "@/home/dashboard-directory";
import { DashboardSaveBar } from "@/home/dashboard-save-bar";
import { DashboardToast } from "@/home/dashboard-toast";
import { DashboardSectionOverview } from "@/home/dashboard-section-overview";
import { DashboardSectionGeneral } from "@/home/dashboard-section-general";
import { DashboardSectionAi } from "@/home/dashboard-section-ai";
import { DashboardSectionAutorole } from "@/home/dashboard-section-autorole";
import { DashboardSectionNewbie } from "@/home/dashboard-section-newbie";
import { DashboardSectionLogs } from "@/home/dashboard-section-logs";
import { DashboardSectionReactionrole } from "@/home/dashboard-section-reactionrole";
import {
  useDashboardAuth, useGuildConfig, useMinuteNow, useResourceMaps, useToast,
  type LogsTestFeedback,
} from "@/home/dashboard-hooks";
import type { RouteGuard } from "@/lib/router";
import { ACE_META } from "@/data/ace";
import {
  DEFAULT_GUILDS, EMPTY_PENDING_NEWBIES, ID_RE,
  PREVIEW_AI_RUNTIME, PREVIEW_MEMOS, PREVIEW_RESOURCES, STORAGE_KEY,
  buildGuildConfigPutPayload, loadSavedGuilds, mapApiConfigToGuild, normalizeAiRuntime,
  normalizeGuildMemos, normalizePendingNewbies,
  readAuthErrorFromHash, resolveDraftLogChannel, validateDraft,
  type GuildConfigApiResponse, type GuildSettings, type PendingNewbiesInfo,
} from "@/home/dashboard-model";

type DashboardPageProps = {
  readonly hash: string;
  readonly guard: RefObject<RouteGuard | null>;
  readonly onSessionChange?: (session: DashboardHeaderSession | null) => void;
};

export function DashboardPage({ hash, guard, onSessionChange }: DashboardPageProps) {
  const { auth, setAuth } = useDashboardAuth();
  const authError = readAuthErrorFromHash(hash);
  const [savedGuilds, setSavedGuilds] = useState<GuildSettings[]>(() =>
    loadSavedGuilds(),
  );
  const isLive = auth.authenticated;
  const previewMode = import.meta.env.DEV && !isLive;
  const { server, section: activeSection } = dashboardRoute(hash);
  const queueRef = useRef<HTMLDivElement>(null);
  const selectableGuilds = isLive
    ? auth.guilds.filter((guild) => guild.botPresent)
    : savedGuilds.map(({ id, name }) => ({ id, name, iconUrl: null }));
  const liveGuildsWithoutBot = auth.guilds.filter((guild) => !guild.botPresent);
  const activeGuildMeta = !server && !authError && !isLive
    ? selectableGuilds[0]
    : selectableGuilds.find((g) => g.id === server);
  const selectedId = activeGuildMeta?.id ?? null;
  const [serverSearch, setServerSearch] = useState("");
  const [previewStart] = useState(Date.now);
  const [draft, setDraft] = useState<GuildSettings>(() => savedGuilds[0]!);
  const [clearedPreviews, setClearedPreviews] = useState<string[]>([]);
  const [customChannel, setCustomChannel] = useState("");
  const [customRole, setCustomRole] = useState("");
  const [customIgnoredChannel, setCustomIgnoredChannel] = useState("");
  const [newReactionMessage, setNewReactionMessage] = useState("");
  const [newReactionChannel, setNewReactionChannel] = useState("");
  const [inputHint, setInputHint] = useState<string | null>(null);
  const [logsTestFeedback, setLogsTestFeedback] = useState<LogsTestFeedback | null>(null);
  const [testingLogs, setTestingLogs] = useState(false);
  const [clearingMemos, setClearingMemos] = useState(false);
  const [saving, setSaving] = useState(false);
  const { notice, setNotice, noticeVisible, setNoticeVisible, showToast } = useToast();

  useEffect(() => {
    const previous = document.title;
    if (activeGuildMeta) document.title = `${sections[activeSection].label} · ${activeGuildMeta.name} · Ace`;
    else document.title = "Dashboard · Ace";
    return () => { document.title = previous; };
  }, [activeSection, activeGuildMeta?.name]);

  const {
    configLoading,
    configError,
    reloadConfig,
    guildResources,
    resourcesUnavailable,
    pendingNewbies,
    setPendingNewbies,
    guildMemos,
    setGuildMemos,
    aiRuntime,
    setAiRuntime,
  } = useGuildConfig({
    isLive,
    selectedId,
    guilds: auth.guilds,
    onFetchStart: () => setLogsTestFeedback(null),
    onConfigLoaded: (loaded) => {
      setSavedGuilds((prev) => {
        const exists = prev.some((g) => g.id === loaded.id);
        return exists
          ? prev.map((g) => (g.id === loaded.id ? loaded : g))
          : [...prev, loaded];
      });
      setDraft(loaded);
      setNoticeVisible(false);
    },
  });

  useEffect(() => {
    setInputHint(null);
    setLogsTestFeedback(null);
    setCustomChannel("");
    setCustomIgnoredChannel("");
    setCustomRole("");
    setNoticeVisible(false);
  }, [selectedId, activeSection]);

  const now = useMinuteNow(
    Boolean(selectedId) && (activeSection === "newbie" || activeSection === "overview"),
    previewStart,
    `${selectedId}:${activeSection}`,
  );

  const savedCurrent = useMemo(
    () => savedGuilds.find((g) => g.id === selectedId) ?? savedGuilds[0]!,
    [savedGuilds, selectedId],
  );

  useEffect(() => {
    if (!isLive) {
      setDraft(savedCurrent);
      setLogsTestFeedback(null);
    }
  }, [savedCurrent, isLive, selectedId]);

  useEffect(() => {
    if (hash.endsWith("/newbie/fila") && !configLoading && draft.id === selectedId) {
      queueRef.current?.scrollIntoView({ block: "center" });
      queueRef.current?.focus({ preventScroll: true });
    }
  }, [hash, configLoading, draft.id, selectedId]);

  const activeResources = isLive ? guildResources : PREVIEW_RESOURCES;
  const activeMemos = isLive
    ? guildMemos
    : clearedPreviews.includes(draft.id) ? [] : PREVIEW_MEMOS;
  const activeAiRuntime = isLive ? aiRuntime : PREVIEW_AI_RUNTIME;
  const activePendingNewbies = useMemo<PendingNewbiesInfo>(() => {
    if (isLive) return pendingNewbies;
    if (selectedId !== DEFAULT_GUILDS[0].id) return EMPTY_PENDING_NEWBIES;
    return {
      count: 2,
      entries: [
        { userId: "300300300300300301", roleId: "200200200200200204", expiresAt: previewStart + 4 * 3_600_000 },
        { userId: "300300300300300302", roleId: "200200200200200204", expiresAt: previewStart + 18 * 3_600_000 },
      ],
    };
  }, [isLive, pendingNewbies, selectedId, previewStart]);

  const { channelMap, roleMap, formatChannelLabel, formatRoleLabel } = useResourceMaps(activeResources);

  const botInviteBase = auth.bot?.id
    ? `https://web.fluxer.app/oauth2/authorize?client_id=${auth.bot.id}&scope=bot&permissions=8`
    : ACE_META.inviteUrl;
  const dirty = useMemo(
    () => selectedId === draft.id && JSON.stringify(draft) !== JSON.stringify(savedCurrent),
    [selectedId, draft, savedCurrent],
  );
  const issue = useMemo(
    () => validateDraft(draft, isLive, savedCurrent),
    [draft, isLive, savedCurrent],
  );
  const busy = saving || clearingMemos || testingLogs;
  useDraftGuard(guard, selectedId, dirty, busy, isLive ? null : savedGuilds[0].id);
  const dirtyRef = useRef(dirty);
  const busyRef = useRef(busy);
  dirtyRef.current = dirty;
  busyRef.current = busy;

  const handleLogout = useCallback(async () => {
    if (busyRef.current || !window.confirm(dirtyRef.current
      ? "Descartar as alterações não salvas e sair da conta?"
      : "Sair da sua conta do Fluxer no painel?")) return;
    try {
      const response = await fetch("/api/auth/logout", {
        method: "POST",
        credentials: "include",
      });
      if (!response.ok) throw new Error();
    } catch {
      window.alert("Não foi possível sair da conta. Tente novamente.");
      return;
    }
    setAuth((prev) => ({
      ...prev,
      authenticated: false,
      user: null,
      guilds: [],
    }));
    setSavedGuilds(loadSavedGuilds());
    setGuildMemos([]);
    guard.current = null;
    window.location.replace("#/dashboard");
  }, [guard, setGuildMemos]);

  useEffect(() => {
    if (!onSessionChange) return;
    if (auth.authenticated && auth.user) {
      onSessionChange({
        username: auth.user.username,
        discriminator: auth.user.discriminator ?? null,
        avatarUrl: auth.user.avatarUrl,
        inviteUrl: botInviteBase,
        logout: () => void handleLogout(),
      });
    } else {
      onSessionChange(null);
    }
    return () => {
      onSessionChange(null);
    };
  }, [auth.authenticated, auth.user, botInviteBase, handleLogout, onSessionChange]);

  const handleSave = async () => {
    if (!dirty || busy || validateDraft(draft, isLive, savedCurrent)) return;
    setSaving(true);
    setNoticeVisible(false);
    if (isLive) {
      try {
        const res = await fetch(`/api/guilds/${draft.id}/config`, {
          method: "PUT",
          credentials: "include",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(buildGuildConfigPutPayload(draft, savedCurrent)),
        });
        if (!res.ok) {
          const error = await res.json().catch(() => null);
          showToast(error?.error || "Não foi possível salvar. Tente novamente.", "error");
          return;
        }
        const updated = (await res.json()) as GuildConfigApiResponse;
        const normalized = mapApiConfigToGuild({ id: draft.id, name: draft.name }, updated);
        setSavedGuilds((prev) =>
          prev.map((item) => (item.id === normalized.id ? normalized : item)),
        );
        setDraft(normalized);
        if (updated?.pendingNewbies) setPendingNewbies(normalizePendingNewbies(updated.pendingNewbies));
        if (updated?.guildMemos) setGuildMemos(normalizeGuildMemos(updated.guildMemos));
        setAiRuntime(normalizeAiRuntime(updated?.aiRuntime));
        showToast("Alterações salvas no bot.", "ok");
      } catch {
        showToast("Erro ao salvar no servidor. Tente novamente.", "error");
      } finally {
        setSaving(false);
      }
      return;
    }

    const nextGuilds = savedGuilds.map((item) =>
      item.id === draft.id ? draft : item,
    );
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(nextGuilds));
      setSavedGuilds(nextGuilds);
      showToast("Configurações salvas neste navegador.");
    } catch {
      showToast("Não foi possível salvar neste navegador.", "error");
    } finally {
      setSaving(false);
    }
  };

  const handleReset = () => {
    setDraft(savedCurrent);
    setNoticeVisible(false);
    setLogsTestFeedback(null);
  };

  const handleClearMemos = async () => {
    if (!window.confirm(`Apagar todas as memórias de ${draft.name}? Esta ação é permanente.`)) return;
    setClearingMemos(true);
    if (!isLive) {
      setClearedPreviews((ids) => [...ids, draft.id]);
      setClearingMemos(false);
      showToast("Memórias da prévia limpas.", "ok");
      return;
    }
    try {
      const res = await fetch(`/api/guilds/${draft.id}/memos`, {
        method: "DELETE",
        credentials: "include",
      });
      if (!res.ok) throw new Error("Clear memos failed");
      setGuildMemos([]);
      showToast("Memórias do servidor limpas.", "ok");
    } catch {
      showToast("Não foi possível limpar as memórias.", "error");
    } finally {
      setClearingMemos(false);
    }
  };

  const resolvedDraftLogChannel = useMemo(
    () => resolveDraftLogChannel(draft.logs),
    [draft.logs],
  );

  const handleSendLogsTest = async () => {
    setTestingLogs(true);
    setLogsTestFeedback(null);
    if (!isLive) {
      const channelLabel = resolvedDraftLogChannel
        ? formatChannelLabel(resolvedDraftLogChannel)
        : "#logs";
      setTestingLogs(false);
      setLogsTestFeedback({
        tone: "ok",
        text: `Prévia: embed de teste simulado em ${channelLabel}.`,
      });
      return;
    }
    try {
      const payload =
        resolvedDraftLogChannel && ID_RE.test(resolvedDraftLogChannel)
          ? { channelId: resolvedDraftLogChannel }
          : {};
      const res = await fetch(`/api/guilds/${draft.id}/logs/test`, {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as {
        ok?: boolean;
        channelId?: string;
        error?: string;
      };
      if (!res.ok) {
        const message = data.error || "Não foi possível enviar o teste.";
        setLogsTestFeedback({ tone: "error", text: message });
        showToast(message, "error");
        return;
      }
      const label = data.channelId ? formatChannelLabel(data.channelId) : "canal configurado";
      const okMsg = `Embed de teste enviado em ${label}.`;
      setLogsTestFeedback({ tone: "ok", text: okMsg });
      showToast(okMsg, "ok");
    } catch {
      const errMsg = "Falha de rede ao enviar teste de logs.";
      setLogsTestFeedback({ tone: "error", text: errMsg });
      showToast(errMsg, "error");
    } finally {
      setTestingLogs(false);
    }
  };

  if (auth.loading) {
    return <DashboardSkeleton />;
  }

  if (!isLive && (!previewMode || server === "entrar" || (server && ID_RE.test(server)) || (authError && !server))) {
    return (
      <DashboardLogin auth={auth} authError={authError} previewMode={previewMode} />
    );
  }

  if (!activeGuildMeta) {
    return (
      <DashboardDirectory
        guilds={selectableGuilds}
        others={liveGuildsWithoutBot}
        isLive={isLive}
        invite={botInviteBase}
        serverSearch={serverSearch}
        setServerSearch={setServerSearch}
      />
    );
  }

  const activeGuildName = activeGuildMeta.name;
  const { label, description } = sections[activeSection];
  const waiting = (isLive && configLoading) || draft.id !== selectedId;

  return (
    <main id="conteudo" tabIndex={-1} className="dashboard-editor">
      <DashboardNavigation
        guild={activeGuildMeta}
        guilds={selectableGuilds}
        invite={botInviteBase}
        live={isLive}
        current={activeSection}
      />
      <section className="dashboard-content">
        <header className="dash-title">
          <div>
            <h1>{label}</h1>
            <p>{description || (isLive
              ? `Configurações do Ace em ${activeGuildName}.`
              : "Servidor de exemplo. As alterações ficam só neste navegador.")}</p>
          </div>
          {isLive && !configError && (
            <AceButton variant="outline" size="sm" disabled={dirty || busy || waiting}
              onClick={reloadConfig} icon={<AceIcon icon={Renew} />}>
              Atualizar
            </AceButton>
          )}
        </header>
        {isLive && configError ? (
          <AceCard variant="outline">
            <p role="alert">{configError}</p>
            <AceButton variant="outline" onClick={reloadConfig}>Tentar novamente</AceButton>
          </AceCard>
        ) : waiting ? (
          <>
            <p className="sr-only" role="status">Carregando configurações de {activeGuildName}…</p>
            <DashboardContentSkeleton />
          </>
        ) : (
          <>
            {resourcesUnavailable && isLive && (
              <p role="status">Não foi possível listar os canais e cargos. Use os IDs ou atualize o painel.</p>
            )}
            <div inert={saving} key={selectedId} data-section={activeSection}>
            {activeSection === "overview" && (
              <DashboardSectionOverview
                draft={draft}
                setDraft={setDraft}
                isLive={isLive}
                resourcesUnavailable={resourcesUnavailable}
                activeResources={activeResources}
                activePendingNewbies={activePendingNewbies}
                now={now}
                formatRoleLabel={formatRoleLabel}
                formatChannelLabel={formatChannelLabel}
              />
            )}

            {activeSection === "ai" && (
              <DashboardSectionAi
                draft={draft}
                setDraft={setDraft}
                isLive={isLive}
                busy={busy}
                channelMap={channelMap}
                activeAiRuntime={activeAiRuntime}
                activeMemos={activeMemos}
                clearingMemos={clearingMemos}
                onClearMemos={() => void handleClearMemos()}
                customChannel={customChannel}
                setCustomChannel={setCustomChannel}
                inputHint={inputHint}
                setInputHint={setInputHint}
              />
            )}

            {activeSection === "autorole" && (
              <DashboardSectionAutorole
                draft={draft}
                setDraft={setDraft}
                isLive={isLive}
                roleMap={roleMap}
                customRole={customRole}
                setCustomRole={setCustomRole}
                inputHint={inputHint}
                setInputHint={setInputHint}
              />
            )}

            {activeSection === "newbie" && (
              <DashboardSectionNewbie
                draft={draft}
                setDraft={setDraft}
                roleMap={roleMap}
                formatRoleLabel={formatRoleLabel}
                activePendingNewbies={activePendingNewbies}
                now={now}
                queueRef={queueRef}
              />
            )}

            {activeSection === "logs" && (
              <DashboardSectionLogs
                draft={draft}
                setDraft={setDraft}
                isLive={isLive}
                channelMap={channelMap}
                formatChannelLabel={formatChannelLabel}
                resolvedDraftLogChannel={resolvedDraftLogChannel}
                testingLogs={testingLogs}
                logsTestFeedback={logsTestFeedback}
                onSendTest={() => void handleSendLogsTest()}
                clearTestFeedback={() => setLogsTestFeedback(null)}
                customIgnoredChannel={customIgnoredChannel}
                setCustomIgnoredChannel={setCustomIgnoredChannel}
                inputHint={inputHint}
                setInputHint={setInputHint}
              />
            )}

            {activeSection === "reactionrole" && (
              <DashboardSectionReactionrole
                draft={draft}
                setDraft={setDraft}
                busy={busy}
                channelMap={channelMap}
                roleMap={roleMap}
                formatChannelLabel={formatChannelLabel}
                formatRoleLabel={formatRoleLabel}
                inputHint={inputHint}
                setInputHint={setInputHint}
                newReactionMessage={newReactionMessage}
                setNewReactionMessage={setNewReactionMessage}
                newReactionChannel={newReactionChannel}
                setNewReactionChannel={setNewReactionChannel}
              />
            )}

            {activeSection === "general" && (
              <DashboardSectionGeneral draft={draft} setDraft={setDraft} />
            )}

            </div>
            {dirty && (
              <DashboardSaveBar
                issue={issue}
                busy={busy}
                saving={saving}
                draftId={draft.id}
                onReset={handleReset}
                onSave={() => void handleSave()}
              />
            )}
          </>
        )}
      </section>
      <DashboardToast
        notice={notice}
        noticeVisible={noticeVisible}
        onClose={() => setNotice(null)}
      />
    </main>
  );
}
