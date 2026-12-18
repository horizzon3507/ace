import type { ComponentProps } from "react";
import { DOCS_PAGES } from "@/data/docs";
import { DocsPage as DocsReader } from "@/home/docs-page";
import { HomeShell } from "@/home/home-shell";

type DocsPageProps = Pick<ComponentProps<typeof HomeShell>, "dark" | "onSetTheme" | "onDocsExit"> & {
  readonly slug: string;
};

export function DocsPage({ slug, ...shell }: DocsPageProps) {
  const group = slug === "comandos" || slug.startsWith("cmd-")
    ? "Comandos"
    : DOCS_PAGES.find((doc) => doc.slug === slug)?.group;
  return (
    <HomeShell {...shell} activePage="docs" activeDocGroup={group}>
      <DocsReader slug={slug} />
    </HomeShell>
  );
}
