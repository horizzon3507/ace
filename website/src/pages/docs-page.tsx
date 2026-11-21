import { useEffect, useState } from "react";
import { CodeSnippet } from "@/components/code-snippet";
import { Badge } from "@/components/lime/ui/badge";
import { Button } from "@/components/lime/ui/button";
import { List, ListItem } from "@/components/lime/ui/list";
import { Separator } from "@/components/lime/ui/separator";
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/lime/ui/sheet";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/lime/ui/table";
import { DOCS_PAGES, type DocPage } from "@/data/docs";
import { routeHref } from "@/lib/router";

type DocsPageProps = {
  readonly slug: string;
};

const DOC_GROUPS: readonly DocPage["group"][] = [
  "Primeiros passos",
  "Operação",
  "Agente e marca",
];

export function DocsPage({ slug }: DocsPageProps) {
  const [navOpen, setNavOpen] = useState(false);

  useEffect(() => {
    setNavOpen(false);
  }, [slug]);

  const currentIndex = Math.max(
    0,
    DOCS_PAGES.findIndex((doc) => doc.slug === slug),
  );
  const current = DOCS_PAGES[currentIndex] ?? DOCS_PAGES[0]!;
  const previous = currentIndex > 0 ? DOCS_PAGES[currentIndex - 1] : undefined;
  const next =
    currentIndex < DOCS_PAGES.length - 1
      ? DOCS_PAGES[currentIndex + 1]
      : undefined;

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-4 py-10 sm:px-6 sm:py-14">
      <div className="flex items-center justify-between gap-3 lg:hidden">
        <Badge variant="outline">{current.group}</Badge>
        <Button
          variant="outline"
          size="sm"
          onClick={() => setNavOpen(true)}
        >
          Índice da documentação
        </Button>
      </div>

      <Sheet open={navOpen} onOpenChange={setNavOpen}>
        <SheetContent>
          <SheetHeader>
            <SheetTitle>Documentação</SheetTitle>
            <SheetDescription>
              Escolha um guia para abrir.
            </SheetDescription>
          </SheetHeader>
          <SheetBody>
            <List className="-mx-4">
              {DOCS_PAGES.map((doc) => (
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
          className="hidden flex-col gap-6 lg:sticky lg:top-24 lg:col-span-3 lg:flex"
        >
          {DOC_GROUPS.map((group) => (
            <div key={group} className="flex flex-col gap-1.5">
              <span className="px-3 text-sm font-semibold text-fg">
                {group}
              </span>
              <div className="flex flex-col gap-1">
                {DOCS_PAGES.filter((doc) => doc.group === group).map((doc) => {
                  const active = doc.slug === current.slug;
                  return (
                    <a
                      key={doc.slug}
                      href={routeHref("docs", doc.slug)}
                      aria-current={active ? "page" : undefined}
                      className={
                        active
                          ? "rounded-md bg-accent-wash px-3 py-2 text-sm font-medium text-fg"
                          : "rounded-md px-3 py-2 text-sm text-fg-2 hover:bg-surface hover:text-fg"
                      }
                    >
                      {doc.title}
                    </a>
                  );
                })}
              </div>
            </div>
          ))}
        </aside>

        <article className="flex min-w-0 flex-col gap-10 lg:col-span-9">
          <header className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl leading-tight font-semibold tracking-tight text-fg sm:text-3xl">
                {current.title}
              </h1>
              <Badge variant="accent">{current.group}</Badge>
            </div>
            <p className="max-w-prose text-base leading-normal text-fg-2">
              {current.summary}
            </p>
          </header>

          <Separator decorative />

          <div className="flex flex-col gap-10">
            {current.sections.map((section) => (
              <section
                key={section.id}
                id={section.id}
                className="flex flex-col gap-4"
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
                  <Table>
                    <TableCaption>{section.table.caption}</TableCaption>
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
                          {row.map((cell, index) => (
                            <TableCell
                              key={`${index}-${cell}`}
                              className={
                                index === 0
                                  ? "font-mono text-fg"
                                  : "text-fg-2"
                              }
                            >
                              {cell}
                            </TableCell>
                          ))}
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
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
                variant="primary"
                render={<a href={routeHref("docs", next.slug)} />}
                nativeButton={false}
              >
                Próximo: {next.title}
              </Button>
            ) : (
              <Button
                variant="primary"
                render={<a href={routeHref("commands")} />}
                nativeButton={false}
              >
                Explorar 25 comandos
              </Button>
            )}
          </nav>
        </article>
      </div>
    </main>
  );
}
