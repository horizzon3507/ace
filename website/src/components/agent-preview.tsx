import { useState } from "react";
import { FollowUps } from "@/components/lime/ai/follow-ups";
import { Message } from "@/components/lime/ai/message";
import { ToolCall } from "@/components/lime/ai/tool-call";
import { Badge } from "@/components/lime/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/lime/ui/card";
import { CopyButton } from "@/components/lime/ui/copy-button";
import { AI_DEMO_SCENARIOS, type AiDemoScenario } from "@/data/docs";

type AgentPreviewProps = {
  readonly initialId?: string;
  readonly compact?: boolean;
};

const SCENARIO_EXPRESSION: Readonly<Record<string, string>> = {
  canvas: "./assets/expressions/ace-09-empolgado.png",
  weather: "./assets/expressions/ace-12-pensativo.png",
  market: "./assets/expressions/ace-03-piscada.png",
  deep: "./assets/expressions/ace-02-feliz.png",
};

function findScenarioBySuggestion(
  text: string,
  fallback: AiDemoScenario,
): AiDemoScenario {
  const lower = text.toLowerCase();
  if (lower.includes("clima") || lower.includes("curitiba")) {
    return AI_DEMO_SCENARIOS.find((s) => s.id === "weather") ?? fallback;
  }
  if (lower.includes("dólar") || lower.includes("ibovespa")) {
    return AI_DEMO_SCENARIOS.find((s) => s.id === "market") ?? fallback;
  }
  if (lower.includes("failover") || lower.includes("pool")) {
    return AI_DEMO_SCENARIOS.find((s) => s.id === "deep") ?? fallback;
  }
  if (lower.includes("gráfico") || lower.includes("clef")) {
    return AI_DEMO_SCENARIOS.find((s) => s.id === "canvas") ?? fallback;
  }
  return fallback;
}

export function AgentPreview({
  initialId = "canvas",
  compact = false,
}: AgentPreviewProps) {
  const initial =
    AI_DEMO_SCENARIOS.find((s) => s.id === initialId) ?? AI_DEMO_SCENARIOS[0]!;
  const [scenario, setScenario] = useState<AiDemoScenario>(initial);
  const faceSrc =
    SCENARIO_EXPRESSION[scenario.id] ?? "./assets/expressions/ace-02-feliz.png";

  return (
    <Card variant="outline">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <img
              src={faceSrc}
              alt=""
              width={32}
              height={32}
              className="size-8 shrink-0"
            />
            <CardTitle>{compact ? "Bate-papo com o Ace" : "Exemplo no Fluxer"}</CardTitle>
          </div>
          {!compact && <Badge variant="accent">{scenario.tier}</Badge>}
        </div>
        {!compact && (
          <CardDescription>
            <span className="font-mono">{scenario.model}</span>
          </CardDescription>
        )}
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        <Message from="user">
          <span className="sr-only">Você: </span>
          {scenario.prompt}
        </Message>

        <div className="flex flex-col gap-2" aria-live="polite">
          {scenario.tools.map((step) => (
            <ToolCall
              key={`${scenario.id}-${step.label}`}
              status="done"
              label={step.label}
              detail={step.detail}
            />
          ))}
        </div>

        <Message
          name="Ace"
          actions={
            <CopyButton
              value={scenario.prompt}
              label="Copiar prompt de exemplo"
              size="icon-sm"
            />
          }
        >
          {scenario.reply}
        </Message>

        <FollowUps
          suggestions={scenario.followUps.slice(0, 3)}
          labels={{ group: "Sugestões de exemplo para testar o agente" }}
          onSelect={(suggestion) =>
            setScenario((current) =>
              findScenarioBySuggestion(suggestion, current),
            )
          }
        />
      </CardContent>
    </Card>
  );
}
