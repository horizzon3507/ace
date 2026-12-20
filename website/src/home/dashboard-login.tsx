import { AceButton, AceCard, AceCardDescription, AceCardHeader } from "@/brand/ace-ui";
import { AceIdleSvg } from "@/home/ace-studio";
import type { AuthState } from "@/home/dashboard-model";

export function DashboardLogin({ auth, authError, previewMode }: {
  readonly auth: AuthState;
  readonly authError: string | null;
  readonly previewMode: boolean;
}) {
  return (
    <main id="conteudo" tabIndex={-1} className="dash-frame">
      <AceCard variant="outline" className="ace-card-pad-lg ace-card-gap-lg">
        <AceCardHeader className="ace-card-header-gap-3">
          <AceIdleSvg size={48} decorative={false} />
          <h1>Entrar com o Fluxer</h1>
          <AceCardDescription>
            Conecte sua conta para gerenciar os servidores em que você tem a permissão Gerenciar servidor.
          </AceCardDescription>
        </AceCardHeader>
        {authError && <p role="alert" className="dash-text-danger">{authError}</p>}
        <p className="dash-hint">
          No aplicativo OAuth do Fluxer, registre exatamente <code>{auth.redirectUri}</code> como URL de retorno.
          O login do site usa essa rota da API; alterar o endereço no navegador não registra o callback externo.
        </p>
        {!auth.apiReachable ? (
          <p role="alert">O serviço de login está indisponível. Verifique a conexão com a API do Ace e tente novamente.</p>
        ) : !auth.configured ? (
          <p role="alert">
            O login ainda não foi configurado. Defina <code>FLUXER_CLIENT_SECRET</code> no arquivo <code>.env</code> do bot
            e registre <code>{auth.redirectUri}</code> como URL de retorno no Fluxer.
          </p>
        ) : null}
        {auth.apiReachable && auth.configured ? (
          <a className="ace-btn" data-slot="button" data-variant="solid" data-size="md" href="/api/auth/login">
            <span className="ace-btn-text">Entrar com Fluxer</span>
          </a>
        ) : (
          <AceButton variant="outline" onClick={() => window.location.reload()}>Tentar novamente</AceButton>
        )}
        {previewMode && <a className="ace-btn" data-slot="button" data-variant="ghost" data-size="md" href="#/dashboard"><span className="ace-btn-text">Voltar à prévia local</span></a>}
      </AceCard>
    </main>
  );
}
