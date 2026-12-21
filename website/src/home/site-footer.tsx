import { useState, type ComponentType } from "react";
import { ACE_META } from "@/data/ace";
import { routeHref, type RouteId } from "@/lib/router";
import { AceStaticSvg } from "./ace-static";
import { ArrowUpRightIcon } from "./icons";
import {
  GettingStartedIcon,
  ProductIcon,
  ProjectIcon,
  ReferenceIcon,
} from "@/icons/src";

const FOOTER_COLUMNS: readonly {
  readonly title: string;
  readonly icon: ComponentType<{ readonly size?: number | string }>;
  readonly links: readonly {
    readonly label: string;
    readonly href: string;
    readonly external?: boolean;
  }[];
}[] = [
  {
    title: "Produto",
    icon: ProductIcon,
    links: [
      { label: "Comandos", href: routeHref("commands") },
      { label: "Agente de IA", href: routeHref("agent") },
      { label: "Dashboard", href: routeHref("dashboard") },
      { label: "Novidades", href: routeHref("changelog") },
    ],
  },
  {
    title: "Referência",
    icon: ReferenceIcon,
    links: [
      { label: "Documentação", href: routeHref("docs") },
      { label: "Guia de início", href: routeHref("docs", "inicio") },
      { label: "Guia do painel", href: routeHref("docs", "dashboard") },
      { label: "Recursos", href: "#recursos" },
      { label: "Perguntas", href: "#duvidas" },
    ],
  },
  {
    title: "Começar",
    icon: GettingStartedIcon,
    links: [
      { label: "Adicionar ao Fluxer", href: routeHref("dashboard") },
      { label: "Demonstração", href: "#demonstracao" },
      { label: "Guia de início", href: routeHref("docs", "inicio") },
      { label: "Configuração", href: routeHref("docs", "configuracao") },
    ],
  },
  {
    title: "Projeto",
    icon: ProjectIcon,
    links: [
      { label: "Projeto", href: routeHref("project") },
      { label: "Licença", href: routeHref("docs", "licenca") },
      { label: "Segurança", href: routeHref("docs", "seguranca") },
      { label: "Termos e privacidade", href: routeHref("docs", "termos") },
      { label: "GitHub", href: ACE_META.repoUrl, external: true },
    ],
  },
];


function ArrowUpIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path
        d="M8 13V3M8 3 3.5 7.5M8 3l4.5 4.5"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function SiteFooter({ activePage }: { activePage?: RouteId }) {
  const inviteUrl = routeHref("dashboard");
  const [footerBlinkAt, setFooterBlinkAt] = useState(0);
  const footerHref = (href: string) =>
    activePage !== "home" && href.startsWith("#") && !href.startsWith("#/")
      ? `${routeHref("home")}${href.slice(1)}`
      : href;

  const handleToTop = () => {
    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    window.scrollTo({
      top: 0,
      behavior: prefersReducedMotion ? "auto" : "smooth",
    });
  };

  return (
    <>
      <div className="wrap footer-wrap">
        <div className="footer-top">
          <div className="footer-brand">
            <a
              className="footer-logo"
              href={routeHref("home")}
              onPointerEnter={() => setFooterBlinkAt(performance.now())}
              onFocus={() => setFooterBlinkAt(performance.now())}
            >
              <AceStaticSvg
                size={24}
                className="footer-ace"
                blinkAt={footerBlinkAt}
              />
              <b>Ace</b>
            </a>
            <p className="footer-tagline">
              Leve o seu servidor para as alturas com o Ace.
            </p>
            <p className="footer-note">
              Criado e mantido por horizzon3507, um projeto independente de
              código aberto para o Fluxer.
            </p>
            <div className="footer-actions">
              <a
                className="footer-cta footer-cta-primary"
                href={inviteUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                Adicionar ao Fluxer
              </a>
              <a className="footer-cta" href={routeHref("commands")}>
                Explorar comandos
              </a>
            </div>
          </div>

          <div className="footer-cols">
            {FOOTER_COLUMNS.map((column) => (
              <div className="footer-col" key={column.title}>
                <span className="footer-label">
                  <column.icon size={15} />
                  {column.title}
                </span>
                {column.links.map((link) => (
                  <a
                    key={link.label}
                    href={footerHref(link.href)}
                    target={link.external ? "_blank" : undefined}
                    rel={link.external ? "noopener noreferrer" : undefined}
                  >
                    {link.label}
                    {link.external && <ArrowUpRightIcon />}
                  </a>
                ))}
              </div>
            ))}
          </div>
        </div>

        <div className="footer-bottom">
          <div className="footer-legal">
            <p className="footer-legal-main">
              <b>Ace</b>
              <span>© 2026 horyworks</span>
            </p>
          </div>
          <div className="footer-bottom-right">
            <span className="footer-version">
              {ACE_META.version}
              {ACE_META.commit ? ` (${ACE_META.commit})` : ""}
            </span>
            <button
              className="to-top"
              type="button"
              aria-label="Voltar ao topo"
              onClick={handleToTop}
            >
              <ArrowUpIcon />
            </button>
          </div>
        </div>
      </div>
    </>
  );
}
