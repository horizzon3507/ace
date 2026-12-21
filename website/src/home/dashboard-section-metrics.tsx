import { useEffect, useState, type Dispatch, type SetStateAction } from "react";
import {
  AceCard, AceCardContent, AceCardDescription, AceCardHeader, AceCardTitle,
  AceSegmented, AceSegmentedItem, AceSwitch,
} from "@/brand/ace-ui";
import {
  dateLabel, labels, metrics, metricsOff, summarize, type Metric, type MetricsConfig, type MetricsReport,
} from "../../../src/metrics-model";
import { isVoiceChannelType, type GuildSettings } from "./dashboard-model";
import type { ChannelChoiceMap } from "./dashboard-hooks";
import { ResourceChoices } from "./resource-choices";
import "./dashboard-metrics.css";

const count = (n: number) => n.toLocaleString("pt-BR");
const stamp = (ms: number) => new Date(ms).toLocaleString("pt-BR", {
  timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit",
});

function HistoryChart({ report }: { report: MetricsReport }) {
  const [span, setSpan] = useState(7);
  const [metric, setMetric] = useState<Metric>("messages");
  const { today, days } = report;
  const start = today + 1 - span;
  const { total, peak, busiest } = summarize(days, start, today + 1);
  const points = Array.from({ length: span }, (_, i) => ({
    label: dateLabel(start + i), value: days[start + i]?.[metric] ?? 0,
  }));
  const max = Math.max(...points.map(p => p.value));
  return <>
    <AceSegmented aria-label="Período" value={String(span)} onValueChange={value => setSpan(Number(value))} fill>
      {[7, 30, 90].map(n => <AceSegmentedItem key={n} value={String(n)}>{n} dias</AceSegmentedItem>)}
    </AceSegmented>
    <dl className="metrics-highlights">
      <div><dt>Mensagens</dt><dd>{count(total.messages)}</dd></div>
      <div><dt>Hora de pico</dt><dd>{peak === null ? "—" : `${peak}h`}</dd></div>
      <div><dt>Dia mais ativo</dt><dd>{busiest === null ? "—" : dateLabel(busiest)}</dd></div>
    </dl>
    {peak !== null && <p className="dash-hint">{count(total.hours[peak])} mensagens entre {peak}h e {peak}h59, somando os dias do período.</p>}
    <div className="dash-stack dash-gap-3">
      <div className="dash-head-row">
        <select className="metrics-choice" aria-label="Indicador diário" value={metric}
          onChange={e => setMetric(e.target.value as Metric)}>
          {metrics.map(key => <option key={key} value={key}>{labels[key]}</option>)}
        </select>
        <strong aria-live="polite">{count(total[metric])} no período</strong>
      </div>
      {max > 0 ? <>
        <div className="metrics-bars" aria-hidden="true">
          {points.map(({ label, value }) => <span key={label} title={`${label} · ${count(value)}`}
            style={{ height: `${value / max * 100}%`, minHeight: value ? 2 : 0 }} />)}
        </div>
        <div className="dash-head-row dash-hint"><span>{dateLabel(start)}</span><span>Máx. {count(max)}</span><span>{dateLabel(today)}</span></div>
        <details className="metrics-detail">
          <summary>Ver valores por dia</summary>
          <dl>{points.map(p => <div key={p.label}><dt>{p.label}</dt><dd>{count(p.value)}</dd></div>)}</dl>
        </details>
      </> : <p className="dash-hint">Sem registros para este indicador no período.</p>}
    </div>
    <dl className="metrics-list">{metrics.slice(1).map(key =>
      <div key={key}><dt>{labels[key]}</dt><dd>{count(total[key])}</dd></div>)}</dl>
  </>;
}

export function DashboardSectionMetrics({ draft, setDraft, channelMap, isLive, saved }: {
  draft: GuildSettings;
  setDraft: Dispatch<SetStateAction<GuildSettings>>;
  channelMap: ChannelChoiceMap;
  isLive: boolean;
  saved: MetricsConfig;
}) {
  const [report, setReport] = useState<MetricsReport>();
  const [error, setError] = useState(false);
  const { enabled, frequency, channelId } = draft.metrics;
  const update = (metrics: MetricsConfig) => setDraft(prev => ({ ...prev, metrics }));
  const channels = new Map([...channelMap].filter(([, ch]) => !isVoiceChannelType(ch.type)));
  const ids = [...new Set([...channels.keys(), ...(channelId ? [channelId] : [])])];

  useEffect(() => {
    if (!isLive) return;
    const controller = new AbortController();
    const { signal } = controller;
    setError(false);
    fetch(`/api/guilds/${draft.id}/metrics`, { credentials: "include", signal })
      .then(async response => {
        if (!response.ok) throw new Error();
        const data = await response.json();
        if (!signal.aborted) setReport(data);
      }).catch(() => { if (!signal.aborted) setError(true); });
    return () => controller.abort();
  }, [draft.id, isLive, saved]);

  return <div className="dash-stack dash-gap-5">
    <AceCard variant="outline" className="ace-card-pad-lg">
      <AceCardHeader>
        <div className="metrics-toggle">
          <AceCardTitle>Coletar métricas</AceCardTitle>
          <AceSwitch aria-label="Coletar métricas" checked={enabled}
            onCheckedChange={checked => update({ ...metricsOff, enabled: checked })} />
        </div>
        <AceCardDescription>
          A coleta começa ao salvar. O Ace mantém totais por até 90 dias, sem nomes nem conteúdo.
          Mensagens de bots, webhooks e tickets ficam de fora. Desativar interrompe a coleta e os envios.
        </AceCardDescription>
      </AceCardHeader>
      {enabled && <AceCardContent className="dash-stack dash-gap-3">
        <span className="dash-field-label">Retrospectiva automática</span>
        <AceSegmented aria-label="Retrospectiva automática" value={frequency} fill
          onValueChange={value => update({ enabled, frequency: value as MetricsConfig["frequency"],
            channelId: value === "off" ? "" : channelId })}>
          <AceSegmentedItem value="off">Sem envio</AceSegmentedItem>
          <AceSegmentedItem value="weekly">Semanal</AceSegmentedItem>
          <AceSegmentedItem value="monthly">Mensal</AceSegmentedItem>
        </AceSegmented>
        {frequency !== "off" && <>
          <p className="dash-hint">{frequency === "weekly"
            ? "Toda segunda às 9h, com os dados de segunda a domingo."
            : "Todo dia 1º às 9h, com os dados do mês anterior."} Horário de Brasília.</p>
          <span className="dash-field-label">Canal da retrospectiva</span>
          {ids.length ? <ResourceChoices label="Canal da retrospectiva" channels={channels} ids={ids}
            selected={[channelId]} toggle={id => update({ enabled, frequency, channelId: id === channelId ? "" : id })} />
            : <p className="dash-hint">Nenhum canal de texto disponível.</p>}
          <p className="dash-hint">Todos que veem o canal poderão ler o resumo, inclusive os totais de tickets e ações de moderação.</p>
          {report && saved.channelId === channelId && saved.frequency === frequency && <>
            {report.lastSent && <p className="dash-hint">Último envio em {stamp(report.lastSent)}.</p>}
            {report.failed && <p role="alert" className="dash-hint dash-hint-error">O envio falhou. Confira se o Ace pode enviar mensagens e embeds no canal.</p>}
            {report.next && <p className="dash-hint">{report.failed ? "Nova tentativa" : "Próximo envio"} em {stamp(report.next)}.</p>}
          </>}
        </>}
      </AceCardContent>}
    </AceCard>
    {isLive && <AceCard variant="outline" className="ace-card-pad-lg">
      <AceCardHeader>
        <AceCardTitle>Histórico</AceCardTitle>
        <AceCardDescription>Horário de Brasília. O período inclui hoje e considera apenas os eventos que o Ace recebeu.</AceCardDescription>
      </AceCardHeader>
      <AceCardContent className="dash-stack dash-gap-5">
        {!report && !error && <p role="status">Carregando histórico…</p>}
        {error && <p role="alert">Não foi possível atualizar o histórico. Tente novamente.</p>}
        {report && (Object.keys(report.days).length ? <HistoryChart report={report} />
          : <p className="dash-hint">{saved.enabled ? "Aguardando os primeiros eventos. Atualize em alguns segundos." : "Ative a coleta e salve para começar."}</p>)}
      </AceCardContent>
    </AceCard>}
  </div>;
}
