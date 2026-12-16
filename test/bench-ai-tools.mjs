// node --import tsx test/bench-ai-tools.mjs
import assert from 'node:assert/strict';
import { loadAiConfig } from '../src/ai/config.ts';
import { resetAiState } from '../src/ai/state.ts';
import { marketTool } from '../src/ai/tools/market.ts';
import { weatherTool } from '../src/ai/tools/weather.ts';
import { sportsTool } from '../src/ai/tools/sports.ts';
import { webSearchTool } from '../src/ai/tools/web.ts';

const config = loadAiConfig({ TAVILY_API_KEY: 'test-only' });
const fixtures = [
  [weatherTool, { location: 'Curitiba' }, data => data.current.temperatureC === 23],
  [marketTool, { symbol: 'USD' }, data => data.bid === 5.25],
  [sportsTool, { league: 'NBA' }, data => data.events.length === 0 && data.league === 'NBA'],
  [webSearchTool, { query: 'node 22 docs' }, data => data.results[0].title === 'Node.js'],
];

function respond(url) {
  switch (new URL(url).hostname) {
    case 'geocoding-api.open-meteo.com':
      return { results: [{ name: 'Curitiba', latitude: -25.43, longitude: -49.27 }] };
    case 'api.open-meteo.com':
      return { current: { temperature_2m: 23 } };
    case 'economia.awesomeapi.com.br':
      return { USDBRL: { bid: '5.25' } };
    case 'site.api.espn.com':
      return { events: [] };
    case 'api.tavily.com':
      return { results: [{ title: 'Node.js', url: 'https://nodejs.org/en/docs', content: 'Node.js 22 docs' }] };
    default:
      throw new Error('Unexpected provider');
  }
}

for (const concurrency of [3, 128]) {
  for (const [tool, args, valid] of fixtures) {
    const times = [];
    const counts = new Set();
    let calls = 0;
    const fetchImpl = async url => {
      calls++;
      return Response.json(respond(String(url)));
    };
    for (let i = 0; i < 9; i++) {
      resetAiState();
      calls = 0;
      const contexts = Array.from({ length: concurrency }, (_, n) => ({
        channelId: String(n), guildId: '100', userId: String(n), config, fetchImpl,
      }));
      const start = performance.now();
      const results = await Promise.all(contexts.map(ctx => tool.execute(args, ctx)));
      const elapsed = performance.now() - start;
      for (const result of results) {
        assert.equal(result.ok, true, result.error);
        assert.ok(valid(result.data));
      }
      assert.ok(calls > 0);
      counts.add(calls);
      if (i >= 2) times.push(elapsed);
    }
    assert.equal(counts.size, 1);
    times.sort((a, b) => a - b);
    console.log(tool.name, 'concurrency', concurrency, 'calls', calls, 'median ms', times[3].toFixed(3));
  }
}
