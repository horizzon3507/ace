import { ACE_META } from "@/data/ace";
import { aceBrandHex } from "@/brand/ace-brand";
import { ACE_COMMANDS } from "@/data/commands";
import "./pages.css";
import { routeHref } from "@/lib/router";
import { ArrowUpRightIcon } from "./icons";
import { PageBand, SubpageHero } from "./subpage";

const FACTS = [
  { term: "Nome", value: ACE_META.name },
  { term: "Autor", value: "horizzon3507 · horyworks" },
  { term: "Versão", value: ACE_META.version },
  { term: "Framework", value: ACE_META.framework },
  { term: "Runtime", value: ACE_META.runtime },
  { term: "Licença", value: ACE_META.licenseName },
];

const STACK = [
  {
    name: "TypeScript",
    note: "No bot e no website, do comando ao componente.",
  },
  {
    name: ACE_META.framework,
    note: "Base do bot, dos comandos e dos runners de moderação.",
  },
  {
    name: ACE_META.runtime,
    note: "Versão mínima para rodar o projeto e a suíte de testes.",
  },
  {
    name: "React, Vite e TypeScript",
    note: "Este website: rotas por hash, páginas e documentação.",
  },
  {
    name: "Groq e NVIDIA NIM",
    note: "Agente multi-provedor com pool de chaves, failover e Cloudflare como alternativa.",
  },
  {
    name: `${ACE_COMMANDS.length} comandos`,
    note: "Moderação, servidor, configuração, agente, informações e utilidades no chat.",
  },
];

export function ProjectPage() {
  return (
    <main id="conteudo" tabIndex={-1}>
      <SubpageHero
        seed={37}
        titleId="project-title"
        kicker="Ace / Projeto"
        title="Um bot aberto, feito para o chat."
        lede="O Ace é um bot de moderação, utilidades e agente de IA para o Fluxer. O projeto é independente, escrito em TypeScript e mantido em código aberto por horizzon3507."
        meta={
          <>
            <span>{ACE_META.version}</span>
            <span>{ACE_META.licenseName}</span>
            <span>GitHub</span>
          </>
        }
      />

      <div className="rails">
        <section
          className="chapter doc-chapter"
          aria-labelledby="project-what-title"
        >
          <header className="chapter-head">
            <div className="chapter-heading">
              <span className="eyebrow">O que é</span>
              <h2 id="project-what-title">Um bot leve, não um painel.</h2>
            </div>
            <div className="chapter-aside">
              <p>
                O Ace vive dentro do Fluxer. Moderação, cargos, informações do
                servidor e o agente de IA respondem no próprio chat, com
                prefixo configurável por servidor e documentação aberta.
              </p>
            </div>
          </header>

          <dl className="fact-grid">
            {FACTS.map((fact) => (
              <div className="fact" key={fact.term}>
                <dt>{fact.term}</dt>
                <dd>{fact.value}</dd>
              </div>
            ))}
          </dl>
        </section>

        <PageBand variant="ridge" compact />

        <section
          className="chapter doc-chapter"
          aria-labelledby="project-stack-title"
        >
          <header className="chapter-head">
            <div className="chapter-heading">
              <span className="eyebrow">Arquitetura</span>
              <h2 id="project-stack-title">Como o projeto é construído.</h2>
            </div>
            <div className="chapter-aside">
              <p>
                O bot e o website são TypeScript. O runtime é Node 22.21 ou mais
                novo, o bot roda sobre {ACE_META.framework} e a documentação
                descreve a instalação de ponta a ponta.
              </p>
            </div>
          </header>

          <ul className="stack-list">
            {STACK.map((item) => (
              <li key={item.name}>
                <span className="stack-name">{item.name}</span>
                <span className="stack-note">{item.note}</span>
              </li>
            ))}
          </ul>
        </section>

        <PageBand variant="ridge" compact />

        <section
          className="chapter doc-chapter"
          aria-labelledby="project-license-title"
        >
          <header className="chapter-head">
            <div className="chapter-heading">
              <span className="eyebrow">Código aberto</span>
              <h2 id="project-license-title">
                Aberto de ponta a ponta, sob AGPL-3.0.
              </h2>
            </div>
            <div className="chapter-aside">
              <p>
                Você pode usar, estudar, modificar e redistribuir o Ace. Quem
                altera e distribui o projeto, ou o oferece como serviço em rede,
                mantém o código aberto sob a mesma licença.
              </p>
            </div>
          </header>

          <div className="license-panel">
            <span className="license-mark">{ACE_META.licenseName}</span>
            <p>
              O código do bot, o website e a documentação estão no mesmo
              repositório. O arquivo LICENSE acompanha cada versão e o changelog
              registra o que mudou.
            </p>
            <div className="link-row">
              <a
                className="text-link"
                href={ACE_META.repoUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                Ver no GitHub <ArrowUpRightIcon />
              </a>
              <a
                className="text-link"
                href={routeHref("docs", "licenca")}
                target="_blank"
                rel="noopener noreferrer"
              >
                Ler a licença <ArrowUpRightIcon />
              </a>
              <a className="text-link" href={routeHref("changelog")}>
                Ver o changelog <ArrowUpRightIcon />
              </a>
            </div>
          </div>
        </section>

        <PageBand variant="ridge" compact />

        <section
          className="chapter doc-chapter"
          aria-labelledby="project-brand-title"
        >
          <header className="chapter-head">
            <div className="chapter-heading">
              <span className="eyebrow">Identidade</span>
              <h2 id="project-brand-title">Ace Blue, com canário ao lado.</h2>
            </div>
            <div className="chapter-aside">
              <p>
                A marca é uma esfera chapada, sem boca, e toda a expressão vem
                dos olhos. O manual completo cobre símbolo, cores, tipografia e
                tom de voz.
              </p>
            </div>
          </header>

          <div className="swatch-row">
            <div className="swatch">
              <span className="swatch-dot swatch-dot-blue" aria-hidden="true" />
              <span className="swatch-name">Ace Blue</span>
              <span className="swatch-hex">#648DE5</span>
            </div>
            <div className="swatch">
              <span
                className="swatch-dot swatch-dot-canary"
                aria-hidden="true"
              />
              <span className="swatch-name">Ace Canary</span>
              <span className="swatch-hex">{aceBrandHex.canary.toUpperCase()}</span>
            </div>
          </div>

          <div className="shortcut-grid">
            <a className="shortcut" href={routeHref("docs", "marca")}>
              <span className="shortcut-title">Manual de marca</span>
              <span className="shortcut-note">
                Símbolo, paleta e voz do Ace.
              </span>
              <ArrowUpRightIcon />
            </a>
            <a className="shortcut" href={routeHref("docs", "seguranca")}>
              <span className="shortcut-title">Segurança</span>
              <span className="shortcut-note">
                Como reportar uma vulnerabilidade.
              </span>
              <ArrowUpRightIcon />
            </a>
            <a className="shortcut" href={routeHref("commands")}>
              <span className="shortcut-title">Comandos</span>
              <span className="shortcut-note">
                Catálogo completo com filtros.
              </span>
              <ArrowUpRightIcon />
            </a>
          </div>
        </section>
      </div>
    </main>
  );
}
