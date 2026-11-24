import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { CodeSnippet } from "@/components/code-snippet";
import { Badge } from "@/components/lime/ui/badge";
import { Button } from "@/components/lime/ui/button";
import { List, ListItem } from "@/components/lime/ui/list";
import { Separator } from "@/components/lime/ui/separator";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetHeader,
  SheetTitle,
} from "@/components/lime/ui/sheet";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/lime/ui/table";
import { ACE_COMMANDS, type AceCommand } from "@/data/ace";
import { DOCS_PAGES, type DocPage } from "@/data/docs";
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

export function DocsPage({ slug }: DocsPageProps) {
  const [navOpen, setNavOpen] = useState(false);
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

  useEffect(() => {
    setNavOpen(false);
    setActiveSectionId(current.sections[0]?.id ?? "");
  }, [current]);

  useEffect(() => {
    const elements = current.sections
      .map((s) => document.getElementById(s.id))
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
    document.getElementById(id)?.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  };

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-10 sm:px-6 sm:py-14">
      <div className="flex items-center justify-between gap-3 lg:hidden">
        <Badge variant="outline">{current.group}</Badge>
        <Button variant="outline" size="sm" onClick={() => setNavOpen(true)}>
          Índice da documentação
        </Button>
      </div>

      <Sheet open={navOpen} onOpenChange={setNavOpen}>
        <SheetContent>
          <SheetHeader>
            <SheetTitle>Documentação</SheetTitle>
          </SheetHeader>
          <SheetBody>
            <List className="-mx-4">
              {ALL_DOCS.map((doc) => (
                <ListItem
                  key={doc.slug}
                  title={doc.title}
                  description={doc.group}
                  href={routeHref("docs", doc.slug)}
                />
              ))}
            </List>
          </SheetBody>
        </SheetContent>
      </Sheet>

      <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-12">
        <aside
          aria-label="Índice da documentação"
          className="hidden max-h-dvh flex-col gap-6 overflow-y-auto pe-2 pb-24 lg:sticky lg:top-24 lg:col-span-3 lg:flex"
        >
          {GUIDE_GROUPS.map((group) => (
            <div key={group} className="flex flex-col gap-1">
              <span className="px-3 pb-1 text-xs font-semibold text-fg-3">
                {group}
              </span>
              {DOCS_PAGES.filter((doc) => doc.group === group).map((doc) => {
                const active = doc.slug === current.slug;
                return (
                  <a
                    key={doc.slug}
                    href={routeHref("docs", doc.slug)}
                    aria-current={active ? "page" : undefined}
                    className={
                      active
                        ? "rounded-md bg-accent-wash px-3 py-1.5 text-sm font-medium text-accent-line"
                        : "rounded-md px-3 py-1.5 text-sm text-fg-2 hover:bg-surface hover:text-fg"
                    }
                  >
                    {doc.title}
                  </a>
                );
              })}
            </div>
          ))}

          <div className="flex flex-col gap-1 border-t border-line pt-4">
            <span className="px-3 pb-1 text-xs font-semibold text-fg-3">
              Comandos
            </span>
            {ACE_COMMANDS.map((cmd) => {
              const cmdSlug = `cmd-${cmd.id}`;
              const active = cmdSlug === current.slug;
              return (
                <a
                  key={cmd.id}
                  href={routeHref("docs", cmdSlug)}
                  aria-current={active ? "page" : undefined}
                  className={
                    active
                      ? "rounded-md bg-accent-wash px-3 py-1.5 font-mono text-sm font-medium text-accent-line"
                      : "rounded-md px-3 py-1.5 font-mono text-sm text-fg-2 hover:bg-surface hover:text-fg"
                  }
                >
                  {cmd.name}
                </a>
              );
            })}
          </div>
        </aside>

        <article className="flex min-w-0 flex-col gap-10 lg:col-span-9 xl:col-span-7">
          <header className="flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <Badge variant="outline">{current.group}</Badge>
              {current.command && (
                <Badge variant="neutral">{current.command.category}</Badge>
              )}
            </div>
            <h1
              className={
                current.command
                  ? "font-mono text-2xl leading-tight font-semibold tracking-tight text-fg sm:text-3xl"
                  : "text-balance text-2xl leading-tight font-semibold tracking-tight text-fg sm:text-3xl"
              }
            >
              {current.title}
            </h1>
            <p className="max-w-prose text-base leading-normal text-fg-2">
              {current.summary}
            </p>
          </header>

          <Separator decorative />

          <div className="flex flex-col gap-12">
            {current.sections.map((section) => (
              <section
                key={section.id}
                id={section.id}
                className="flex scroll-mt-24 flex-col gap-4"
              >
                <h2 className="text-xl leading-tight font-semibold tracking-tight text-fg">
                  {section.heading}
                </h2>

                {section.paragraphs.map((paragraph) => (
                  <p
                    key={paragraph}
                    className="max-w-prose text-base leading-normal text-fg-2"
                  >
                    {paragraph}
                  </p>
                ))}

                {section.id === "aliases" && current.command && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    {current.command.aliases.map((alias) => (
                      <code
                        key={alias}
                        className="rounded-md border border-line bg-surface px-2.5 py-1 font-mono text-xs text-fg"
                      >
                        a.{alias}
                      </code>
                    ))}
                  </div>
                )}

                {section.bullets && (
                  <ul className="flex max-w-prose list-disc flex-col gap-2 ps-5 text-sm leading-normal text-fg-2">
                    {section.bullets.map((bullet) => (
                      <li key={bullet}>{bullet}</li>
                    ))}
                  </ul>
                )}

                {section.code && (
                  <CodeSnippet
                    title={section.code.title}
                    label={section.code.copyLabel}
                    code={section.code.content}
                  />
                )}

                {section.table && (
                  <div className="overflow-hidden rounded-panel border border-line bg-page">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          {section.table.headers.map((header) => (
                            <TableHead key={header} scope="col">
                              {header}
                            </TableHead>
                          ))}
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {section.table.rows.map((row) => (
                          <TableRow key={row.join("|")}>
                            {row.map((cell, index) => {
                              const isHex = HEX_COLOR_RE.test(cell.trim());
                              return (
                                <TableCell
                                  key={`${index}-${cell}`}
                                  className={
                                    index === 0
                                      ? "font-mono font-medium text-fg"
                                      : "text-fg-2"
                                  }
                                >
                                  {isHex ? (
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      onClick={() => copyHex(cell.trim())}
                                      title={`Copiar ${cell.trim()}`}
                                      className="font-mono"
                                    >
                                      <span
                                        aria-hidden="true"
                                        className="size-4 shrink-0 rounded-sm border border-line bg-(--swatch)"
                                        style={
                                          {
                                            "--swatch": cell.trim(),
                                          } as CSSProperties
                                        }
                                      />
                                      <span>{cell.trim()}</span>
                                    </Button>
                                  ) : (
                                    cell
                                  )}
                                </TableCell>
                              );
                            })}
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                )}
              </section>
            ))}
          </div>

          <Separator decorative />

          <nav
            aria-label="Navegação entre páginas de documentação"
            className="flex flex-wrap items-center justify-between gap-3"
          >
            {previous ? (
              <Button
                variant="outline"
                render={<a href={routeHref("docs", previous.slug)} />}
                nativeButton={false}
              >
                Anterior: {previous.title}
              </Button>
            ) : (
              <span />
            )}

            {next ? (
              <Button
                variant="solid"
                render={<a href={routeHref("docs", next.slug)} />}
                nativeButton={false}
              >
                Próximo: {next.title}
              </Button>
            ) : (
              <Button
                variant="solid"
                render={<a href={routeHref("commands")} />}
                nativeButton={false}
              >
                Ver comandos
              </Button>
            )}
          </nav>
        </article>

        <aside
          aria-label="Nesta página"
          className="hidden flex-col gap-3 xl:sticky xl:top-24 xl:col-span-2 xl:flex"
        >
          <span className="px-3 text-xs font-semibold text-fg-3">
            Nesta página
          </span>
          <nav className="flex flex-col gap-1">
            {current.sections.map((section) => {
              const active = section.id === activeSectionId;
              return (
                <Button
                  key={section.id}
                  variant={active ? "secondary" : "ghost"}
                  size="sm"
                  className="w-full justify-start"
                  onClick={() => scrollToSection(section.id)}
                >
                  {section.heading}
                </Button>
              );
            })}
          </nav>
        </aside>
      </div>

      <div
        role="status"
        aria-live="polite"
        aria-hidden={!toastOpen}
        data-open={toastOpen ? "true" : "false"}
        className="pointer-events-none fixed top-20 right-4 z-(--z-toast) flex items-center gap-2 rounded-control border border-line bg-page px-3.5 py-2 text-sm text-fg shadow-overlay transition-[opacity,transform] duration-(--dur-base) ease-(--ease-out) data-[open=false]:-translate-y-2 data-[open=false]:scale-(--scale-enter) data-[open=false]:opacity-0 data-[open=true]:translate-y-0 data-[open=true]:scale-100 data-[open=true]:opacity-100 motion-reduce:translate-y-0 motion-reduce:scale-100"
      >
        {copiedHex && (
          <>
            <span
              aria-hidden="true"
              className="size-3.5 shrink-0 rounded-sm border border-line bg-(--swatch)"
              style={{ "--swatch": copiedHex } as CSSProperties}
            />
            <span>
              Cor <code className="font-mono font-medium">{copiedHex}</code>{" "}
              copiada
            </span>
          </>
        )}
      </div>
    </main>
  );
}
