import { copyText } from "@/lib/clipboard";
import "./pages.css";
import {
  lazy,
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
import {
  ACE_COMMANDS,
  COMMAND_CATEGORIES,
  COMMAND_CATEGORY_DESCRIPTIONS,
  type AceCommand,
  type CommandCategory,
} from "@/data/commands";
import {
  COMMANDS_GROUP,
  DOC_GROUPS,
  DOCS_PAGES,
  type DocGroupId,
  type DocPage,
  type DocSection,
} from "@/data/docs";
import { routeHref } from "@/lib/router";
import { commandCategoryId } from "./command-catalog";
import { DocsCommandsCatalog } from "./docs-commands";
import { DocsInlineText, DocsVisual } from "./docs-visuals";
import { ArrowUpRightIcon } from "./icons";
import { Search } from "./ui-icons";

const AceStudioPanel = lazy(() =>
  import("./ace-studio-panel").then((module) => ({ default: module.AceStudioPanel })),
);

type DocsPageProps = {
  readonly slug: string;
};

type ExtendedDocPage = Omit<DocPage, "group"> & {
  readonly group: DocGroupId;
  readonly command?: AceCommand;
};

const HEX_COLOR_RE = /^#[0-9a-f]{6}$/i;

const COMMAND_CATEGORY_TIPS: Readonly<Record<CommandCategory, readonly string[]>> = {
  "Moderação": [
    "Confirme a permissão do autor e a hierarquia de cargos antes de punir.",
    "Use um motivo curto e claro; ele ajuda no audit log e nos logs de moderação.",
    "Para interromper um incidente, prefira timeout ou lock antes de expulsar ou banir.",
  ],
  "Servidor": [
    "Use menção ou ID quando o nome do cargo ou canal tiver espaços.",
    "Cargos e canais exigem permissões equivalentes no Fluxer para o autor e para o Ace.",
    "a.private e a.unprivate alteram apenas a permissão Ver canais de @everyone no canal.",
  ],
  "Configuração": [
    "As mesmas opções ficam no painel do servidor, no módulo correspondente.",
    "As alterações valem apenas para o servidor atual e são salvas no store do bot.",
    "Confira o módulo relacionado abaixo para ver exemplos completos e limites.",
  ],
  "Informações": [
    "Esta categoria fala só sobre o próprio Ace: latência, tempo online, versão e ajuda.",
    "Quando o escopo inclui DM, o comando funciona também fora de servidor.",
    "Use a.ajuda para ver o catálogo paginado no próprio Fluxer.",
  ],
  "Utilidades": [
    "O resultado é enviado no canal onde o comando foi chamado.",
    "Avatares, banners, ícones e dados de usuários e do servidor ficam nesta categoria.",
    "Dumps geram arquivos zip com os emojis ou stickers do servidor.",
  ],
};

const COMMAND_RELATED: Readonly<Record<string, readonly string[]>> = {
  kick: ["moderacao", "cmd-ban"],
  ban: ["moderacao", "cmd-kick"],
  softban: ["moderacao", "cmd-ban"],
  unban: ["moderacao", "cmd-ban"],
  timeout: ["moderacao"],
  lock: ["moderacao-canais", "cmd-unlock"],
  unlock: ["moderacao-canais", "cmd-lock"],
  clear: ["moderacao-canais", "cmd-purge"],
  purge: ["moderacao-canais", "cmd-clear"],
  cargo: ["dashboard", "autorole"],
  canal: ["dashboard", "prefixo"],
  servidor: ["dashboard", "configuracao-avancada"],
  private: ["moderacao-canais", "cmd-unprivate"],
  unprivate: ["moderacao-canais", "cmd-private"],
  description: ["moderacao-canais", "cmd-canal"],
  setprefix: ["prefixo", "dashboard"],
  novato: ["novato", "dashboard-novato"],
  ajuda: ["inicio"],
  ping: ["inicio"],
  uptime: ["inicio"],
  changelog: ["inicio"],
  userinfo: ["inicio"],
  guildinfo: ["inicio"],
  avatar: ["marca"],
  userbanner: ["marca"],
  guildicon: ["marca"],
  guildbanner: ["marca"],
  emojilist: ["inicio"],
  emojidump: ["inicio"],
  stickerdump: ["inicio"],
  iddrop: ["inicio"],
};

function buildCommandDoc(cmd: AceCommand): ExtendedDocPage {
  const related = COMMAND_RELATED[cmd.id] ?? [];
  const permissionTip = cmd.permission
    ? `Exige a permissão ${cmd.permission} no servidor.`
    : "Não exige permissão especial do autor.";
  const scopeTip =
    cmd.scope === "Servidor"
      ? "Só funciona dentro de um servidor."
      : "Funciona em servidor e também em mensagem direta.";
  return {
    slug: `cmd-${cmd.id}`,
    title: cmd.name,
    group: "Comandos",
    summary: cmd.description,
    command: cmd,
    ...(related.length > 0 ? { related } : {}),
    sections: [
      {
        id: "uso",
        heading: "Uso e exemplo",
        paragraphs: [
          `Execute ${cmd.usage} no chat para acionar este comando. Se o servidor usar outro prefixo configurado via a.setprefix, substitua a. pelo prefixo escolhido.`,
          "Na sintaxe, substitua o que está entre < > pelos seus dados, como @usuario ou um ID. O que está entre [ ] é opcional.",
          `Categoria: ${cmd.category}. ${COMMAND_CATEGORY_DESCRIPTIONS[cmd.category]}`,
        ],
        code: {
          title: `exemplo, ${cmd.name}`,
          copyLabel: `Copiar exemplo de ${cmd.name}`,
          content: cmd.example,
        },
      },
      {
        id: "detalhes",
        heading: "Detalhes",
        paragraphs: [],
        table: {
          caption: `Propriedades de ${cmd.name}`,
          headers: ["Campo", "Valor"],
          rows: [
            ["Sintaxe", cmd.usage],
            ["Categoria", cmd.category],
            ["Onde funciona", cmd.scope],
            ["Permissão necessária", cmd.permission ?? "Livre para todos"],
            ["Aliases", String(cmd.aliases.length)],
          ],
        },
      },
      {
        id: "dicas",
        heading: "Dicas e limites",
        paragraphs: [],
        bullets: [
          permissionTip,
          scopeTip,
          ...COMMAND_CATEGORY_TIPS[cmd.category],
        ],
      },
      {
        id: "aliases",
        heading: "Aliases",
        paragraphs: [
          cmd.aliases.length > 0
            ? `Você também pode chamar ${cmd.name} usando qualquer um dos ${cmd.aliases.length} atalhos abaixo com o prefixo do servidor.`
            : `${cmd.name} não tem aliases; use o nome completo com o prefixo do servidor.`,
        ],
      },
    ],
  };
}

const COMMAND_DOCS: readonly ExtendedDocPage[] = ACE_COMMANDS.map(buildCommandDoc);

const COMMANDS_OVERVIEW_DOC: ExtendedDocPage = {
  slug: "comandos",
  title: "Comandos",
  group: COMMANDS_GROUP.label,
  summary:
    "Catálogo completo dos comandos do Ace, com busca, filtros por categoria e escopo, exemplos e links para a referência de cada comando.",
  related: ["inicio", "prefixo", "autorole", "agente-configuracao"],
  sections: COMMAND_CATEGORIES.map((category) => ({
    id: commandCategoryId(category),
    heading: category,
    paragraphs: [COMMAND_CATEGORY_DESCRIPTIONS[category]],
  })),
};

const GUIDE_GROUPS = DOC_GROUPS.map((group) => ({
  ...group,
  docs: DOCS_PAGES.filter((doc) => doc.group === group.label),
}));
const COMMAND_GROUPS = COMMAND_CATEGORIES.map((category) => ({
  category,
  docs: COMMAND_DOCS.filter((doc) => doc.command?.category === category),
})).filter(({ docs }) => docs.length > 0);

const ALL_DOCS: readonly ExtendedDocPage[] = [
  ...GUIDE_GROUPS.flatMap(({ docs }) => docs),
  COMMANDS_OVERVIEW_DOC,
  ...COMMAND_GROUPS.flatMap(({ docs }) => docs),
];

function normalizeSearch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase();
}

const SEARCH_INDEX = ALL_DOCS.map((doc) =>
  normalizeSearch(
    [
      doc.title,
      doc.summary,
      doc.group,
      doc.command?.name ?? "",
      doc.command?.description ?? "",
      doc.command?.category ?? "",
      ...(doc.command?.aliases ?? []),
      ...doc.sections.map((section) => section.heading),
    ].join(" "),
  ),
);

function docLinkClass(active: boolean, mono = false): string {
  return [
    "docs-index-link",
    active ? "active" : "",
    mono ? "mono" : "",
  ]
    .filter(Boolean)
    .join(" ");
}

function DocsCommandCategory({
  category,
  docs,
  currentSlug,
  onNavigate,
}: {
  readonly category: CommandCategory;
  readonly docs: readonly ExtendedDocPage[];
  readonly currentSlug: string;
  readonly onNavigate?: () => void;
}) {
  const active = docs.some((doc) => doc.slug === currentSlug);
  const [open, setOpen] = useState(true);

  useEffect(() => {
    if (active) setOpen(true);
  }, [active]);

  return (
    <details
      className="docs-index-category"
      open={open}
      onToggle={(event) => setOpen(event.currentTarget.open)}
      title={COMMAND_CATEGORY_DESCRIPTIONS[category]}
    >
      <summary>
        <span>{category}</span>
        <span className="docs-index-badge">{docs.length}</span>
      </summary>
      <div className="docs-index-category-links">
        {docs.map((doc) => {
          const isActive = doc.slug === currentSlug;
          return (
            <a
              key={doc.slug}
              href={routeHref("docs", doc.slug)}
              aria-current={isActive ? "page" : undefined}
              className={docLinkClass(isActive, true)}
              onClick={onNavigate}
            >
              {doc.command?.name ?? doc.title}
            </a>
          );
        })}
      </div>
    </details>
  );
}

function DocsIndexLinks({
  current,
  onNavigate,
}: {
  readonly current: ExtendedDocPage;
  readonly onNavigate?: () => void;
}) {
  return (
    <>
      {GUIDE_GROUPS.map((group) => (
        <div
          className="docs-index-group"
          key={group.label}
          title={group.description}
        >
          <span className="docs-index-label">
            {group.label === "Primeiros passos" ? "Introdução" : group.label}
          </span>
          {group.docs.map((doc) => {
            const active = doc.slug === current.slug;
            return (
              <a
                key={doc.slug}
                href={routeHref("docs", doc.slug)}
                aria-current={active ? "page" : undefined}
                className={docLinkClass(active)}
                onClick={onNavigate}
              >
                {doc.title}
              </a>
            );
          })}
          {group.label === "Projeto" && (
            <a href={routeHref("uitests")} className="docs-index-link other" onClick={onNavigate}>
              <span>Uitests</span>
              <ArrowUpRightIcon />
            </a>
          )}
        </div>
      ))}

      <div className="docs-index-group docs-index-commands">
        <span className="docs-index-label">{COMMANDS_GROUP.label}</span>
        <a
          href={routeHref("docs", "comandos")}
          aria-current={current.slug === "comandos" ? "page" : undefined}
          className={docLinkClass(current.slug === "comandos")}
          onClick={onNavigate}
        >
          Todos os comandos
        </a>
        {COMMAND_GROUPS.map(({ category, docs }) => (
          <DocsCommandCategory
            key={category}
            category={category}
            docs={docs}
            currentSlug={current.slug}
            onNavigate={onNavigate}
          />
        ))}
      </div>
    </>
  );
}

function DocsCommandPalette({
  open,
  onClose,
}: {
  readonly open: boolean;
  readonly onClose: () => void;
}) {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const results = useMemo(() => {
    const term = normalizeSearch(query.trim());
    return term ? ALL_DOCS.filter((_, index) => SEARCH_INDEX[index].includes(term)) : ALL_DOCS;
  }, [query]);

  useEffect(() => {
    if (!open) return;
    setQuery("");
    setActiveIndex(0);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    inputRef.current?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  useEffect(() => {
    const active = listRef.current?.querySelector<HTMLElement>(
      '[data-active="true"]',
    );
    active?.scrollIntoView({ block: "nearest" });
  }, [activeIndex, results]);

  if (!open) return null;

  const go = (index: number) => {
    const result = results[index];
    if (!result) return;
    onClose();
    window.location.hash = routeHref("docs", result.slug);
  };

  const onInputKeyDown = (event: ReactKeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((index) =>
        results.length > 0 ? (index + 1) % results.length : 0,
      );
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((index) =>
        results.length > 0
          ? (index - 1 + results.length) % results.length
          : 0,
      );
    } else if (event.key === "Enter") {
      event.preventDefault();
      go(activeIndex);
    } else if (event.key === "Escape") {
      event.preventDefault();
      onClose();
    }
  };

  return (
    <div
      className="docs-palette-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="docs-palette"
        role="dialog"
        aria-modal="true"
        aria-label="Buscar na documentação"
      >
        <div className="docs-palette-search">
          <Search size={18} />
          <input
            ref={inputRef}
            type="search"
            value={query}
            autoFocus
            onChange={(event) => setQuery(event.target.value)}
            onKeyDown={onInputKeyDown}
            placeholder="Buscar páginas, comandos, aliases..."
            aria-label="Buscar na documentação"
            aria-controls="docs-palette-results"
            aria-activedescendant={
              results[activeIndex]
                ? `docs-palette-option-${activeIndex}`
                : undefined
            }
          />
          <kbd>Esc</kbd>
        </div>
        <div
          className="docs-palette-results"
          id="docs-palette-results"
          ref={listRef}
          role="listbox"
          aria-label="Resultados"
        >
          {results.length === 0 ? (
            <p className="docs-palette-empty" role="status">
              Nenhuma página ou comando encontrado.
            </p>
          ) : (
            results.map((doc, index) => {
              const active = index === activeIndex;
              const label = doc.command ? doc.command.name : doc.title;
              const meta = doc.command
                ? `Comandos · ${doc.command.category}`
                : doc.group;
              return (
                <a
                  key={doc.slug}
                  id={`docs-palette-option-${index}`}
                  href={routeHref("docs", doc.slug)}
                  role="option"
                  aria-selected={active}
                  data-active={active}
                  className={
                    active ? "docs-palette-item active" : "docs-palette-item"
                  }
                  onMouseEnter={() => setActiveIndex(index)}
                  onClick={(event) => {
                    event.preventDefault();
                    go(index);
                  }}
                >
                  <span className="docs-palette-item-main">
                    <span className="docs-palette-item-title">{label}</span>
                    <span className="docs-palette-item-summary">
                      {doc.summary}
                    </span>
                  </span>
                  <span className="docs-palette-item-meta">{meta}</span>
                </a>
              );
            })
          )}
        </div>
        <footer className="docs-palette-footer">
          <span>
            <kbd>↑</kbd>
            <kbd>↓</kbd> navegar
          </span>
          <span>
            <kbd>Enter</kbd> abrir
          </span>
          <span>
            <kbd>Esc</kbd> fechar
          </span>
        </footer>
      </div>
    </div>
  );
}

function DocsCodeBlock({
  code,
}: {
  readonly code: NonNullable<DocSection["code"]>;
}) {
  const [copied, setCopied] = useState(false);

  const timerRef = useRef<number | null>(null);
  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    };
  }, []);
  const copy = () => {
    void copyText(code.content).then((ok) => {
      if (!ok) return;
      setCopied(true);
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => {
        setCopied(false);
        timerRef.current = null;
      }, 1400);
    });
  };

  return (
    <div className="docs-code">
      <div className="docs-code-head">
        <span>{code.title}</span>
        <button type="button" onClick={copy} aria-label={code.copyLabel}>
          {copied ? "Copiado" : "Copiar"}
        </button>
      </div>
      <pre>
        <code>{code.content}</code>
      </pre>
    </div>
  );
}

function DocsTocLinks({
  sections,
  activeSectionId,
  onSelect,
}: {
  readonly sections: readonly DocSection[];
  readonly activeSectionId: string;
  readonly onSelect: (id: string) => void;
}) {
  return (
    <nav className="docs-toc-nav" aria-label="Nesta página">
      {sections.map((section) => {
        const active = section.id === activeSectionId;
        return (
          <button
            key={section.id}
            type="button"
            aria-current={active ? "location" : undefined}
            className={active ? "docs-toc-link active" : "docs-toc-link"}
            onClick={() => onSelect(section.id)}
          >
            {section.heading}
          </button>
        );
      })}
    </nav>
  );
}

export function DocsPage({ slug }: DocsPageProps) {
  const [navOpen, setNavOpen] = useState(false);
  const [tocOpen, setTocOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [activeSectionId, setActiveSectionId] = useState<string>("");
  const [copiedHex, setCopiedHex] = useState<string | null>(null);
  const [toastOpen, setToastOpen] = useState(false);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const copyHex = (hex: string) => {
    void copyText(hex).then((ok) => {
      if (!ok) return;
      setCopiedHex(hex);
      setToastOpen(true);
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      toastTimerRef.current = window.setTimeout(() => {
        setToastOpen(false);
        toastTimerRef.current = null;
      }, 1600);
    });
  };

  const currentIndex = useMemo(() => {
    const idx = ALL_DOCS.findIndex((doc) => doc.slug === slug);
    return idx >= 0 ? idx : 0;
  }, [slug]);

  const current = ALL_DOCS[currentIndex]!;
  useEffect(() => {
    if (slug !== current.slug) window.location.replace(routeHref("docs", current.slug));
  }, [slug, current.slug]);
  const previous = currentIndex > 0 ? ALL_DOCS[currentIndex - 1] : undefined;
  const next =
    currentIndex < ALL_DOCS.length - 1 ? ALL_DOCS[currentIndex + 1] : undefined;
  const activeSection =
    current.sections.find((section) => section.id === activeSectionId) ??
    current.sections[0];

  useEffect(() => {
    setNavOpen(false);
    setTocOpen(false);
    setActiveSectionId(current.sections[0]?.id ?? "");
  }, [current]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPaletteOpen(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    const elements = current.sections
      .map((section) => document.getElementById(section.id))
      .filter((el): el is HTMLElement => el !== null);
    if (elements.length === 0) return;

    let frame = 0;
    const update = () => {
      frame = 0;
      const atBottom =
        window.innerHeight + window.scrollY >=
        document.documentElement.scrollHeight - 64;
      if (atBottom) {
        setActiveSectionId(elements[elements.length - 1]!.id);
        return;
      }
      const offset = 140;
      let active = elements[0]!.id;
      for (const el of elements) {
        if (el.getBoundingClientRect().top <= offset) active = el.id;
        else break;
      }
      setActiveSectionId(active);
    };
    const onScroll = () => {
      if (frame === 0) frame = window.requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (frame !== 0) window.cancelAnimationFrame(frame);
    };
  }, [current]);

  const scrollToSection = (id: string) => {
    setActiveSectionId(id);
    const prefersReducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    document.getElementById(id)?.scrollIntoView({
      behavior: prefersReducedMotion ? "auto" : "smooth",
      block: "start",
    });
  };

  const selectMobileSection = (id: string) => {
    scrollToSection(id);
    setTocOpen(false);
  };

  return (
    <main id="conteudo" tabIndex={-1} className="docs-main">
      <div className="docs-reader">
        <button
          type="button"
          className="docs-mobile-palette"
          onClick={() => setPaletteOpen(true)}
          aria-haspopup="dialog"
        >
          <Search size={16} />
          <span>Buscar na documentação</span>
          <kbd>Ctrl K</kbd>
        </button>

        <details
          className="docs-mobile-index"
          open={navOpen}
          onToggle={(event) => setNavOpen(event.currentTarget.open)}
        >
          <summary>
            <span>Índice da documentação</span>
            <span className="docs-mobile-current">{current.title}</span>
          </summary>
          <div className="docs-mobile-index-body">
            <DocsIndexLinks
              current={current}
              onNavigate={() => setNavOpen(false)}
            />
          </div>
        </details>

        <div className="docs-layout">
          <aside className="docs-index" aria-label="Índice da documentação">
            <div className="docs-index-sticky">
              <button
                type="button"
                className="docs-palette-trigger"
                onClick={() => setPaletteOpen(true)}
                aria-haspopup="dialog"
              >
                <Search size={16} />
                <span>Buscar nas docs</span>
                <kbd>Ctrl K</kbd>
              </button>
              <div className="docs-index-scroll">
                <DocsIndexLinks current={current} />
              </div>
            </div>
          </aside>

          <article className={current.slug === "marca" ? "docs-article docs-article-wide" : "docs-article"} aria-labelledby="docs-title">
            <header className="docs-intro">
              <p className="docs-crumb">
                Docs /{" "}
                {current.command
                  ? `${current.group} / ${current.command.category}`
                  : current.group}
              </p>
              <h1 id="docs-title">{current.title}</h1>
              <p>
                <DocsInlineText text={current.summary} />
              </p>
              {current.related && current.related.length > 0 && (
                <div
                  className="docs-related"
                  aria-label="Páginas relacionadas"
                >
                  <span className="docs-index-label">Veja também</span>
                  <div className="docs-related-links">
                    {current.related.map((relatedSlug) => {
                      const doc = ALL_DOCS.find(
                        (item) => item.slug === relatedSlug,
                      );
                      if (!doc) return null;
                      return (
                        <a
                          key={relatedSlug}
                          href={routeHref("docs", relatedSlug)}
                        >
                          {doc.title}
                        </a>
                      );
                    })}
                  </div>
                </div>
              )}
            </header>

            <details
              className="docs-mobile-toc"
              open={tocOpen}
              onToggle={(event) => setTocOpen(event.currentTarget.open)}
            >
              <summary>
                <span>Nesta página</span>
                <span className="docs-mobile-current">
                  {activeSection?.heading}
                </span>
              </summary>
              <div className="docs-mobile-index-body">
                <DocsTocLinks
                  sections={current.sections}
                  activeSectionId={activeSectionId}
                  onSelect={selectMobileSection}
                />
              </div>
            </details>
            {current.slug === "comandos" ? (
              <DocsCommandsCatalog />
            ) : (
              current.sections.map((section, sectionIndex) => (
                <section
                  key={section.id}
                  id={section.id}
                  className="docs-section"
                  style={{ "--section-index": sectionIndex } as CSSProperties}
                >
                  <h2>{section.heading}</h2>

                  {section.note && (
                    <p className="docs-note">
                      <DocsInlineText text={section.note} />
                    </p>
                  )}

                  {section.paragraphs?.map((paragraph) => (
                    <p key={paragraph}>
                      <DocsInlineText text={paragraph} />
                    </p>
                  ))}

                  {section.visual && <DocsVisual visual={section.visual} />}

                  {section.id === "aliases" && current.command && (
                    <div className="docs-aliases">
                      {current.command.aliases.map((alias) => (
                        <code key={alias}>a.{alias}</code>
                      ))}
                    </div>
                  )}

                  {section.bullets && (
                    <ul className="docs-bullets">
                      {section.bullets.map((bullet) => (
                        <li key={bullet}>
                          <DocsInlineText text={bullet} />
                        </li>
                      ))}
                    </ul>
                  )}

                  {section.code && <DocsCodeBlock code={section.code} />}

                  {current.slug === "marca" && section.id === "estudio" && (
                    <div className="docs-estudio uitests">
                      <Suspense fallback={<p role="status">Carregando o Estúdio…</p>}>
                        <AceStudioPanel />
                      </Suspense>
                    </div>
                  )}

                  {section.table && (
                    <div
                      className="docs-table-wrap"
                      role="region"
                      aria-label={section.table.caption}
                      tabIndex={0}
                    >
                      <table className="docs-table">
                        <caption>{section.table.caption}</caption>
                        <thead>
                          <tr>
                            {section.table.headers.map((header) => (
                              <th key={header} scope="col">
                                {header}
                              </th>
                            ))}
                          </tr>
                        </thead>
                        <tbody>
                          {section.table.rows.map((row) => (
                            <tr key={row.join("|")}>
                              {row.map((cell, index) => {
                                const isHex = HEX_COLOR_RE.test(cell.trim());
                                return (
                                  <td
                                    key={`${index}-${cell}`}
                                    className={index === 0 ? "docs-table-key" : undefined}
                                  >
                                    {isHex ? (
                                      <button
                                        type="button"
                                        className="docs-swatch-button"
                                        onClick={() => copyHex(cell.trim())}
                                        title={`Copiar ${cell.trim()}`}
                                      >
                                        <span
                                          aria-hidden="true"
                                          className="docs-swatch"
                                          style={
                                            {
                                              "--swatch": cell.trim(),
                                            } as CSSProperties
                                          }
                                        />
                                        <span>{cell.trim()}</span>
                                      </button>
                                    ) : (
                                      <DocsInlineText text={cell} />
                                    )}
                                  </td>
                                );
                              })}
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </section>
              ))
            )}

            <nav
              aria-label="Navegação entre páginas de documentação"
              className="docs-prev-next"
            >
              {previous ? (
                <a
                  className="docs-page-link prev"
                  href={routeHref("docs", previous.slug)}
                >
                  Anterior: {previous.title}
                </a>
              ) : (
                <span />
              )}

              {next ? (
                <a
                  className="docs-page-link next"
                  href={routeHref("docs", next.slug)}
                >
                  Próximo: {next.title}
                </a>
              ) : (
                <a className="docs-page-link next" href={routeHref("docs", "inicio")}>
                  Voltar ao início
                </a>
              )}
            </nav>
          </article>

          <aside className="docs-toc" aria-label="Nesta página">
            <div className="docs-toc-sticky">
              <span className="docs-index-label">Nesta página</span>
              <DocsTocLinks
                sections={current.sections}
                activeSectionId={activeSectionId}
                onSelect={scrollToSection}
              />
            </div>
          </aside>
        </div>
      </div>

      <div
        role="status"
        aria-live="polite"
        aria-hidden={!toastOpen}
        data-open={toastOpen ? "true" : "false"}
        className="docs-toast"
      >
        {copiedHex && (
          <>
            <span
              aria-hidden="true"
              className="docs-swatch"
              style={{ "--swatch": copiedHex } as CSSProperties}
            />
            <span>
              Cor <code>{copiedHex}</code> copiada
            </span>
          </>
        )}
      </div>
      <DocsCommandPalette
        open={paletteOpen}
        onClose={() => setPaletteOpen(false)}
      />
    </main>
  );
}
