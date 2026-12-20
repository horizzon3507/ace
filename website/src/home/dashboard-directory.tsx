import { ChevronRight } from "@/brand/ace-icons";
import { AceAvatar, AceButton, AceIcon, AceInput } from "@/brand/ace-ui";
import { guildHref } from "@/home/dashboard-navigation";

type DirectoryGuild = {
  readonly id: string;
  readonly name: string;
  readonly iconUrl: string | null;
};

export function DashboardDirectory({ guilds, others, isLive, invite, serverSearch, setServerSearch }: {
  readonly guilds: readonly DirectoryGuild[];
  readonly others: readonly DirectoryGuild[];
  readonly isLive: boolean;
  readonly invite: string;
  readonly serverSearch: string;
  readonly setServerSearch: (value: string) => void;
}) {
  const query = serverSearch.trim().toLocaleLowerCase();
  const matches = (guild: { name: string }) => guild.name.toLocaleLowerCase().includes(query);
  const available = guilds.filter(matches);
  const outside = isLive ? others.filter(matches) : [];
  return (
    <main id="conteudo" tabIndex={-1} className="dash-frame">
      <section className="dash-directory">
        <header className="dash-title">
          <h1>Meus servidores</h1>
          <AceButton variant="outline" size="sm" onClick={() => window.location.reload()}>Atualizar</AceButton>
        </header>
        <AceInput type="search" aria-label="Buscar servidor" value={serverSearch}
          onValueChange={setServerSearch} placeholder="Buscar servidor" />
        {available.length > 0 && (
          <div className="dash-list">
            {available.map((guild) => (
              <a key={guild.id} href={guildHref(guild.id)}>
                <AceAvatar src={guild.iconUrl ?? undefined} name={guild.name} />
                <strong>{guild.name}</strong>
                <span>Gerenciar</span>
                <AceIcon icon={ChevronRight} />
              </a>
            ))}
          </div>
        )}
        {outside.length > 0 && (
          <>
            <h2>Adicionar Ace</h2>
            <div className="dash-list">
              {outside.map((guild) => (
                <a key={guild.id} href={`${invite}&guild_id=${guild.id}`} target="_blank" rel="noopener noreferrer">
                  <AceAvatar src={guild.iconUrl ?? undefined} name={guild.name} />
                  <strong>{guild.name}</strong>
                  <span>Adicionar</span>
                  <AceIcon icon={ChevronRight} />
                </a>
              ))}
            </div>
          </>
        )}
        {!available.length && !outside.length && (
          <p role="status">{query
            ? "Nenhum servidor encontrado. Tente outro nome."
            : "Você precisa da permissão Gerenciar servidor no Fluxer para configurar o Ace."}</p>
        )}
      </section>
    </main>
  );
}
