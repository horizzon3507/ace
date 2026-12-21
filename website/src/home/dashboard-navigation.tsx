import { useEffect, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import {
  Check, Server, ChevronRight, ChevronsUpDown,
  Plus, X,
} from "./ui-icons";
import {
  AgentIcon, AutoroleIcon, LogsIcon, NewbieIcon, OverviewIcon, PrefixIcon, ReactionRoleIcon, createIcon,
} from "./dashboard-icons";
import { AceAvatar } from "@/brand/ace-ui";
import { routeHref, type RouteGuard } from "@/lib/router";

const MetricsIcon = createIcon("MetricsIcon", () => (
  <path d="M4 4v16h17M9 15v-4m5 4V5m5 10V8" fill="none" stroke="var(--ace-line, currentColor)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
));

const ActivityIcon = createIcon("ActivityIcon", () => (
  <path d="M2 12h5l3-9 4 18 3-9h5" fill="none" stroke="var(--ace-line, currentColor)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
));

const TicketsIcon = createIcon("TicketsIcon", () => (
  <path d="M5 5h14q2 0 2 2v2a3 3 0 0 0 0 6v2q0 2-2 2H5q-2 0-2-2v-2a3 3 0 0 0 0-6V7q0-2 2-2Zm10 3v1m0 3v1m0 3v.2"
    fill="none" stroke="var(--ace-line, currentColor)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
));

export const sections = {
  overview: { label: "Visão geral", icon: OverviewIcon, description: "" },
  general: { label: "Prefixo", icon: PrefixIcon, description: "Escolha o que vem antes de cada comando." },
  ai: { label: "Agente", icon: AgentIcon, description: "Escolha como e onde o Ace responde às menções." },
  autorole: { label: "Autorole", icon: AutoroleIcon, description: "Defina quais cargos o Ace entrega na entrada de pessoas e bots." },
  newbie: { label: "Novato", icon: NewbieIcon, description: "Defina um cargo temporário para quem entra e acompanhe as remoções." },
  logs: { label: "Logs", icon: LogsIcon, description: "Escolha quais eventos registrar e onde receber os registros." },
  tickets: { label: "Tickets", icon: TicketsIcon, description: "Escolha quem atende os pedidos de suporte e acompanhe os canais privados." },
  metrics: { label: "Métricas", icon: MetricsIcon, description: "Acompanhe a atividade do servidor e programe retrospectivas." },
  activity: { label: "Cargos por Atividade", icon: ActivityIcon, description: "Escolha quais cargos os membros ganham ao conversar no servidor." },
  reactionrole: { label: "Cargos por Reação", icon: ReactionRoleIcon, description: "Ligue emojis de mensagens a cargos; reagir entrega o cargo e tirar a reação remove." },
};

export type DashboardSection = keyof typeof sections;
export const moduleGroups = [
  { label: "Sistemas", ids: ["ai", "tickets", "logs", "metrics"] },
  { label: "Cargos", ids: ["autorole", "newbie", "reactionrole", "activity"] },
] as const;
export const modules = moduleGroups.flatMap(group => [...group.ids]);
export type ModuleId = typeof modules[number];

export function dashboardRoute(hash: string) {
  const [, server, section] = hash.split("?")[0].replace(/^#/, "").split("/").filter(Boolean);
  return {
    server: server || null,
    section: Object.hasOwn(sections, section) ? section as DashboardSection : "overview" as const,
  };
}

export function guildHref(id: string, section: DashboardSection = "overview") {
  return `#/dashboard/${id}/${section}`;
}

export function useDraftGuard(guard: RefObject<RouteGuard | null>, id: string | null, dirty: boolean, busy: boolean, defaultId: string | null) {
  useEffect(() => {
    if (!id || (!dirty && !busy)) return;
    const beforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    guard.current = (next) => {
      if (next.page === "dashboard" && (dashboardRoute(next.hash).server ?? defaultId) === id) return true;
      return !busy && window.confirm("Descartar as alterações não salvas e sair deste servidor?");
    };
    window.addEventListener("beforeunload", beforeUnload);
    return () => {
      guard.current = null;
      window.removeEventListener("beforeunload", beforeUnload);
    };
  }, [guard, id, dirty, busy, defaultId]);
}

type Guild = { id: string; name: string; iconUrl: string | null };

export function DashboardNavigation({ guild, guilds, current, invite }: {
  guild: Guild;
  guilds: readonly Guild[];
  current: DashboardSection;
  invite: string;
}) {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const drawer = useRef<HTMLDialogElement>(null);
  const picker = useRef<HTMLDialogElement>(null);
  const close = () => drawer.current?.close();

  useEffect(() => {
    setSlot(document.getElementById("dashboard-nav-slot"));
  }, []);

  useEffect(() => {
    const media = window.matchMedia("(max-width: 1120px)");
    const open = () => {
      if (media.matches) drawer.current?.showModal();
    };
    const onChange = () => {
      if (!media.matches) drawer.current?.close();
    };
    window.addEventListener("dash-open-menu", open);
    media.addEventListener("change", onChange);
    return () => {
      window.removeEventListener("dash-open-menu", open);
      media.removeEventListener("change", onChange);
    };
  }, []);

  if (!slot) return null;

  const switcher = (
    <button className="dash-picker" aria-haspopup="dialog" onClick={() => {
      close();
      picker.current?.showModal();
    }} title={`Trocar servidor, atual ${guild.name}`}>
      <span aria-hidden="true"><AceAvatar src={guild.iconUrl ?? undefined} name={guild.name} size="sm" /></span>
      <span>{guild.name}</span>
      <ChevronsUpDown size={16} />
    </button>
  );

  const sectionLink = (id: DashboardSection) => {
    const { label, icon: Icon } = sections[id];
    return (
      <a key={id} aria-current={current === id ? "page" : undefined} href={guildHref(guild.id, id)}>
        <Icon size={18} />
        {label}
      </a>
    );
  };

  const links = (
    <nav className="dash-nav" aria-label="Seções do painel" onClick={close}>
      <div className="dash-nav-group" role="group" aria-label="Servidor">
        <span aria-hidden="true">Servidor</span>
        {sectionLink("overview")}
        {sectionLink("general")}
      </div>
      {moduleGroups.map(({ label, ids }) => (
        <div className="dash-nav-group" role="group" aria-label={label} key={label}>
          <span aria-hidden="true">{label}</span>
          {ids.map(sectionLink)}
        </div>
      ))}
    </nav>
  );

  const extraLinks = (
    <div className="dash-links">
      <a href={invite} target="_blank" rel="noopener noreferrer"><Plus size={16} />Adicionar Ace</a>
      <a href="#/dashboard/servidores"><Server size={16} />Meus servidores</a>
    </div>
  );

  return (
    <>
      {createPortal(
        <div className="dash-top">
          {switcher}
          {links}
          {extraLinks}
        </div>,
        slot,
      )}
      {createPortal(
        <div className="dash-top dash-dialogs">
          <dialog ref={drawer} className="dash-drawer" aria-label="Menu do servidor" onClick={(e) => {
            if (e.target === e.currentTarget) close();
          }}>
            <div>
              <header className="dash-drawer-head">
                <span>Menu</span>
                <button type="button" aria-label="Fechar menu" className="dash-icon" onClick={close}><X size={18} /></button>
              </header>
              <div className="dash-drawer-switcher">{switcher}</div>
              {links}
              <nav className="dash-links dash-mobile-reference" aria-label="Referências">
                <a href={routeHref("docs")}>Documentação</a>
                <a href={routeHref("commands")}>Comandos</a>
              </nav>
              {extraLinks}
            </div>
          </dialog>
          <dialog ref={picker} className="dash-chooser" aria-label="Trocar servidor" onClick={(e) => {
            if (e.target === e.currentTarget) picker.current?.close();
          }}>
            <div>
              <header>
                <h2>Trocar servidor</h2>
                <button type="button" aria-label="Fechar" className="dash-icon" onClick={() => picker.current?.close()}><X size={18} /></button>
              </header>
              <div className="dash-choices">
                {guilds.map((item) => (
                  <a key={item.id} href={guildHref(item.id, current)} onClick={() => picker.current?.close()}>
                    <AceAvatar src={item.iconUrl ?? undefined} name={item.name} size="sm" />
                    <span>{item.name}</span>
                    {item.id === guild.id && <Check size={18} />}
                  </a>
                ))}
              </div>
              <a className="dash-all" href="#/dashboard/servidores">Ver todos os servidores <ChevronRight size={16} /></a>
              <a className="dash-all" href={invite} target="_blank" rel="noopener noreferrer">Adicionar Ace <Plus size={16} /></a>
            </div>
          </dialog>
        </div>,
        document.body,
      )}
    </>
  );
}
