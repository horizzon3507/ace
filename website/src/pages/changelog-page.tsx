import { useMemo, useState } from "react";
import { Badge } from "@/components/lime/ui/badge";
import { Button } from "@/components/lime/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/lime/ui/card";
import { Segmented, SegmentedItem } from "@/components/lime/ui/segmented";
import { ACE_META } from "@/data/ace";
import { CHANGELOG_RELEASES, type ChangelogRelease } from "@/data/docs";

function channelBadge(
  channel: ChangelogRelease["channel"],
): "accent" | "success" | "neutral" {
  if (channel === "canary") return "accent";
  if (channel === "stable") return "success";
  return "neutral";
}

export function ChangelogPage() {
  const [channel, setChannel] = useState("all");

  const releases = useMemo(() => {
    if (channel === "all") return CHANGELOG_RELEASES;
    return CHANGELOG_RELEASES.filter((release) => release.channel === channel);
  }, [channel]);

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-col gap-10 px-4 py-10 sm:px-6 sm:py-14">
      <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-2">
          <h1 className="text-2xl leading-tight font-semibold tracking-tight text-fg sm:text-3xl">
            Changelog
          </h1>
          <p className="max-w-prose text-base text-fg-2">
            Histórico real de versões do Ace seguindo Semantic Versioning e
            canais de release alpha, canary e stable.
          </p>
        </div>

        <Button
          variant="primary"
          render={
            <a href={ACE_META.repoUrl} target="_blank" rel="noreferrer" />
          }
          nativeButton={false}
        >
          Ver commits no GitHub
        </Button>
      </section>

      <div className="flex flex-wrap items-center justify-between gap-4">
        <Segmented
          aria-label="Filtrar versões por canal"
          value={channel}
          onValueChange={setChannel}
        >
          <SegmentedItem value="all">Todas</SegmentedItem>
          <SegmentedItem value="canary">Canary</SegmentedItem>
          <SegmentedItem value="stable">Stable</SegmentedItem>
          <SegmentedItem value="alpha">Alpha</SegmentedItem>
        </Segmented>

        <span className="text-sm text-fg-2">
          {releases.length} {releases.length === 1 ? "versão" : "versões"}
        </span>
      </div>

      <section className="flex flex-col gap-6">
        {releases.map((release) => (
          <Card key={release.version} variant="outline">
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle>
                  <span className="font-mono">{release.version}</span>
                </CardTitle>
                <div className="flex items-center gap-2">
                  <Badge variant={channelBadge(release.channel)}>
                    {release.channel}
                  </Badge>
                  <span className="text-sm text-fg-2">{release.date}</span>
                </div>
              </div>
              <CardDescription>{release.summary}</CardDescription>
            </CardHeader>

            <CardContent>
              <ul className="flex list-disc flex-col gap-2 ps-5 text-sm leading-normal text-fg-2">
                {release.highlights.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
            </CardContent>
          </Card>
        ))}
      </section>
    </main>
  );
}
