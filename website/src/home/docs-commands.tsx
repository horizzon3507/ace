import { CommandCatalog } from "./command-catalog";

export function DocsCommandsCatalog() {
  return (
    <div className="docs-catalog">
      <p className="docs-catalog-lead">
        Busque pelo nome, argumento, descrição, categoria, escopo ou permissão.
        Os filtros podem ser combinados e cada categoria abre ou fecha.
      </p>

      <details className="docs-catalog-help">
        <summary>Como ler os comandos</summary>
        <ul>
          <li>
            <strong>Prefixo:</strong> o <code>a.</code> antes do nome é o
            prefixo padrão. Se o servidor trocou, use o novo prefixo.
          </li>
          <li>
            <strong>&lt;obrigatório&gt;:</strong> você precisa substituir pelo
            seu dado, como <code>@usuario</code> ou um ID.
          </li>
          <li>
            <strong>[opcional]:</strong> pode informar ou deixar de fora.
          </li>
          <li>
            <strong>Onde funciona:</strong> <code>Servidor</code> só roda
            dentro de um servidor; <code>Servidor e DM</code> também funciona
            na mensagem direta.
          </li>
          <li>
            <strong>Permissão necessária:</strong> é a permissão que a pessoa
            precisa ter no Fluxer para usar o comando.
          </li>
          <li>
            <strong>Aliases:</strong> outros nomes que funcionam para o mesmo
            comando.
          </li>
        </ul>
      </details>

      <CommandCatalog docs />
    </div>
  );
}
