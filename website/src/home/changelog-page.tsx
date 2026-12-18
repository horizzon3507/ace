import { useMemo, useState } from "react";
import "./pages.css";
import { ACE_META } from "@/data/ace";
import { CHANGELOG_RELEASES } from "@/data/changelog";
import { SubpageHero } from "./subpage";

const CHANNEL_FILTERS = [
  { id: "all", label: "Todas" },
  { id: "canary", label: "Canary" },
  { id: "stable", label: "Stable" },
  { id: "alpha", label: "Alpha" },
] as const;

type ChannelFilter = (typeof CHANNEL_FILTERS)[number]["id"];

export function ChangelogPage() {
  const [channel, setChannel] = useState<ChannelFilter>("all");

  const releases = useMemo(() => {
    if (channel === "all") return CHANGELOG_RELEASES;
    return CHANGELOG_RELEASES.filter((release) => release.channel === channel);
  }, [channel]);

  return (
    <main id="conteudo" tabIndex={-1}>
      <SubpageHero
        seed={73}
        kicker="Ace / Novidades"
        titleId="changelog-title"
        title="Changelog"
        lede="Versões do Ace por canal: alpha, canary e stable."
        meta={
          <>
            <span>{CHANGELOG_RELEASES.length} versões publicadas</span>
            <span>Canal canary em desenvolvimento ativo</span>
          </>
        }
      />

      <div className="rails">
        <section className="page-section changelog-page" aria-labelledby="changelog-list-title">
          <div className="page-heading">
            <h2 id="changelog-list-title">Versões publicadas</h2>
            <p>
              Filtre por canal para acompanhar o que entrou em cada linha de
              release. As versões ficam em ordem cronológica reversa.
            </p>
          </div>

          <div className="changelog-controls">
            <div
              className="cmds-chips"
              role="group"
              aria-label="Filtrar versões por canal"
            >
              {CHANNEL_FILTERS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  className="cmds-chip"
                  aria-pressed={channel === item.id}
                  onClick={() => setChannel(item.id)}
                >
                  {item.label}
                </button>
              ))}
            </div>

            <div className="changelog-actions">
              <span aria-live="polite">
                {releases.length} {releases.length === 1 ? "versão" : "versões"}
              </span>
              <a
                className="changelog-repo-link"
                href={ACE_META.repoUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                Ver commits no GitHub
              </a>
            </div>
          </div>

          {releases.length === 0 ? (
            <div className="cmds-empty changelog-empty" role="status">
              <p className="cmds-empty-title">Nenhuma versão encontrada.</p>
              <p>Escolha outro canal para ver as versões publicadas do Ace.</p>
              <button
                type="button"
                className="cmds-clear cmds-empty-action"
                onClick={() => setChannel("all")}
              >
                Ver todas
              </button>
            </div>
          ) : (
            <ol className="release-list">
              {releases.map((release) => (
                <li className="release-version-row" key={release.version}>
                  <div className="release-version-meta">
                    <span className="release-version-number">{release.version}</span>
                    <time className="release-version-date" dateTime={release.date}>
                      {release.date}
                    </time>
                    <span
                      className="release-channel"
                      data-channel={release.channel}
                    >
                      {release.channel}
                    </span>
                  </div>

                  <div className="release-version-copy">
                    <h3>{release.summary}</h3>
                    <ul>
                      {release.highlights.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </main>
  );
}
