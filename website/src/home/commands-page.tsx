import "./pages.css";
import { ACE_COMMANDS } from "@/data/commands";
import { CommandCatalog } from "./command-catalog";
import { SubpageHero } from "./subpage";

export function CommandsPage() {
  return (
    <main id="conteudo" tabIndex={-1}>
      <SubpageHero
        seed={11}
        titleId="commands-title"
        kicker="Ace / Referência"
        title="Comandos"
        lede="Tudo o que o Ace responde no Fluxer, organizado em moderação, servidor, configuração, informações e utilidades. Clique em um comando para abrir a referência completa na documentação."
        meta={
          <>
            <span>
              Prefixo padrão <code>a.</code>
            </span>
            <span>
              Troque com <code>a.setprefix</code>
            </span>
            <span>{ACE_COMMANDS.length} comandos</span>
          </>
        }
      />

      <div className="rails">
        <section
          className="page-section cmds-page"
          aria-labelledby="commands-catalog-title"
        >
          <div className="page-heading">
            <h2 id="commands-catalog-title">Catálogo</h2>
            <p>
              Busque pelo nome, argumento, descrição, categoria, escopo ou
              permissão. Os filtros ficam abertos e podem ser combinados.
            </p>
          </div>

          <CommandCatalog />

          <div className="page-heading">
            <h2>Sistemas</h2>
            <p>Logs, convite do Ace, agente, cargos por reação, tickets e autorole estão disponíveis apenas no <a href="#/dashboard">dashboard</a>.</p>
          </div>
        </section>
      </div>
    </main>
  );
}
