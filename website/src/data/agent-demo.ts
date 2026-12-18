export type AiDemoScenario = {
  readonly id: string;
  readonly title: string;
  readonly prompt: string;
  readonly reply: string;
  readonly followUps: readonly string[];
};

export const AI_DEMO_SCENARIOS: readonly AiDemoScenario[] = [
  {
    id: "canvas",
    title: "Gráficos em imagem",
    prompt: "@Ace faz um gráfico comparando os jogos mais votados da semana",
    reply:
      "pronto, mandei a imagem aqui no canal! se quiser trocar as cores ou adicionar outro jogo, é só avisar.",
    followUps: [
      "Como está o clima em Curitiba agora?",
      "Quanto está o dólar hoje?",
      "Resume as principais regras do vôlei",
    ],
  },
  {
    id: "weather",
    title: "Previsão do tempo",
    prompt: "@Ace como está o clima em Curitiba agora?",
    reply:
      "em Curitiba agora faz 19 graus com céu parcialmente nublado, vento fraco e máxima prevista de 23 graus para a tarde. chance baixa de chuva até a noite.",
    followUps: [
      "Faz um gráfico com os jogos mais votados",
      "Quanto está o dólar hoje?",
      "Resume as principais regras do vôlei",
    ],
  },
  {
    id: "market",
    title: "Cotações do dia",
    prompt: "@Ace quanto está o dólar hoje?",
    reply:
      "achei a cotação do dólar comercial atualizada na hora, junto com a variação do dia e o link de referência logo abaixo.",
    followUps: [
      "Faz um gráfico com os jogos mais votados",
      "Como está o clima em Curitiba agora?",
      "Resume as principais regras do vôlei",
    ],
  },
  {
    id: "deep",
    title: "Pesquisas e resumos",
    prompt: "@Ace resume as principais regras do vôlei de quadra",
    reply:
      "montei um resumo direto com a pontuação dos sets, o rodízio em quadra e o limite de toques, deixando os links das fontes se quiser se aprofundar.",
    followUps: [
      "Faz um gráfico com os jogos mais votados",
      "Como está o clima em Curitiba agora?",
      "Quanto está o dólar hoje?",
    ],
  },
];
