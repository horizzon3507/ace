import { useEffect, useRef, useState, type RefObject } from "react";
import { createPortal } from "react-dom";
import {
  ArrowLeft, Check, Server, ChevronRight, ChevronsUpDown,
  Plus, X,
} from "./ui-icons";
import {
  AgentIcon, AutoroleIcon, LogsIcon, NewbieIcon, OverviewIcon, PrefixIcon, ReactionRoleIcon,
} from "./dashboard-icons";
import { AceAvatar } from "@/brand/ace-ui";
import { routeHref, type RouteGuard } from "@/lib/router";

export const sections = {
  overview: { label: "Visão geral", icon: OverviewIcon, description: "" },
  general: { label: "Prefixo", icon: PrefixIcon, description: "Escolha o que vem antes de cada comando." },
  ai: { label: "Agente", icon: AgentIcon, description: "Escolha como e onde o Ace responde às menções." },
  autorole: { label: "Autorole", icon: AutoroleIcon, description: "Defina quais cargos o Ace entrega na entrada de pessoas e bots." },
  newbie: { label: "Novato", icon: NewbieIcon, description: "Defina um cargo temporário para quem entra e acompanhe as remoções." },
  logs: { label: "Logs", icon: LogsIcon, description: "Escolha quais eventos registrar e onde receber os registros." },
  reactionrole: { label: "Cargos por Reação", icon: ReactionRoleIcon, description: "Ligue emojis de mensagens a cargos; reagir entrega o cargo e tirar a reação remove." },
};

export type DashboardSection = keyof typeof sections;
export const modules = ["ai", "autorole", "newbie", "logs", "reactionrole"] as const;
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

export function DashboardNavigation({ guild, guilds, current, invite, live }: {
  guild: Guild;
  guilds: readonly Guild[];
  current: DashboardSection;
  invite: string;
  live: boolean;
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
      {sectionLink("overview")}
      {sectionLink("general")}
      <span className="dash-nav-sep" aria-hidden="true" />
      {modules.map((id) => sectionLink(id))}
    </nav>
  );

  const extraLinks = (
    <div className="dash-links">
      <a href={invite} target="_blank" rel="noopener noreferrer"><Plus size={16} />Adicionar Ace</a>
      <a href="#/dashboard/servidores"><Server size={16} />Meus servidores</a>
      <a href={routeHref("home")}><ArrowLeft size={16} />Voltar ao site</a>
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
              {!live && <p>Os servidores de exemplo salvam as configurações apenas neste navegador.</p>}
            </div>
          </dialog>
        </div>,
        document.body,
      )}
    </>
  );
}
