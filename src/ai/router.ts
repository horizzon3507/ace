import type { AiToolName, RouteDecision } from './types.js';

export type RouteOptions = {
  readonly hasReferencedMessage?: boolean;
};

const DIACRITICS_RE = /[\u0300-\u036f]/g;
const URL_RE = /\bhttps?:\/\/[a-z0-9.-]+[^\s<>]*/i;
const URL_GLOBAL_RE = /\bhttps?:\/\/[a-z0-9.-]+[^\s<>]*/gi;
const FULL_DATE_RE = /\b(?:\d{4}-\d{1,2}-\d{1,2}|(?:0?[1-9]|[12]\d|3[01])\/(?:0?[1-9]|1[0-2])\/\d{2,4}|24\/7)\b/g;

// --- Tool detection regexes (pre-compiled, deterministic, 0ms) ---

const CREATE_EMBED_RE =
  /\b(?:embeds?|(?:cartao|card)\s+(?:formatado|rico)|(?:cria|criar|crie|faz|faca|fazer|monta|montar|monte)\s+(?:um\s+)?(?:embed|cartao\s+formatado|card\s+formatado))\b/;

const RENDER_CANVAS_RE =
  /\b(?:graficos?|charts?|histogramas?|fluxogramas?|flowcharts?|diagramas?|mapas?\s+menta(?:l|is)|mindmaps?|organogramas?|infograficos?|esquema\s+visual|tabela\s+visual|(?:card|cartao)\s+visual|pixel[\s-]*art|logotipos?|mostr(?:a|e|ar)\s+visualmente|exib(?:a|e|ir)\s+visualmente|ilustr(?:a|e|ar|acao)|linha\s+do\s+tempo|timeline|venn|canvas|plot(?:a|e|ar|agem)|desenh(?:a|e|ar|os?)(?!\s+animad[oa]s?)|dashboards?|banners?|posters?|(?:gera|gerar|gere|cria|criar|crie|faz|faca|fazer|monta|montar|monte|renderiz(?:a|e|ar))\s+(?:(?:uma?|[ao])\s+)?(?:imagem|png|grafico|diagrama|fluxograma|tabela\s+visual|(?:card|cartao)\s+visual|arte|ilustracao|logo(?:tipo)?|bandeira|avatar|icone|meme|esquema|cartaz|mockup|wireframe|badge|selo|figurinha|sticker)|(?:em|como|com)\s+(?:uma?\s+)?(?:imagem|png|esquema)|(?:uma?|o)\s+logo\s+(?:d[eoa]s?|para|pra|pro)|grafico\s+de\s+(?:barra|barras|linha|linhas|pizza|rosca|donut|radar|dispersao|area))\b/;

const WEATHER_RE =
  /\b(?:clima|weather|forecast|tempo\s+(?:em|na|no)|como\s+(?:esta|ta)\s+o\s+tempo|previsao|temperatura|chuva|chovendo|chover|vai\s+chover|garoa|temporal|umidade|sensacao\s+termica|neve|nevando)\b/;
const WEATHER_DEGREES_RE = /\bgraus\b/;
const TEMP_UNIT_CONVERSION_RE =
  /\bgraus\s+(?:celsius|fahrenheit|kelvin)\s+(?:para|pra|em|to|in)\s+(?:graus\s+)?(?:celsius|fahrenheit|kelvin)\b/;

const MARKET_KEYWORD_RE =
  /\b(?:dolar(?:es)?|euros?|bitcoin|btc|ethereum|eth|cripto|criptomoedas?|cotacao|cotacoes|acao|acoes|bolsa|ibovespa|ibov|bovespa|selic|nasdaq|s&p(?:\s*500)?|dow\s+jones|nyse|cambio|taxa\s+de\s+cambio)\b/;
const MARKET_B3_TICKER_RAW_RE =
  /\b(?!(?:HTML5|HTTP3|IMAP4|MPEG4|RAID5|RAID6)\b)[A-Z]{4}(?:[3-6]|11|3[2-5]|39)\b/;
const MARKET_B3_KNOWN_RE =
  /\b(?:petr[34]|vale3|itub4|bbdc[34]|bbas3|wege3|mglu3|abev3|b3sa3|suzb3|rent3|elet[36]|mxrf11|hglg11|xplg11|knri11|ivvb11|bova11)\b/;
const MARKET_US_TICKER_RAW_RE =
  /\b(?:AAPL|NVDA|MSFT|GOOGL|GOOG|AMZN|TSLA|NFLX|META|PLTR|MELI|BABA|AVGO|QQQ|VOO|SPY|BRK\.[AB])\b/;
const MARKET_US_KNOWN_RE = /\b(?:aapl|nvda|msft|googl|amzn|tsla|nflx)\b/;
const MARKET_PAIR_RE =
  /\b(?:usd|eur|gbp|jpy|chf|cad|aud|cny|ars|btc|eth|sol)[/-](?:brl|usd|eur|gbp|usdt)\b/;
const MARKET_INDEX_OR_CASHTAG_RAW_RE = /(?:^|[\s(,;:])(?:\^[A-Z]{2,8}|\$[A-Z]{2,6})\b/;

const SPORTS_CORE_RE =
  /\b(?:jogos?\s+(?:dos?|da\s+(?:selecao|serie|copa|rodada|final|semifinal|temporada))\b(?!\s+(?:ano|bicho|pc|ps[45]|xbox|switch|steam|mario|zelda|pokemon|nintendo|sony|rockstar)\b)|proximo\s+jogo|ultimo\s+jogo|quando\s+(?:o\s+\w+\s+)?joga|joga\s+(?:hoje|amanha)|placar(?:es)?|campeonatos?|brasileirao|serie\s+[ab]|libertadores|sul-?americana|champions(?:\s+league)?|europa\s+league|premier\s+league|la\s+liga|bundesliga|ligue\s+1|copa\s+do\s+(?:brasil|mundo)|copa\s+america|paulistao|nba|nfl|nhl|mlb|f1|formula\s+1|motogp|ufc|gols?|artilheir[oa]|escalacao|rodada|classificacao|tabela\s+(?:do|da|de)|rebaixamento|futebol|basquete|volei|flamengo|palmeiras|corinthians|vasco|gremio|internacional|botafogo|cruzeiro|atletico|fluminense|athletico|bragantino|real\s+madrid|manchester\s+(?:united|city)|liverpool|arsenal|chelsea|tottenham|juventus|bayern|borussia|psg|benfica|boca\s+juniors|river\s+plate|lakers|celtics|warriors|bulls|knicks|chiefs|verstappen|hamilton|leclerc|spfc)\b/;
const SPORTS_INTER_RE = /\binter\b/;
const BANCO_INTER_RE = /\bbanco\s+inter\b/;
const SPORTS_TIME_RE = /\btimes?\b/;
const NON_SPORTS_TIME_RE =
  /\b(?:what|in|on|at|real|one|every|compile|run|this|that|the|long|first|last|next|part|some|any|no|all|same|much|more|less|take|takes|spend|waste)\s+time\b|\btime\s+(?:complexity|zone|out|stamp|line|frame|span|to|is|it|for|in|of|at)\b/;
const SPORTS_CITY_CLUB_RE = /\b(?:sao\s+paulo|barcelona)\b/;
const CITY_PREPOSITION_RE = /\b(?:em|na|no|para|pra|de)\s+(?:sao\s+paulo|barcelona)\b/;
const SPORTS_CONTEXT_HINT_RE =
  /\b(?:fc|joga|jogou|jogando|jogo|ganhou|perdeu|empatou|venceu|resultado|placar|campeonato|contra|vs\.?|x\s+[a-z])\b/;

const CALC_ARITHMETIC_RE = /(?:^|[^\w.])\d+(?:[.,]\d+)?\s*[+\-*×÷/^]\s*\d+(?:[.,]\d+)?/;
const CALC_FACTORIAL_RE = /^\s*\d+!\s*[?.]*\s*$/;
const CALC_PERCENT_RE = /\b\d+(?:[.,]\d+)?\s*(?:%|por\s*cento)\s*(?:de|of)\s+\d+/;
const CALC_FUNC_RE =
  /\b(?:sqrt|cbrt|abs|sin|sen|cos|tan|tg|log|log10|log2|ln|exp|pow|round|floor|ceil)\s*\(|\braiz\s+(?:quadrada|cubica)\s+de\s+\d+|\)\s*\^\s*\d+/;
const CALC_PHRASE_RE =
  /\b(?:calcule|calcula|calcular|quanto\s+(?:e|da)\s+(?:\d|\(|raiz|sen|cos|tan|log|sqrt|(?:um|dois|tres|quatro|cinco|seis|sete|oito|nove|dez|cem|mil)\s+(?:mais|menos|vezes|dividido)))\b/;
const CALC_CONVERT_VERB_RE =
  /\b(?:converta|converte|converter)\s+(?:[\d.,]+|(?:km|quilometros?|metros?|cm|mm|milhas?|pes|polegadas?|celsius|fahrenheit|kelvin|kg|quilos?|gramas?|lbs?|libras?|litros?|ml|gb|mb|kb|tb)\b)/;
const CALC_UNIT_PAIR_RE =
  /\b(?:km|quilometros?|metros?|cm|centimetros?|mm|milimetros?|milhas?|pes|polegadas?|jardas?|celsius|fahrenheit|kelvin|kg|quilos?|quilogramas?|gramas?|mg|lbs?|libras?|oncas?|litros?|ml|galoes?|km\/h|mph|gb|mb|kb|tb)\s+(?:para|pra|em|to|in)\s+(?:km|quilometros?|metros?|cm|centimetros?|mm|milimetros?|milhas?|pes|polegadas?|jardas?|celsius|fahrenheit|kelvin|kg|quilos?|quilogramas?|gramas?|mg|lbs?|libras?|oncas?|litros?|ml|galoes?|km\/h|mph|gb|mb|kb|tb)\b/;
const CALC_SHORT_UNIT_PAIR_RE =
  /\b\d+(?:[.,]\d+)?\s*(?:°?[cfk]|m|ft|in|yd|mi|g|l|oz)\s+(?:para|pra|em|to|in)\s+(?:°?[cfk]|m|ft|in|yd|mi|g|l|oz|km|cm|mm|kg|lbs?|celsius|fahrenheit|kelvin|metros?|milhas?|pes|polegadas?|libras?|litros?)\b/;

const WEB_SEARCH_STRONG_RE =
  /\b(?:pesquise|pesquisa|pesquisar|busca\s+na\s+web|busque|procure|procurar|noticias?|ultimas\s+noticias|quem\s+ganhou|quem\s+venceu|quando\s+lanca|lancamentos?|com\s+fontes?|atualmente|recente|recentemente|202[6-9])\b/;
const WEB_SEARCH_SOURCE_RE = /\bfontes?\b/;
const NON_SEARCH_SOURCE_RE =
  /\b(?:codigo[\s-]fonte|fonte\s+(?:de\s+alimentacao|atx|css|serif|sans|mono|aberto|externa|pc)|tamanho\s+da\s+fonte|tipo\s+de\s+fonte|fonte\s+no\s+css)\b/;
const WEB_SEARCH_CONTEXTUAL_RE =
  /\b(?:hoje|atual|atuais|preco\s+(?:de|do|da)|quanto\s+custa)\b/;
const CASUAL_TODAY_RE =
  /^(?:oi+|ola+|e\s*ai|eai|salve|fala|bom\s+dia|boa\s+tarde|boa\s+noite|tudo\s+(?:bem|certo|bom)|como\s+(?:voce|vc|tu)\s+(?:esta|ta)|blz)\b.*\b(?:hoje|novo)\b[?!.\s]*$/;
const DATE_TIME_NOW_RE =
  /^(?:que\s+(?:dia|data|horas?)|qual\s+(?:e\s+)?(?:o\s+dia|a\s+data|o\s+horario))\b.*\b(?:hoje|agora)\b[?!.\s]*$/;
const WEB_SEARCH_NOVO_RE = /\bnov[oa]s?\b/;
const NON_SEARCH_NOVO_RE = /\b(?:sou\s+novo|novo\s+(?:aqui|por\s+aqui|embed)|de\s+novo)\b/;

// --- Profile classification regexes ---

const DEEP_TOOL_RE =
  /\b(?:compare|comparar|comparacao|comparativo|analis[ae]r?\s+(?:detalhadamente|profundamente|a\s+fundo)|analise\s+(?:detalhada|profunda|completa|comparativa)|pesquisa\s+(?:completa|aprofundada|detalhada|profunda)|relatorio)\b/;

const DEEP_NO_TOOL_RE =
  /\b(?:passo\s+a\s+passo\s+detalhado|arquitetura|(?:explique|explica|explicar|analise|analisa|analisar|descreva|detalhe)\s+(?:em\s+detalhes|detalhadamente|profundamente|a\s+fundo)|analise\s+(?:profunda|detalhada|tecnica)|explicacao\s+(?:detalhada|extensa|completa)|comparacao\s+tecnica|guia\s+completo|trade-?offs?|design\s+patterns?|padroes\s+de\s+projeto|codigo\s+completo)\b/;

const LONG_EXPLANATION_RE =
  /\b(?:explique|explica|explicar|como\s+funciona|por\s+que|porque|diferenca\s+entre|compare|comparar|resuma|resumo|reescreva|traduza|escreva|implemente|refatore|debugue|corrija|otimize|analise|tutorial|me\s+ensina|ensine|codigo|script|funcao|classe|algoritmo|regex|sql|query)\b/;

const ULTRA_FAST_MAX_CHARS = 60;
const DEEP_NO_TOOL_MIN_CHARS = 260;
const DEEP_WEB_SEARCH_MIN_CHARS = 350;

function normalizeText(input: string): string {
  return input.normalize('NFD').replace(DIACRITICS_RE, '').toLowerCase();
}

function detectWeather(normalized: string): boolean {
  if (WEATHER_RE.test(normalized)) {
    return true;
  }
  return WEATHER_DEGREES_RE.test(normalized) && !TEMP_UNIT_CONVERSION_RE.test(normalized);
}

function detectMarketQuote(raw: string, normalized: string): boolean {
  return (
    MARKET_KEYWORD_RE.test(normalized) ||
    MARKET_B3_TICKER_RAW_RE.test(raw) ||
    MARKET_B3_KNOWN_RE.test(normalized) ||
    MARKET_US_TICKER_RAW_RE.test(raw) ||
    MARKET_US_KNOWN_RE.test(normalized) ||
    MARKET_PAIR_RE.test(normalized) ||
    MARKET_INDEX_OR_CASHTAG_RAW_RE.test(raw)
  );
}

function detectSports(normalized: string, hasWeather: boolean): boolean {
  if (SPORTS_CORE_RE.test(normalized)) {
    return true;
  }
  if (SPORTS_INTER_RE.test(normalized) && !BANCO_INTER_RE.test(normalized)) {
    return true;
  }
  if (SPORTS_TIME_RE.test(normalized) && !NON_SPORTS_TIME_RE.test(normalized)) {
    return true;
  }
  if (SPORTS_CITY_CLUB_RE.test(normalized)) {
    if (SPORTS_CONTEXT_HINT_RE.test(normalized)) {
      return true;
    }
    if (!hasWeather && !CITY_PREPOSITION_RE.test(normalized)) {
      return true;
    }
  }
  return false;
}

function detectCalculate(normalizedNoUrls: string): boolean {
  if (
    CALC_FACTORIAL_RE.test(normalizedNoUrls) ||
    CALC_PERCENT_RE.test(normalizedNoUrls) ||
    CALC_FUNC_RE.test(normalizedNoUrls) ||
    CALC_PHRASE_RE.test(normalizedNoUrls) ||
    CALC_CONVERT_VERB_RE.test(normalizedNoUrls) ||
    CALC_UNIT_PAIR_RE.test(normalizedNoUrls) ||
    CALC_SHORT_UNIT_PAIR_RE.test(normalizedNoUrls)
  ) {
    return true;
  }
  const withoutDates = normalizedNoUrls.replace(FULL_DATE_RE, ' ');
  return CALC_ARITHMETIC_RE.test(withoutDates);
}

function detectWebSearch(
  normalizedNoUrls: string,
  hasSpecializedTool: boolean,
  hasSports: boolean,
): boolean {
  if (hasSports) {
    return true;
  }
  if (WEB_SEARCH_STRONG_RE.test(normalizedNoUrls)) {
    return true;
  }
  if (WEB_SEARCH_SOURCE_RE.test(normalizedNoUrls) && !NON_SEARCH_SOURCE_RE.test(normalizedNoUrls)) {
    return true;
  }
  if (!hasSpecializedTool && !CASUAL_TODAY_RE.test(normalizedNoUrls) && !DATE_TIME_NOW_RE.test(normalizedNoUrls)) {
    if (WEB_SEARCH_CONTEXTUAL_RE.test(normalizedNoUrls)) {
      return true;
    }
    if (WEB_SEARCH_NOVO_RE.test(normalizedNoUrls) && !NON_SEARCH_NOVO_RE.test(normalizedNoUrls)) {
      return true;
    }
  }
  return false;
}

export function routeRequest(prompt: string, options?: RouteOptions): RouteDecision {
  const trimmed = prompt.trim();
  const hasUrl = URL_RE.test(trimmed);
  const rawNoUrls = hasUrl ? trimmed.replace(URL_GLOBAL_RE, ' ') : trimmed;
  const normalizedNoUrls = normalizeText(rawNoUrls);

  const hasWeather = detectWeather(normalizedNoUrls);
  const hasMarketQuote = detectMarketQuote(rawNoUrls, normalizedNoUrls);
  const hasSports = detectSports(normalizedNoUrls, hasWeather);
  const hasCalculate = detectCalculate(normalizedNoUrls);
  const hasCreateEmbed = CREATE_EMBED_RE.test(normalizedNoUrls);
  const hasRenderCanvas = RENDER_CANVAS_RE.test(normalizedNoUrls);

  const hasSpecializedTool =
    hasWeather || hasMarketQuote || hasCalculate || hasCreateEmbed || hasRenderCanvas || hasUrl;
  const hasWebSearch = detectWebSearch(normalizedNoUrls, hasSpecializedTool, hasSports);

  const tools: AiToolName[] = [];
  if (hasWeather) tools.push('weather');
  if (hasMarketQuote) tools.push('market_quote');
  if (hasSports) tools.push('sports');
  if (hasCalculate) tools.push('calculate');
  if (hasUrl) tools.push('fetch_page');
  if (hasWebSearch) tools.push('web_search');
  if (hasCreateEmbed) tools.push('create_embed');
  if (hasRenderCanvas) tools.push('render_canvas');

  if (tools.length > 0) {
    const isDeepResearch =
      DEEP_TOOL_RE.test(normalizedNoUrls) ||
      (hasWebSearch && trimmed.length > DEEP_WEB_SEARCH_MIN_CHARS);

    if (isDeepResearch) {
      return {
        profile: 'deep',
        tools,
        disableThinking: false,
        reason: `deep_tools:${tools.join(',')}`,
      };
    }

    return {
      profile: 'agent',
      tools,
      disableThinking: true,
      reason: `tools:${tools.join(',')}`,
    };
  }

  if (trimmed.length > DEEP_NO_TOOL_MIN_CHARS || DEEP_NO_TOOL_RE.test(normalizedNoUrls)) {
    return {
      profile: 'deep',
      tools,
      disableThinking: false,
      reason: 'deep_prompt',
    };
  }

  const isUltraFast =
    trimmed.length <= ULTRA_FAST_MAX_CHARS &&
    !options?.hasReferencedMessage &&
    !trimmed.includes('\n') &&
    !trimmed.includes('```') &&
    !LONG_EXPLANATION_RE.test(normalizedNoUrls);

  if (isUltraFast) {
    return {
      profile: 'ultra_fast',
      tools,
      disableThinking: true,
      reason: 'ultra_fast_short',
    };
  }

  return {
    profile: 'fast',
    tools,
    disableThinking: true,
    reason: 'fast_general',
  };
}
