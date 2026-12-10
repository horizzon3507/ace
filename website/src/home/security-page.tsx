import { ACE_META } from "@/data/ace";
import { routeHref } from "@/lib/router";
import { ArrowUpRightIcon, PageBand, SubpageHero } from "./subpage";

const REPORT_CHECKLIST = [
  {
    title: "Comando ou fluxo afetado",
    body: "Cite o caminho exato, como a.lock, a.ban, uma menção ao Ace ou uma mensagem direta.",
  },
  {
    title: "O que aconteceu",
    body: "Descreva o comportamento observado e o que deveria acontecer no lugar.",
  },
  {
    title: "Passos para reproduzir",
    body: "Inclua o servidor, os cargos e as permissões envolvidas, de forma que outra pessoa consiga repetir.",
  },
  {
    title: "Logs relevantes",
    body: "Anexe apenas o trecho necessário. Nunca envie tokens, chaves ou dados pessoais.",
  },
];

const DAILY_SECURITY = [
  {
    title: "Menor privilégio, hierarquia conferida",
    body: "Antes de qualquer ação de moderação, o Ace valida a hierarquia de cargos do autor e do próprio bot. Comandos como kick, ban, lock e unlock não passam por cima de quem está acima.",
  },
  {
    title: "Anti-SSRF no fetch_page",
    body: "A ferramenta que lê páginas bloqueia IPs privados e redes locais, para que o agente não seja usado como ponte para a rede interna.",
  },
  {
    title: "Logs com redaction",
    body: "Tokens da Cloudflare, chaves Tavily e FLUXER_BOT_TOKEN passam por redaction automática e nunca aparecem nos logs.",
  },
  {
    title: "Limites operacionais do agente",
    body: `Até ${ACE_META.maxConcurrentAuthors} autores conversando em paralelo, cooldown de 5s por usuário, 8 requisições por minuto por usuário e 24 por minuto por servidor.`,
  },
  {
    title: "Moderação é superfície sensível",
    body: "Falhas que afetam permissões ou expõem canais e dados são tratadas como vulnerabilidade, não como bug comum de interface.",
  },
];

export function SecurityPage() {
  return (
    <main id="conteudo" tabIndex={-1}>
      <SubpageHero
        seed={53}
        titleId="security-title"
        kicker="Ace / Segurança"
        title="Segurança sem atalhos."
        lede="O Ace modera servidores e conversa por menção ou DM. Por isso, falhas que atravessam permissões ou expõem canais e dados são tratadas como vulnerabilidade, com correção prioritária."
        meta={
          <>
            <span>Reporte em particular</span>
            <span>Sem issue pública</span>
            <span>Desenvolvimento ativo</span>
          </>
        }
      />

      <div className="rails">
        <PageBand variant="fade-down" accent />

        <section
          className="chapter doc-chapter"
          aria-labelledby="report-title"
        >
          <header className="chapter-head">
            <div className="chapter-heading">
              <span className="eyebrow">Reportar</span>
              <h2 id="report-title">
                Encontrou uma falha de permissão?
              </h2>
            </div>
            <div className="chapter-aside">
              <p>
                Bugs que afetam lock e unlock, kick e ban, ou que expõem canais e
                dados entram na política de segurança. O canal é privado desde o
                primeiro contato.
              </p>
            </div>
          </header>

          <div className="report-panel">
            <p className="report-rule">Não abra issue pública.</p>
            <p className="report-copy">
              Use um dos canais abaixo. O relato fica restrito entre você e o
              autor até a correção ser publicada.
            </p>

            <div className="report-channels">
              <a
                className="report-channel report-channel-primary"
                href={`${ACE_META.repoUrl}/security/advisories/new`}
                target="_blank"
                rel="noopener noreferrer"
              >
                <span className="report-channel-name">
                  GitHub · Report a vulnerability
                </span>
                <span className="report-channel-note">
                  Aba Security do repositório. Privado por padrão e recomendado.
                </span>
                <ArrowUpRightIcon />
              </a>

              <a
                className="report-channel"
                href={`${ACE_META.repoUrl}/security`}
                target="_blank"
                rel="noopener noreferrer"
              >
                <span className="report-channel-name">
                  GitHub · Aba Security
                </span>
                <span className="report-channel-note">
                  Avisos publicados e o formulário de reporte.
                </span>
                <ArrowUpRightIcon />
              </a>

              <div className="report-channel report-channel-static">
                <span className="report-channel-name">
                  DM para o autor no Fluxer
                </span>
                <span className="report-channel-note">
                  Se preferir, fale diretamente com horizzon3507.
                </span>
              </div>
            </div>
          </div>

          <div className="report-checklist">
            <h3>O que incluir no reporte</h3>
            <ol className="check-list">
              {REPORT_CHECKLIST.map((item) => (
                <li key={item.title}>
                  <span className="check-title">{item.title}</span>
                  <span className="check-body">{item.body}</span>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <PageBand variant="ridge" compact />

        <section
          className="chapter doc-chapter"
          aria-labelledby="versions-title"
        >
          <header className="chapter-head">
            <div className="chapter-heading">
              <span className="eyebrow">Suporte</span>
              <h2 id="versions-title">Versões e tempo de resposta.</h2>
            </div>
            <div className="chapter-aside">
              <p>
                O projeto está em desenvolvimento ativo. Só a versão mais
                recente na branch main recebe correções de segurança.
              </p>
            </div>
          </header>

          <div className="security-split">
            <div className="support-table-wrap">
              <table className="support-table">
                <caption>
                  Versões que recebem correções de segurança
                </caption>
                <thead>
                  <tr>
                    <th scope="col">Versão</th>
                    <th scope="col">Suporte</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>
                      <code>main</code>
                    </td>
                    <td>Sim · versão mais recente</td>
                  </tr>
                </tbody>
              </table>
              <p className="table-note">
                Versões anteriores não recebem correções retroativas.
              </p>
            </div>

            <ol className="policy-list">
              <li>
                <span className="policy-title">Prioridade sobre features</span>
                <span className="policy-body">
                  Correções de vulnerabilidade passam na frente de qualquer
                  trabalho novo.
                </span>
              </li>
              <li>
                <span className="policy-title">Resposta o quanto antes</span>
                <span className="policy-body">
                  O reporte é respondido assim que possível, com o que já se sabe
                  e o próximo passo.
                </span>
              </li>
              <li>
                <span className="policy-title">Correção antes da menção pública</span>
                <span className="policy-body">
                  A correção sai na main antes de qualquer nota no changelog ou
                  aviso aberto.
                </span>
              </li>
            </ol>
          </div>
        </section>

        <PageBand variant="ridge" compact />

        <section
          className="chapter doc-chapter"
          aria-labelledby="daily-security-title"
        >
          <header className="chapter-head">
            <div className="chapter-heading">
              <span className="eyebrow">No dia a dia</span>
              <h2 id="daily-security-title">
                O que já está aplicado no bot.
              </h2>
            </div>
            <div className="chapter-aside">
              <p>
                A postura de segurança não fica só no reporte. Ela aparece nas
                permissões, na leitura de páginas, nos logs e nos limites do
                agente.
              </p>
            </div>
          </header>

          <ul className="security-list">
            {DAILY_SECURITY.map((item) => (
              <li key={item.title}>
                <span className="security-item-title">{item.title}</span>
                <span className="security-item-body">{item.body}</span>
              </li>
            ))}
          </ul>

          <div className="link-row">
            <a className="text-link" href={routeHref("docs", "moderacao")}>
              Guia de moderação <ArrowUpRightIcon />
            </a>
            <a className="text-link" href={routeHref("docs", "agente-ia")}>
              Limites do agente <ArrowUpRightIcon />
            </a>
            <a
              className="text-link"
              href={`${ACE_META.repoUrl}/blob/main/SECURITY.md`}
              target="_blank"
              rel="noopener noreferrer"
            >
              SECURITY.md <ArrowUpRightIcon />
            </a>
          </div>
        </section>
      </div>
    </main>
  );
}
