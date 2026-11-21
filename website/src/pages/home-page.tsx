import { AgentPreview } from "@/components/agent-preview";
import { CodeSnippet } from "@/components/code-snippet";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/lime/ui/accordion";
import { Badge } from "@/components/lime/ui/badge";
import { Button } from "@/components/lime/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/lime/ui/card";
import { CopyButton } from "@/components/lime/ui/copy-button";
import { List, ListItem } from "@/components/lime/ui/list";
import { Separator } from "@/components/lime/ui/separator";
import { Status } from "@/components/lime/ui/status";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/lime/ui/table";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/lime/ui/tabs";
import {
  ACE_COMMANDS,
  ACE_META,
  AI_MODELS,
  AI_TOOLS,
  BOT_INSTALL_COMMANDS,
  WEBSITE_DEV_COMMANDS,
} from "@/data/ace";
import { LANDING_FAQ } from "@/data/docs";
import { routeHref } from "@/lib/router";

const FEATURED_COMMAND_IDS = [
  "ajuda",
  "setprefix",
  "autorole",
  "timeout",
  "emojidump",
  "guildinfo",
] as const;

const ENV_SNIPPET = [
  "FLUXER_BOT_TOKEN=seu-token-do-fluxer",
  "PREFIX=a.",
  "CF_ACCOUNT_ID=conta-1,conta-2",
  "CF_API_TOKEN=token-1,token-2",
].join("\n");

export function HomePage() {
  const featuredCommands = FEATURED_COMMAND_IDS.map((id) =>
    ACE_COMMANDS.find((cmd) => cmd.id === id),
  ).filter((cmd): cmd is NonNullable<typeof cmd> => cmd !== undefined);

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-col gap-16 px-4 py-10 sm:px-6 sm:py-16">
      <section className="grid grid-cols-1 items-start gap-10 lg:grid-cols-12">
        <div className="flex flex-col gap-6 lg:col-span-7">
          <div className="flex items-start gap-4">
            <img
              src="./assets/ace.svg"
              alt="Esfera azul do Ace"
              width={48}
              height={48}
              className="mt-1 size-12 shrink-0"
            />
            <h1 className="text-2xl leading-tight font-semibold tracking-tight text-fg sm:text-3xl">
              O bot multifuncional do Fluxer, direto nos comandos e rápido no
              agente de IA.
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Status status="done" label="Online no Fluxer" />
            <Badge variant="accent">Canary 1.0</Badge>
          </div>

          <p className="max-w-prose text-base leading-normal text-fg-2">
            Moderação com validação real de hierarquia, utilidades de mídia e
            servidor, prefixo configurável por comunidade e um agente
            multi-modelo na Cloudflare Workers AI capaz de pesquisar, calcular e
            gerar gráficos em PNG.
          </p>

          <div className="flex flex-wrap items-center gap-3">
            <Button
              variant="primary"
              size="lg"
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

            <Button
              variant="solid"
              size="lg"
              render={<a href={routeHref("docs", "inicio")} />}
              nativeButton={false}
            >
              Ler documentação
            </Button>

            <Button
              variant="outline"
              size="lg"
              render={<a href={routeHref("commands")} />}
              nativeButton={false}
            >
              Explorar 25 comandos
            </Button>
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-2 text-sm text-fg-2">
            <span>{ACE_COMMANDS.length} comandos nativos</span>
            <div className="hidden h-4 items-center sm:flex">
              <Separator orientation="vertical" decorative />
            </div>
            <span>{AI_TOOLS.length} ferramentas no agente IA</span>
            <div className="hidden h-4 items-center sm:flex">
              <Separator orientation="vertical" decorative />
            </div>
            <span>{AI_MODELS.length} perfis Workers AI</span>
            <div className="hidden h-4 items-center sm:flex">
              <Separator orientation="vertical" decorative />
            </div>
            <span>Licença {ACE_META.licenseName}</span>
          </div>
        </div>

        <div className="lg:col-span-5">
          <AgentPreview initialId="canvas" />
        </div>
      </section>

      <section className="flex flex-col gap-6">
        <div className="flex flex-col gap-2">
          <h2 className="text-xl leading-tight font-semibold tracking-tight text-fg sm:text-2xl">
            Tudo que o servidor precisa em uma única aplicação
          </h2>
          <p className="max-w-prose text-base text-fg-2">
            Cada módulo foi escrito sobre {ACE_META.framework} com cache em
            memória, respostas curtas em português e testes automatizados.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle>Moderação precisa</CardTitle>
              <CardDescription>
                Nove comandos com checagem de permissão e hierarquia de cargos.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-2 text-sm text-fg-2">
              <p>
                Aplique kick, ban, softban, unban, timeout de até 28 dias, lock,
                unlock, clear e purge aceitando menção, ID ou busca por nome.
              </p>
            </CardContent>
            <CardFooter>
              <Button
                variant="outline"
                size="sm"
                render={<a href={routeHref("docs", "moderacao")} />}
                nativeButton={false}
              >
                Ler guia de moderação
              </Button>
            </CardFooter>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Utilidades e mídias</CardTitle>
              <CardDescription>
                Consulta rápida de perfis, servidor, emojis e pacotes zip.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-2 text-sm text-fg-2">
              <p>
                Busque avatares e banners em resolução máxima, liste emojis
                paginados por reação ou exporte emojis e stickers em um único
                arquivo zip.
              </p>
            </CardContent>
            <CardFooter>
              <Button
                variant="outline"
                size="sm"
                render={<a href={routeHref("commands")} />}
                nativeButton={false}
              >
                Ver catálogo completo
              </Button>
            </CardFooter>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Agente IA Canary</CardTitle>
              <CardDescription>
                Roteamento em tempo real e geração de imagens em canvas.
              </CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-2 text-sm text-fg-2">
              <p>
                Mencione <span className="font-mono">@Ace</span> para pesquisar
                na web com fontes, consultar clima, bolsa, esportes e renderizar
                gráficos e diagramas em PNG.
              </p>
            </CardContent>
            <CardFooter>
              <Button
                variant="outline"
                size="sm"
                render={<a href={routeHref("agent")} />}
                nativeButton={false}
              >
                Conhecer o agente IA
              </Button>
            </CardFooter>
          </Card>
        </div>
      </section>

      <section className="grid grid-cols-1 gap-10 lg:grid-cols-12">
        <div className="flex flex-col gap-4 lg:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl leading-tight font-semibold tracking-tight text-fg">
              Comandos em destaque
            </h2>
            <Button
              variant="ghost"
              size="sm"
              render={<a href={routeHref("commands")} />}
              nativeButton={false}
            >
              Ver todos os 25
            </Button>
          </div>

          <List variant="grouped">
            {featuredCommands.map((cmd) => (
              <ListItem
                key={cmd.id}
                title={<span className="font-mono">{cmd.usage}</span>}
                description={cmd.description}
                trailing={
                  <CopyButton
                    value={cmd.example}
                    label={`Copiar exemplo ${cmd.name}`}
                    size="icon-sm"
                  />
                }
              />
            ))}
          </List>
        </div>

        <div className="flex flex-col gap-4 lg:col-span-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl leading-tight font-semibold tracking-tight text-fg">
              Rodar localmente
            </h2>
            <Button
              variant="ghost"
              size="sm"
              render={<a href={routeHref("docs", "configuracao")} />}
              nativeButton={false}
            >
              Ver todas as variáveis
            </Button>
          </div>

          <Tabs defaultValue="bot">
            <TabsList>
              <TabsTrigger value="bot">Bot</TabsTrigger>
              <TabsTrigger value="env">Arquivo .env</TabsTrigger>
              <TabsTrigger value="site">Website</TabsTrigger>
            </TabsList>

            <TabsContent value="bot" className="flex flex-col gap-3">
              <CodeSnippet
                title="terminal, bot"
                label="Copiar instalação do bot"
                code={BOT_INSTALL_COMMANDS.join("\n")}
              />
              <p className="text-sm text-fg-2">
                Requer {ACE_META.runtime}. O modo dev recarrega comandos e
                módulos quentes automaticamente ao salvar.
              </p>
            </TabsContent>

            <TabsContent value="env" className="flex flex-col gap-3">
              <CodeSnippet
                title=".env"
                label="Copiar exemplo de .env"
                code={ENV_SNIPPET}
              />
              <p className="text-sm text-fg-2">
                Separe múltiplas contas da Cloudflare por vírgula para habilitar
                rotação automática e failover sem reiniciar o bot.
              </p>
            </TabsContent>

            <TabsContent value="site" className="flex flex-col gap-3">
              <CodeSnippet
                title="terminal, website"
                label="Copiar comandos do website"
                code={WEBSITE_DEV_COMMANDS.join("\n")}
              />
              <p className="text-sm text-fg-2">
                O website roda com Bun, React, TypeScript, Tailwind CSS v4 e
                componentes Lime na paleta Ace Blue.
              </p>
            </TabsContent>
          </Tabs>
        </div>
      </section>

      <section className="flex flex-col gap-4">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-col gap-2">
            <h2 className="text-xl leading-tight font-semibold tracking-tight text-fg sm:text-2xl">
              Roteamento multi-modelo na Workers AI
            </h2>
            <p className="max-w-prose text-base text-fg-2">
              Em vez de mandar toda mensagem para um único modelo lento, o Ace
              classifica o pedido em tempo real com Clef Flash e escolhe o
              modelo certo para o turno.
            </p>
          </div>

          <Button
            variant="outline"
            size="sm"
            render={<a href={routeHref("agent")} />}
            nativeButton={false}
          >
            Detalhes do agente IA
          </Button>
        </div>

        <Table>
          <TableCaption>
            Perfis padrão de roteamento multi-modelo na Cloudflare Workers AI
          </TableCaption>
          <TableHeader>
            <TableRow>
              <TableHead scope="col">Perfil</TableHead>
              <TableHead scope="col">Modelo padrão</TableHead>
              <TableHead scope="col">Categoria</TableHead>
              <TableHead scope="col">Função</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {AI_MODELS.map((model) => (
              <TableRow key={model.id}>
                <TableCell className="font-medium text-fg">
                  {model.profile}
                </TableCell>
                <TableCell className="font-mono text-fg-2">
                  {model.model}
                </TableCell>
                <TableCell>
                  <Badge variant={model.tone}>{model.tierLabel}</Badge>
                </TableCell>
                <TableCell className="text-fg-2">{model.role}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="text-xl leading-tight font-semibold tracking-tight text-fg sm:text-2xl">
          Perguntas frequentes
        </h2>

        <Accordion defaultValue={["prefixo"]}>
          {LANDING_FAQ.map((item) => (
            <AccordionItem key={item.value} value={item.value}>
              <AccordionTrigger>{item.question}</AccordionTrigger>
              <AccordionContent>{item.answer}</AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </section>

      <section>
        <Card variant="glow">
          <CardHeader>
            <CardTitle>Pronto para levar o Ace para o seu servidor?</CardTitle>
            <CardDescription>
              Adicione no Fluxer em um clique ou consulte a documentação para
              rodar sua própria instância com multi-conta Workers AI.
            </CardDescription>
          </CardHeader>
          <CardFooter className="flex flex-wrap items-center gap-3">
            <Button
              variant="solid"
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
            <Button
              variant="ghost"
              render={<a href={routeHref("docs", "inicio")} />}
              nativeButton={false}
            >
              Abrir documentação
            </Button>
          </CardFooter>
        </Card>
      </section>
    </main>
  );
}
