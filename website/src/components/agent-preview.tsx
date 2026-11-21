import { useState } from "react";
import { FollowUps } from "@/components/lime/ai/follow-ups";
import { Message } from "@/components/lime/ai/message";
import { ToolCall } from "@/components/lime/ai/tool-call";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/lime/ui/card";
import { AI_DEMO_SCENARIOS, type AiDemoScenario } from "@/data/docs";

type AgentPreviewProps = {
  readonly initialId?: string;
  readonly className?: string;
};

function findScenarioBySuggestion(
  text: string,
  fallback: AiDemoScenario,
): AiDemoScenario {
  const lower = text.toLowerCase();
  if (lower.includes("clima") || lower.includes("curitiba")) {
    return AI_DEMO_SCENARIOS.find((s) => s.id === "weather") ?? fallback;
  }
  if (lower.includes("dólar") || lower.includes("cotação")) {
    return AI_DEMO_SCENARIOS.find((s) => s.id === "market") ?? fallback;
  }
  if (lower.includes("vôlei") || lower.includes("regras")) {
    return AI_DEMO_SCENARIOS.find((s) => s.id === "deep") ?? fallback;
  }
  if (lower.includes("gráfico") || lower.includes("jogos")) {
    return AI_DEMO_SCENARIOS.find((s) => s.id === "canvas") ?? fallback;
  }
  return fallback;
}

export function AgentPreview({
  initialId = "canvas",
  className,
}: AgentPreviewProps) {
  const initial =
    AI_DEMO_SCENARIOS.find((s) => s.id === initialId) ?? AI_DEMO_SCENARIOS[0]!;
  const [scenario, setScenario] = useState<AiDemoScenario>(initial);

  return (
    <Card variant="outline" className={className}>
      <CardHeader>
        <div className="flex items-center gap-3">
          <img
            src={scenario.expression}
            alt=""
            width={32}
            height={32}
            className="size-8 shrink-0"
          />
          <CardTitle>{scenario.title}</CardTitle>
        </div>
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

        <Message name="Ace">{scenario.reply}</Message>

        <FollowUps
          suggestions={scenario.followUps.slice(0, 3)}
          labels={{ group: "Sugestões de exemplo para testar o Ace" }}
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
