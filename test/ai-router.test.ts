import test from 'node:test';
import assert from 'node:assert/strict';
import { performance } from 'node:perf_hooks';
import { routeRequest } from '../src/ai/router.js';

test('roteia create_embed para pedidos de embed e cartao/card formatado', () => {
  const cases = [
    'cria um embed de boas-vindas',
    'faz um embed com as regras do servidor',
    'monta um embed bonito pro anuncio',
    'envie um cartão formatado com os avisos',
    'gera um card formatado sobre o evento',
  ];

  for (const prompt of cases) {
    const decision = routeRequest(prompt);
    assert.deepEqual(decision.tools, ['create_embed'], prompt);
    assert.equal(decision.profile, 'agent', prompt);
    assert.equal(decision.disableThinking, true, prompt);
    assert.ok(decision.reason.length > 0);
  }
});

test('roteia weather para clima, previsao, temperatura, chuva, graus e umidade', () => {
  const cases = [
    'como está o clima em Curitiba?',
    'tempo em São Paulo',
    'previsão do tempo pro Rio',
    'previsao pra amanha em BH',
    'qual a temperatura agora em Porto Alegre?',
    'vai chover em Recife?',
    'quantos graus está em São Paulo?',
    'como está a umidade em Brasília?',
  ];

  for (const prompt of cases) {
    const decision = routeRequest(prompt);
    assert.deepEqual(decision.tools, ['weather'], prompt);
    assert.equal(decision.profile, 'agent', prompt);
    assert.equal(decision.disableThinking, true, prompt);
  }
});

test('roteia market_quote para moedas, cripto, indices e tickers', () => {
  const cases = [
    'qual a cotação do dólar?',
    'quanto ta o dolar hoje?',
    'valor do euro agora',
    'preço do bitcoin e eth',
    'como está o BTC?',
    'como fechou o ibovespa na bolsa?',
    'taxa selic e bovespa',
    'nasdaq e s&p 500',
    'ações da bolsa em alta',
    'como está a ação da empresa?',
    'cotacao PETR4',
    'VALE3 subiu?',
    'ITUB4',
    'quanto vale AAPL e NVDA?',
    'MSFT',
    'USD/BRL',
    '^BVSP',
  ];

  for (const prompt of cases) {
    const decision = routeRequest(prompt);
    assert.deepEqual(decision.tools, ['market_quote'], prompt);
    assert.equal(decision.profile, 'agent', prompt);
    assert.equal(decision.disableThinking, true, prompt);
  }
});

test('roteia sports com backup de web_search para jogos, ligas e times', () => {
  const cases = [
    'qual o placar do jogo do Flamengo?',
    'tabela do brasileirão',
    'classificação do brasileirao',
    'próxima rodada da libertadores',
    'quem joga na champions league?',
    'jogos da premier league e la liga',
    'resultado dos Lakers na NBA',
    'tabela da NFL',
    'corrida de F1',
    'próximo GP de fórmula 1',
    'card do UFC no sábado',
    'quantos gols o Palmeiras fez?',
    'qual o próximo jogo do Corinthians?',
    'como foi o São Paulo?',
    'Vasco ganhou?',
    'Grêmio x Inter',
    'Botafogo, Cruzeiro e Atlético na rodada',
    'Real Madrid x Barcelona',
    'meu time joga que horas?',
  ];

  for (const prompt of cases) {
    const decision = routeRequest(prompt);
    assert.deepEqual(decision.tools, ['sports', 'web_search'], prompt);
    assert.equal(decision.profile, 'agent', prompt);
    assert.equal(decision.disableThinking, true, prompt);
  }
});

test('roteia calculate para expressoes matematicas, funcoes e conversoes', () => {
  const cases = [
    '2+2',
    'quanto é 15% de 300?',
    'quanto dá 8 * 7?',
    'sqrt(144)',
    'sen(30)',
    'log(100)',
    '2^10',
    'calcule a área de um círculo de raio 5',
    'calcula 1250 dividido por 5',
    'converta 100 km para milhas',
    'converter 30 celsius para fahrenheit',
    'converta 30 graus celsius para fahrenheit',
    '80 kg para lb',
  ];

  for (const prompt of cases) {
    const decision = routeRequest(prompt);
    assert.deepEqual(decision.tools, ['calculate'], prompt);
    assert.equal(decision.profile, 'agent', prompt);
    assert.equal(decision.disableThinking, true, prompt);
  }
});

test('roteia fetch_page para URLs http e https sem falsos positivos do slug', () => {
  const simple = routeRequest('resume essa página https://nodejs.org/en/about');
  assert.deepEqual(simple.tools, ['fetch_page']);
  assert.equal(simple.profile, 'agent');
  assert.equal(simple.disableThinking, true);

  const httpUrl = routeRequest('olha http://example.com/2026/11/19/flamengo-2+2');
  assert.deepEqual(httpUrl.tools, ['fetch_page']);
  assert.equal(httpUrl.profile, 'agent');
});

test('roteia web_search para buscas, noticias, recencia e fontes', () => {
  const cases = [
    'pesquise sobre fusão nuclear',
    'faz uma busca na web sobre WebGPU',
    'procure novidades de IA',
    'quais as últimas notícias de tecnologia?',
    'ultimas noticias do dia',
    'o que aconteceu hoje no mundo?',
    'quem é o CEO atual da OpenAI?',
    'o que está em alta atualmente em Rust?',
    'principais eventos de 2026',
    'quem ganhou o Oscar?',
    'quando lança GTA 6?',
    'me responda com fontes sobre energia solar',
    'qual a fonte dessa estatística?',
    'qual o preço de um teclado mecânico?',
    'qual foi o lançamento mais recente da Apple?',
    'qual o novo jogo da Nintendo?',
  ];

  for (const prompt of cases) {
    const decision = routeRequest(prompt);
    assert.deepEqual(decision.tools, ['web_search'], prompt);
    assert.equal(decision.profile, 'agent', prompt);
    assert.equal(decision.disableThinking, true, prompt);
  }
});

test('combina multiplas ferramentas no subconjunto minimo', () => {
  const weatherAndMarket = routeRequest('como está o clima em São Paulo e o dólar hoje?');
  assert.deepEqual(weatherAndMarket.tools, ['weather', 'market_quote']);
  assert.equal(weatherAndMarket.profile, 'agent');
  assert.equal(weatherAndMarket.disableThinking, true);

  const urlAndEmbed = routeRequest('leia https://example.com/guia e monta um embed com o resumo');
  assert.deepEqual(urlAndEmbed.tools, ['fetch_page', 'create_embed']);
  assert.equal(urlAndEmbed.profile, 'agent');

  const calcAndMarket = routeRequest('quanto é 15% de 300 e qual o dólar?');
  assert.deepEqual(calcAndMarket.tools, ['market_quote', 'calculate']);
  assert.equal(calcAndMarket.profile, 'agent');

  const urlAndSearch = routeRequest('leia https://example.com e pesquise fontes complementares');
  assert.deepEqual(urlAndSearch.tools, ['fetch_page', 'web_search']);
  assert.equal(urlAndSearch.profile, 'agent');

  const weatherChart = routeRequest('como tá o clima em SP e Curitiba? gera um gráfico comparando');
  assert.deepEqual(weatherChart.tools, ['weather', 'render_canvas']);
  assert.equal(weatherChart.profile, 'agent');
});

test('roteia render_canvas para gráficos, diagramas, fluxogramas, plotagem, logos, bandeiras e pedidos visuais', () => {
  const cases = [
    'faz um gráfico de barras comparando Node, Deno e Bun',
    'gera um diagrama de fluxo de autenticação JWT',
    'desenha um fluxograma de CI/CD',
    'plota a função sin(x) de -6 a 6',
    'plote a parábola x ao quadrado',
    'cria uma imagem png com um dashboard de status',
    'gera um mapa mental sobre redes de computadores',
    'faz um infográfico em imagem com esses dados',
    'cria um logo minimalista pro meu servidor',
    'faz a bandeira do Brasil',
    'gera uma pixel art de um gato',
    'cria um avatar cyberpunk',
    'faz um meme sobre deploy sexta-feira',
    'monta um esquema de como funciona DNS',
    'gera uma tabela visual comparando os planos',
    'monta um card visual de perfil gamer',
    'faz um desenho de um foguete espacial',
    'mostra visualmente o ciclo de vida HTTP',
  ];

  for (const prompt of cases) {
    const decision = routeRequest(prompt);
    assert.ok(decision.tools.includes('render_canvas'), prompt);
    assert.equal(decision.profile, 'agent', prompt);
  }

  // card visual deve rotear exclusivamente para render_canvas (sem colidir com create_embed)
  const cardVisual = routeRequest('monta um card visual de perfil gamer');
  assert.deepEqual(cardVisual.tools, ['render_canvas']);
});

test('roteia saudacoes e perguntas muito curtas para ultra_fast sem tools', () => {
  const cases = [
    'oi',
    'olá ace, tudo bem?',
    'bom dia!',
    'valeu!',
    'oi, sou novo aqui',
    'qual a capital da França?',
  ];

  for (const prompt of cases) {
    const decision = routeRequest(prompt);
    assert.deepEqual(decision.tools, [], prompt);
    assert.equal(decision.profile, 'ultra_fast', prompt);
    assert.equal(decision.disableThinking, true, prompt);
  }
});

test('roteia conversa normal e mensagens curtas com referencia para fast sem tools', () => {
  const normal = routeRequest(
    'Me dá três dicas práticas para manter consistência estudando programação durante a semana.',
  );
  assert.deepEqual(normal.tools, []);
  assert.equal(normal.profile, 'fast');
  assert.equal(normal.disableThinking, true);

  const shortExplanation = routeRequest('me explica closures em JavaScript');
  assert.deepEqual(shortExplanation.tools, []);
  assert.equal(shortExplanation.profile, 'fast');
  assert.equal(shortExplanation.disableThinking, true);

  const withRef = routeRequest('o que acha disso?', { hasReferencedMessage: true });
  assert.deepEqual(withRef.tools, []);
  assert.equal(withRef.profile, 'fast');
  assert.equal(withRef.disableThinking, true);
});

test('roteia pedidos complexos sem ferramenta para deep com thinking ativo', () => {
  const byKeyword = [
    'me dê um passo a passo detalhado para migrar um monolito',
    'qual a melhor arquitetura para um bot distribuído?',
    'explique em detalhes como funciona o garbage collector do V8',
  ];

  for (const prompt of byKeyword) {
    const decision = routeRequest(prompt);
    assert.deepEqual(decision.tools, [], prompt);
    assert.equal(decision.profile, 'deep', prompt);
    assert.equal(decision.disableThinking, false, prompt);
  }

  const longPrompt =
    'Preciso estruturar um serviço em TypeScript que processe filas de eventos com retry exponencial, ' +
    'dead-letter queue, idempotência por chave de requisição, métricas estruturadas em JSON e shutdown ' +
    'gracioso sem perder mensagens em andamento durante deploys contínuos em produção.';
  assert.ok(longPrompt.length > 260);
  const longDecision = routeRequest(longPrompt);
  assert.deepEqual(longDecision.tools, []);
  assert.equal(longDecision.profile, 'deep');
  assert.equal(longDecision.disableThinking, false);
});

test('roteia pesquisa profunda com ferramentas para deep com thinking ativo', () => {
  const compareSearch = routeRequest('pesquise e compare os planos de nuvem da AWS, GCP e Azure');
  assert.deepEqual(compareSearch.tools, ['web_search']);
  assert.equal(compareSearch.profile, 'deep');
  assert.equal(compareSearch.disableThinking, false);

  const detailedMarket = routeRequest('analise detalhadamente a cotação da PETR4 e do dólar');
  assert.deepEqual(detailedMarket.tools, ['market_quote']);
  assert.equal(detailedMarket.profile, 'deep');
  assert.equal(detailedMarket.disableThinking, false);

  const report = routeRequest('faça um relatório com fontes sobre energia eólica');
  assert.deepEqual(report.tools, ['web_search']);
  assert.equal(report.profile, 'deep');
  assert.equal(report.disableThinking, false);

  const fullResearch = routeRequest('faça uma pesquisa completa sobre bancos de dados vetoriais');
  assert.deepEqual(fullResearch.tools, ['web_search']);
  assert.equal(fullResearch.profile, 'deep');
  assert.equal(fullResearch.disableThinking, false);

  const longWebSearch =
    'Pesquise informações consolidadas sobre a adoção de TypeScript em projetos backend de grande escala, ' +
    'incluindo os principais desafios de compilação, uso de Node nativo com ESM, ferramentas de build mais usadas ' +
    'pelas equipes de engenharia, impacto no tempo de CI e boas práticas recomendadas para monorepos com dezenas ' +
    'de pacotes internos e testes automatizados.';
  assert.ok(longWebSearch.length > 350);
  const longSearchDecision = routeRequest(longWebSearch);
  assert.deepEqual(longSearchDecision.tools, ['web_search']);
  assert.equal(longSearchDecision.profile, 'deep');
  assert.equal(longSearchDecision.disableThinking, false);
});

test('evita falsos positivos comuns em termos ambiguos', () => {
  const html5 = routeRequest('o que mudou no HTML5 e HTTP3?');
  assert.deepEqual(html5.tools, []);

  const bancoInter = routeRequest('como funciona o atendimento do banco Inter?');
  assert.deepEqual(bancoInter.tools, []);

  const timeComplexity = routeRequest('what is the time complexity of merge sort?');
  assert.deepEqual(timeComplexity.tools, []);

  const sourceCode = routeRequest('o que é código fonte aberto?');
  assert.deepEqual(sourceCode.tools, []);

  const dateText = routeRequest('o evento foi em 19/11/2024 e funciona 24/7');
  assert.deepEqual(dateText.tools, []);

  const whatDayToday = routeRequest('que dia é hoje?');
  assert.deepEqual(whatDayToday.tools, []);

  // Falsos positivos visuais comuns em português e código
  const nonVisualCases = [
    'fala logo o resultado',
    'penso, logo existo',
    'deixa tudo no esquema aí',
    'qual o melhor esquema de validação em TypeScript?',
    'o filme avatar é bom?',
    'esse meme é muito engraçado',
    'qual o plot twist desse filme?',
    'qual desenho animado você recomenda?',
    'me mostra uma árvore binária de busca',
  ];
  for (const prompt of nonVisualCases) {
    assert.deepEqual(routeRequest(prompt).tools, [], prompt);
  }
});

test('mantem latencia media sub-milissegundo por roteamento', () => {
  const samples = [
    'oi',
    'como está o clima em São Paulo e o dólar hoje?',
    'qual o placar do jogo do Flamengo?',
    'quanto é 15% de 300?',
    'resume https://example.com/docs e monta um embed',
    'pesquise e compare frameworks web modernos com fontes',
    'me explica closures em JavaScript',
    'qual a melhor arquitetura para um sistema distribuído?',
  ];

  // Warm-up
  for (const s of samples) {
    routeRequest(s);
  }

  const iterations = 1000;
  const start = performance.now();
  for (let i = 0; i < iterations; i += 1) {
    routeRequest(samples[i % samples.length]!);
  }
  const elapsedMs = performance.now() - start;
  const avgMs = elapsedMs / iterations;

  assert.ok(avgMs < 1, `latencia media esperada < 1ms, obtida ${avgMs.toFixed(4)}ms`);
});
