import type { RouteId } from "@/lib/router";
import "./page-skeleton.css";

function Bar({
  w = "100%",
  h = 12,
  className,
}: {
  readonly w?: number | string;
  readonly h?: number;
  readonly className?: string;
}) {
  return (
    <span
      className={className ? `sk-block ${className}` : "sk-block"}
      style={{ width: w, height: h }}
      aria-hidden="true"
    />
  );
}

function DashboardSummarySkeleton() {
  return (
    <div className="dash-summary sk-dash-summary" aria-hidden="true">
      <div className="dash-stats sk-dash-stats">
        {Array.from({ length: 4 }, (_, index) => (
          <div className="sk-stack" key={index}>
            <Bar w="64%" h={10} />
            <Bar w="46%" h={26} />
          </div>
        ))}
      </div>
      <section className="sk-dash-modules">
        <Bar w={150} h={16} />
        <div className="dash-list">
          {Array.from({ length: 4 }, (_, index) => (
            <div className="dash-row sk-dash-row" key={index}>
              <Bar w={40} h={40} className="sk-dash-tile" />
              <div className="sk-stack sk-dash-copy">
                <Bar w={112} h={13} />
                <Bar w={`${164 + ((index * 17) % 56)}px`} h={11} />
              </div>
              <Bar w={38} h={22} className="sk-dash-switch" />
            </div>
          ))}
        </div>
      </section>
      <section className="dash-extras sk-dash-extras">
        <Bar w={96} h={16} />
        <div className="dash-extra sk-dash-extra">
          <Bar w="54%" h={13} />
          <Bar h={40} className="sk-dash-code" />
          <Bar w="42%" h={11} />
        </div>
        <div className="dash-extra sk-dash-extra">
          <Bar w="48%" h={13} />
          <Bar w="82%" h={11} />
          <Bar w="34%" h={11} />
        </div>
      </section>
    </div>
  );
}

export function DashboardContentSkeleton() {
  return <DashboardSummarySkeleton />;
}

export function DashboardSkeleton() {
  return (
    <main
      id="conteudo"
      tabIndex={-1}
      className="dashboard-editor sk-dashboard page-skeleton"
      aria-busy="true"
    >
      <p className="sr-only" role="status">
        Carregando servidores…
      </p>
      <aside className="dash-side sk-dash-side" aria-hidden="true">
        <Bar h={44} className="sk-dash-picker" />
        <div className="sk-dash-nav">
          {Array.from({ length: 5 }, (_, index) => (
            <div className="sk-dash-nav-row" key={index}>
              <Bar w={18} h={18} className="sk-dash-nav-icon" />
              <Bar w={`${44 + ((index * 9) % 24)}%`} h={12} />
            </div>
          ))}
        </div>
        <div className="sk-dash-side-links">
          <Bar w="72%" h={12} />
          <Bar w="56%" h={12} />
        </div>
      </aside>
      <section className="dashboard-content sk-dash-content" aria-hidden="true">
        <div className="dash-title sk-dash-title">
          <div className="sk-stack">
            <Bar w={184} h={28} />
            <Bar w="min(320px, 60vw)" h={13} />
          </div>
        </div>
        <DashboardSummarySkeleton />
      </section>
    </main>
  );
}

function DocsSkeleton() {
  return (
    <main
      id="conteudo"
      tabIndex={-1}
      className="page-skeleton sk-docs"
      aria-busy="true"
    >
      <p className="sr-only" role="status">
        Carregando documentação…
      </p>
      <div className="sk-docs-reader">
        <div className="sk-docs-layout" aria-hidden="true">
          <aside className="sk-docs-index">
            <Bar h={36} className="sk-search" />
            <Bar w={82} h={10} />
            {Array.from({ length: 5 }, (_, index) => (
              <Bar
                key={index}
                w={`${62 + ((index * 13) % 26)}%`}
                h={12}
              />
            ))}
            <Bar w={96} h={10} />
            {Array.from({ length: 4 }, (_, index) => (
              <Bar
                key={index}
                w={`${54 + ((index * 17) % 30)}%`}
                h={12}
              />
            ))}
          </aside>
          <article className="sk-docs-article">
            <div className="sk-docs-intro">
              <Bar w={132} h={11} />
              <Bar w="min(420px, 82%)" h={44} />
              <Bar w="100%" h={15} />
              <Bar w="84%" h={15} />
            </div>
            <div className="sk-docs-section">
              <Bar w="42%" h={24} />
              <Bar w="100%" h={14} />
              <Bar w="94%" h={14} />
              <Bar w="88%" h={14} />
              <Bar h={118} className="sk-code" />
            </div>
            <div className="sk-docs-section">
              <Bar w="36%" h={24} />
              <Bar w="100%" h={14} />
              <Bar w="76%" h={14} />
            </div>
          </article>
          <aside className="sk-docs-toc">
            <Bar w={84} h={10} />
            {Array.from({ length: 4 }, (_, index) => (
              <Bar key={index} w={`${76 - index * 9}%`} h={12} />
            ))}
          </aside>
        </div>
      </div>
    </main>
  );
}

function HomeSkeleton() {
  return (
    <main
      id="conteudo"
      tabIndex={-1}
      className="page-skeleton"
      aria-busy="true"
    >
      <p className="sr-only" role="status">
        Carregando…
      </p>
      <section className="sk-hero sk-hero-center sk-surface" aria-hidden="true">
        <span className="sk-sheen" />
        <div className="sk-wrap sk-hero-inner">
          <Bar w="min(720px, 86%)" h={64} className="sk-center" />
          <Bar w="min(560px, 70%)" h={64} className="sk-center" />
          <Bar w="min(460px, 76%)" h={16} className="sk-center" />
          <div className="sk-row sk-meta sk-center-row">
            <Bar w={148} h={48} className="sk-pill" />
            <Bar w={142} h={48} className="sk-pill sk-pill-soft" />
          </div>
        </div>
      </section>
      <div className="sk-body sk-surface" aria-hidden="true">
        <span className="sk-sheen" />
        <div className="sk-wrap sk-section">
          <div className="sk-head sk-center">
            <Bar w={140} h={12} className="sk-center" />
            <Bar w="min(420px, 80%)" h={30} className="sk-center" />
          </div>
          <div className="sk-grid sk-grid-3">
            {Array.from({ length: 3 }, (_, index) => (
              <div className="sk-card" key={index}>
                <Bar w={40} h={40} className="sk-dash-tile" />
                <Bar w="54%" h={16} />
                <Bar w="100%" h={12} />
                <Bar w="72%" h={12} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </main>
  );
}

function SubpageSkeleton({ table = false }: { readonly table?: boolean }) {
  return (
    <main
      id="conteudo"
      tabIndex={-1}
      className="page-skeleton"
      aria-busy="true"
    >
      <p className="sr-only" role="status">
        Carregando página…
      </p>
      <section className="sk-hero sk-surface" aria-hidden="true">
        <span className="sk-sheen" />
        <div className="sk-wrap sk-hero-inner">
          <Bar w={124} h={12} className="sk-kicker" />
          <Bar w="min(520px, 78%)" h={62} className="sk-title" />
          <Bar w="min(560px, 84%)" h={16} />
          <Bar w="min(430px, 68%)" h={16} />
          <div className="sk-row sk-meta">
            <Bar w={112} h={12} />
            <Bar w={136} h={12} />
            <Bar w={92} h={12} />
          </div>
        </div>
      </section>
      <div className="sk-body sk-surface" aria-hidden="true">
        <span className="sk-sheen" />
        <div className="sk-wrap sk-section">
          <div className="sk-head">
            <Bar w={210} h={32} />
            <Bar w="min(420px, 70%)" h={14} />
          </div>
          {table ? (
            <>
              <Bar h={46} className="sk-search" />
              <div className="sk-row sk-filters">
                <Bar w={92} h={32} className="sk-chip" />
                <Bar w={112} h={32} className="sk-chip" />
                <Bar w={86} h={32} className="sk-chip" />
                <Bar w={124} h={32} className="sk-chip" />
              </div>
              <div className="sk-table">
                {Array.from({ length: 7 }, (_, index) => (
                  <div className="sk-table-row" key={index}>
                    <Bar w={`${16 + ((index * 7) % 12)}%`} h={13} />
                    <Bar w="10%" h={13} />
                    <Bar w={`${24 + ((index * 5) % 12)}%`} h={13} />
                    <Bar w="12%" h={13} />
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="sk-grid">
              {Array.from({ length: 4 }, (_, index) => (
                <div className="sk-card" key={index}>
                  <Bar w="44%" h={16} />
                  <Bar w="100%" h={12} />
                  <Bar w={`${62 + ((index * 11) % 24)}%`} h={12} />
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </main>
  );
}

export function PageSkeleton({ page }: { readonly page: RouteId }) {
  if (page === "dashboard") return <DashboardSkeleton />;
  if (page === "docs" || page === "uitests") return <DocsSkeleton />;
  if (page === "home") return <HomeSkeleton />;
  return <SubpageSkeleton table={page === "commands"} />;
}
