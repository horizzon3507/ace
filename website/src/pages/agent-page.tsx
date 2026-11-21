import { useState } from "react";
import { AgentPreview } from "@/components/agent-preview";
import { CodeSnippet } from "@/components/code-snippet";
import { Badge } from "@/components/lime/ui/badge";
import { Button } from "@/components/lime/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/lime/ui/card";
import { List, ListItem } from "@/components/lime/ui/list";
import { Segmented, SegmentedItem } from "@/components/lime/ui/segmented";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/lime/ui/table";
import { ACE_META, AI_MODELS, AI_TOOLS } from "@/data/ace";
import { routeHref } from "@/lib/router";

const AGENT_ENV_EXAMPLE = [
  "CF_ACCOUNT_ID=account-1,account-2",
  "CF_API_TOKEN=token-1,token-2",
  "TAVILY_API_KEY=tvly-chave-1,tvly-chave-2",
  "ACE_AI_MAX_CONCURRENT_AUTHORS=3",
].join("\n");

export function AgentPage() {
  const [demoId, setDemoId] = useState("canvas");

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-12 px-4 py-10 sm:px-6 sm:py-14">
      <section className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-3">
          <h1 className="text-2xl leading-tight font-semibold tracking-tight text-fg sm:text-3xl">
            Agente de IA multi-modelo
          </h1>
          <p className="max-w-prose text-base text-fg-2">
            Acione mencionando <span className="font-mono">@Ace</span>,
            respondendo uma mensagem dele ou por DM. O classificador{" "}
            <span className="font-mono">clef-flash</span> escolhe o modelo do
            turno e aciona ferramentas em paralelo.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            render={<a href={routeHref("docs", "agente-ia")} />}
            nativeButton={false}
          >
            Documentação técnica
          </Button>
          <Button
            variant="primary"
            render={
              <a
                href={ACE_META.inviteUrl}
                target="_blank"
                rel="noreferrer"
              />
            }
            nativeButton={false}
          >
            Adicionar ao Fluxer
          </Button>
        </div>
      </section>

      <section className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
        <div className="flex flex-col gap-4 lg:col-span-5">
          <h2 className="text-xl leading-tight font-semibold tracking-tight text-fg">
            Perfis de resposta
          </h2>

          <Segmented
            aria-label="Selecionar cenário de demonstração do agente"
            value={demoId}
            onValueChange={setDemoId}
            fill
          >
            <SegmentedItem value="canvas">Canvas</SegmentedItem>
            <SegmentedItem value="weather">Clima</SegmentedItem>
            <SegmentedItem value="market">Bolsa</SegmentedItem>
            <SegmentedItem value="deep">120B</SegmentedItem>
          </Segmented>

          <Card>
            <CardHeader>
              <CardTitle>Limites de uso</CardTitle>
            </CardHeader>
            <CardContent>
              <List className="-mx-4">
                <ListItem
                  title="Autores em paralelo"
                  trailing={`Até ${ACE_META.maxConcurrentAuthors} pessoas`}
                />
                <ListItem title="Cooldown por usuário" trailing="5 segundos" />
                <ListItem
                  title="Cota por minuto"
                  trailing="8 por usuário, 24 por servidor"
                />
                <ListItem
                  title="Failover de primeiro byte"
                  trailing="5.5 segundos"
                />
                <ListItem
                  title="Leitura de páginas"
                  trailing="Anti-SSRF ativo"
                />
              </List>
            </CardContent>
          </Card>
        </div>

        <div className="lg:col-span-7">
          <AgentPreview key={demoId} initialId={demoId} />
        </div>
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="text-xl leading-tight font-semibold tracking-tight text-fg">
          Modelos ativos
        </h2>
        <p className="max-w-prose text-base text-fg-2">
          Perfis padrão do plano Free da Cloudflare Workers AI, sobrescrevíveis
          via <span className="font-mono">ACE_AI_MODEL_*</span> no{" "}
          <span className="font-mono">.env</span>.
        </p>

        <Table>
          <TableCaption>
            Modelos padrão da Cloudflare Workers AI usados pelo agente
          </TableCaption>
          <TableHeader>
            <TableRow>
              <TableHead scope="col">Perfil</TableHead>
              <TableHead scope="col">Modelo</TableHead>
              <TableHead scope="col">Escopo</TableHead>
              <TableHead scope="col">Quando entra</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {AI_MODELS.map((item) => (
              <TableRow key={item.id}>
                <TableCell className="font-medium text-fg">
                  {item.profile}
                </TableCell>
                <TableCell className="font-mono text-fg-2">
                  {item.model}
                </TableCell>
                <TableCell>
                  <Badge variant={item.tone}>{item.tierLabel}</Badge>
                </TableCell>
                <TableCell className="text-fg-2">{item.role}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </section>

      <section className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="flex flex-col gap-4 lg:col-span-7">
          <h2 className="text-xl leading-tight font-semibold tracking-tight text-fg">
            {AI_TOOLS.length} ferramentas integradas
          </h2>

          <List variant="grouped">
            {AI_TOOLS.map((tool) => (
              <ListItem
                key={tool.id}
                title={<span className="font-mono">{tool.name}</span>}
                description={tool.summary}
                trailing={<Badge variant={tool.tone}>{tool.source}</Badge>}
              />
            ))}
          </List>
        </div>

        <div className="flex flex-col gap-4 lg:col-span-5">
          <h2 className="text-xl leading-tight font-semibold tracking-tight text-fg">
            Pool multi-conta
          </h2>
          <p className="text-sm leading-normal text-fg-2">
            Separe contas Cloudflare por vírgula no{" "}
            <span className="font-mono">.env</span>. O pool faz rotação sticky,
            aplica cooldown por conta e mascara tokens nos logs.
          </p>

          <CodeSnippet
            title=".env, multi-conta"
            label="Copiar variáveis do pool Workers AI"
            code={AGENT_ENV_EXAMPLE}
          />

          <div>
            <Button
              variant="outline"
              size="sm"
              render={<a href={routeHref("docs", "configuracao")} />}
              nativeButton={false}
            >
              Referência completa de variáveis
            </Button>
          </div>
        </div>
      </section>
    </main>
  );
}
