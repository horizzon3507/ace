import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { ACE_COMMANDS, type AceCommand } from "@/data/ace";
import { DOCS_PAGES, type DocPage, type DocSection } from "@/data/docs";
import { routeHref } from "@/lib/router";

type DocsPageProps = {
  readonly slug: string;
};

type ExtendedDocPage = Omit<DocPage, "group"> & {
  readonly group: DocPage["group"] | "Comandos";
  readonly command?: AceCommand;
};

const HEX_COLOR_RE = /^#[0-9a-f]{6}$/i;

const GUIDE_GROUPS: readonly DocPage["group"][] = [
  "Primeiros passos",
  "Operação",
  "Agente e marca",
];

function buildCommandDoc(cmd: AceCommand): ExtendedDocPage {
  return {
    slug: `cmd-${cmd.id}`,
    title: cmd.name,
    group: "Comandos",
    summary: cmd.description,
    command: cmd,
    sections: [
      {
        id: "uso",
        heading: "Uso e exemplo",
        paragraphs: [
          `Execute ${cmd.usage} no chat para acionar este comando. Se o servidor usar outro prefixo configurado via a.setprefix, substitua a. pelo prefixo escolhido.`,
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
          ],
        },
      },
      {
        id: "aliases",
        heading: "Aliases",
        paragraphs: [
          `Você também pode chamar ${cmd.name} usando qualquer um dos ${cmd.aliases.length} atalhos abaixo com o prefixo do servidor.`,
        ],
      },
    ],
  };
}

const ALL_DOCS: readonly ExtendedDocPage[] = [
  ...DOCS_PAGES,
  ...ACE_COMMANDS.map(buildCommandDoc),
];

function docLinkClass(active: boolean, mono = false): string {
  return [
    "docs-index-link",
    active ? "active" : "",
    mono ? "mono" : "",
  ]
    .filter(Boolean)
    .join(" ");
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
        <div className="docs-index-group" key={group}>
          <span className="docs-index-label">{group}</span>
          {DOCS_PAGES.filter((doc) => doc.group === group).map((doc) => {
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
        </div>
      ))}

      <div className="docs-index-group docs-index-commands">
        <span className="docs-index-label">Comandos</span>
        {ACE_COMMANDS.map((cmd) => {
          const cmdSlug = `cmd-${cmd.id}`;
          const active = cmdSlug === current.slug;
          return (
            <a
              key={cmd.id}
              href={routeHref("docs", cmdSlug)}
              aria-current={active ? "page" : undefined}
              className={docLinkClass(active, true)}
              onClick={onNavigate}
            >
              {cmd.name}
            </a>
          );
        })}
      </div>
    </>
  );
}

function DocsCodeBlock({
  code,
}: {
  readonly code: NonNullable<DocSection["code"]>;
}) {
  const [copied, setCopied] = useState(false);

  const copy = () => {
    void navigator.clipboard?.writeText(code.content).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1400);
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
    void navigator.clipboard?.writeText(hex).then(() => {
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
    const elements = current.sections
      .map((section) => document.getElementById(section.id))
      .filter((el): el is HTMLElement => el !== null);
    if (elements.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.find((entry) => entry.isIntersecting);
        if (visible?.target.id) {
          setActiveSectionId(visible.target.id);
        }
      },
      { rootMargin: "-96px 0px -65% 0px", threshold: 0 },
    );

    for (const el of elements) observer.observe(el);
    return () => observer.disconnect();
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
              <DocsIndexLinks current={current} />
            </div>
          </aside>

          <article className="docs-article" aria-labelledby="docs-title">
            <header className="docs-intro">
              <p className="docs-crumb">Docs / {current.group}</p>
              <h1 id="docs-title">{current.title}</h1>
              <p>{current.summary}</p>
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
            {current.sections.map((section) => (
              <section
                key={section.id}
                id={section.id}
                className="docs-section"
              >
                <h2>{section.heading}</h2>

                {section.paragraphs.map((paragraph) => (
                  <p key={paragraph}>{paragraph}</p>
                ))}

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
                      <li key={bullet}>{bullet}</li>
                    ))}
                  </ul>
                )}

                {section.code && <DocsCodeBlock code={section.code} />}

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
                                    cell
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
            ))}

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
                <a className="docs-page-link next" href={routeHref("commands")}>
                  Ver comandos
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
    </main>
  );
}
