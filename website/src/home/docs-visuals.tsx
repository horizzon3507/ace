import type { CSSProperties } from "react";
import { ACE_COMMANDS } from "@/data/commands";
import type { DocVisual } from "@/data/docs";
import { hashHref, routeHref } from "@/lib/router";
import { AceIdleSvg } from "./ace-studio";
import { Hash } from "./ui-icons";

const COMMAND_BY_NAME = new Map(ACE_COMMANDS.map((cmd) => [cmd.name, cmd]));

const INLINE_TOKEN_RE = /(#\/[A-Za-z0-9_<>/-]+|https?:\/\/[^\s)]+|@Ace\b|a\.[a-z][a-z0-9]*)/g;

function docsRouteHref(route: string): string {
  return hashHref(route.includes("<id>") ? "#/dashboard" : route);
}

export function DocsInlineText({ text }: { readonly text: string }) {
  return (
    <>
      {text.split(INLINE_TOKEN_RE).map((part, index) => {
        if (!part) return null;
        if (part.startsWith("#/")) {
          const placeholder = part.includes("<id>");
          return (
            <a
              key={`${index}-${part}`}
              className="docs-route-link"
              href={docsRouteHref(part)}
              title={
                placeholder
                  ? "Abrir o painel e escolher um servidor"
                  : `Abrir ${part}`
              }
            >
              {part}
            </a>
          );
        }
        if (part.startsWith("http://") || part.startsWith("https://")) {
          return (
            <a
              key={`${index}-${part}`}
              className="docs-route-link"
              href={part}
              target="_blank"
              rel="noopener noreferrer"
            >
              {part}
            </a>
          );
        }
        if (part === "@Ace") {
          return (
            <a
              key={`${index}-${part}`}
              className="docs-mention"
              href={routeHref("docs", "agente-ia")}
              title="Ver a documentação do agente"
            >
              {part}
            </a>
          );
        }
        const command = COMMAND_BY_NAME.get(part);
        if (command) {
          return (
            <a
              key={`${index}-${part}`}
              className="docs-command-link"
              href={routeHref("docs", `cmd-${command.id}`)}
              title={`Ver o comando ${command.name}`}
            >
              {part}
            </a>
          );
        }
        return part;
      })}
    </>
  );
}

function ChatVisual({
  visual,
}: {
  readonly visual: Extract<DocVisual, { type: "chat" }>;
}) {
  return (
    <figure
      className="docs-visual docs-chat"
      aria-label={visual.title ?? "Exemplo de conversa no Fluxer"}
    >
      <div className="docs-chat-head">
        <span className="docs-chat-channel">
          <Hash size={14} />
          {visual.channel ?? "canal"}
        </span>
        <span className="docs-chat-title">
          {visual.title ?? "Exemplo no Fluxer"}
        </span>
      </div>
      <div className="docs-chat-messages">
        {visual.messages.map((message, index) => (
          <div
            key={`${index}-${message.text}`}
            className={`docs-chat-message ${message.from}`}
            style={{ "--delay": `${index * 70}ms` } as CSSProperties}
          >
            {message.from === "ace" ? (
              <span className="docs-chat-avatar ace" aria-hidden="true">
                <AceIdleSvg size={26} />
              </span>
            ) : (
              <span className="docs-chat-avatar user" aria-hidden="true">
                {(message.author ?? "Você").slice(0, 1).toUpperCase()}
              </span>
            )}
            <div className="docs-chat-body">
              <div className="docs-chat-author">
                {message.from === "ace" ? "Ace" : message.author ?? "Você"}
                {message.meta && (
                  <span className="docs-chat-meta">{message.meta}</span>
                )}
              </div>
              <div className="docs-chat-bubble">
                <DocsInlineText text={message.text} />
              </div>
            </div>
          </div>
        ))}
      </div>
    </figure>
  );
}

function CommandVisual({
  visual,
}: {
  readonly visual: Extract<DocVisual, { type: "command" }>;
}) {
  return (
    <figure
      className="docs-visual docs-command"
      aria-label={visual.title ?? "Exemplo de comando no Fluxer"}
    >
      <div className="docs-command-head">
        <span>{visual.title ?? "No Fluxer"}</span>
        <span className="docs-command-hint">digite no chat</span>
      </div>
      <div className="docs-command-line">
        <span className="docs-command-caret" aria-hidden="true">
          ›
        </span>
        <code>{visual.command}</code>
      </div>
      {visual.output && (
        <div className="docs-command-output">
          <span className="docs-chat-avatar ace" aria-hidden="true">
            <AceIdleSvg size={22} />
          </span>
          <div>
            <strong>Ace</strong>
            <p>
              <DocsInlineText text={visual.output} />
            </p>
          </div>
        </div>
      )}
      {visual.note && <figcaption>{visual.note}</figcaption>}
    </figure>
  );
}

function PanelVisual({
  visual,
}: {
  readonly visual: Extract<DocVisual, { type: "panel" }>;
}) {
  return (
    <figure
      className="docs-visual docs-panel"
      aria-label={visual.title ?? "Exemplo de painel do servidor"}
    >
      <div className="docs-panel-head">
        <div>
          <strong>{visual.title ?? "Painel do servidor"}</strong>
          {visual.subtitle && <span>{visual.subtitle}</span>}
        </div>
        <span className="docs-panel-pill">Prévia</span>
      </div>
      {visual.stats && visual.stats.length > 0 && (
        <div className="docs-panel-stats">
          {visual.stats.map((stat) => (
            <div key={stat.label}>
              <span>{stat.label}</span>
              <strong>{stat.value}</strong>
            </div>
          ))}
        </div>
      )}
      <div className="docs-panel-rows">
        {visual.rows.map((row, index) => (
          <div
            key={row.label}
            className="docs-panel-row"
            style={{ "--delay": `${index * 60}ms` } as CSSProperties}
          >
            <span
              className="docs-panel-state"
              data-state={row.state ?? "on"}
              aria-hidden="true"
            />
            <div className="docs-panel-row-main">
              <strong>{row.label}</strong>
              {row.detail && <span>{row.detail}</span>}
            </div>
            {row.tag && <span className="docs-panel-tag">{row.tag}</span>}
            {row.state && (
              <span
                className="docs-panel-toggle"
                data-on={row.state === "on"}
                aria-hidden="true"
              >
                <span />
              </span>
            )}
          </div>
        ))}
      </div>
    </figure>
  );
}

function FlowVisual({
  visual,
}: {
  readonly visual: Extract<DocVisual, { type: "flow" }>;
}) {
  return (
    <figure
      className="docs-visual docs-flow"
      aria-label="Passos recomendados"
    >
      <ol>
        {visual.steps.map((step, index) => (
          <li
            key={step.label}
            style={{ "--delay": `${index * 80}ms` } as CSSProperties}
          >
            <span className="docs-flow-index" aria-hidden="true">
              {index + 1}
            </span>
            <div>
              <strong>{step.label}</strong>
              {step.detail && <span>{step.detail}</span>}
            </div>
          </li>
        ))}
      </ol>
    </figure>
  );
}

export function DocsVisual({ visual }: { readonly visual: DocVisual }) {
  switch (visual.type) {
    case "chat":
      return <ChatVisual visual={visual} />;
    case "command":
      return <CommandVisual visual={visual} />;
    case "panel":
      return <PanelVisual visual={visual} />;
    case "flow":
      return <FlowVisual visual={visual} />;
  }
}
