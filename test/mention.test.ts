import test from 'node:test';
import assert from 'node:assert/strict';
import { isBareMention, mentionMessage, stripMention, unknownCommandMessage } from '../src/mention.js';

const self = '1565400101596172288';

test('menção pura monta o texto sem embed', () => {
  const text = mentionMessage('a.');
  assert.equal(text, '<:emotionhappyfill:1566571242956263425> Heey! Me chamo **Ace**. Sou uma aplicação **multifuncional** para o Fluxer. Saiba mais usando `a.ajuda` e [abra o dashboard](https://tryace.site/#/dashboard) para me adicionar ao servidor.');
});

test('comando inexistente avisa e aponta a ajuda', () => {
  const text = unknownCommandMessage('a.nope', 'a.', ['ping', 'hello', 'ajuda']);
  assert.equal(text, '<:emotionunhappyfill:1566571242956263424> Infelizmente, eu **não consegui encontrar nenhum comando** com este nome.\n-# ╰ Psst, você pode usar `a.ajuda` para ver meus comandos...');
  assert.equal(unknownCommandMessage('a.ajuda', 'a.', ['ajuda']), undefined);
  assert.equal(unknownCommandMessage('a.Ping', 'a.', ['ping']), undefined);
  assert.equal(unknownCommandMessage('a.', 'a.', ['ping']), undefined);
  assert.equal(unknownCommandMessage('oi', 'a.', ['ping']), undefined);
});

test('só a menção ao Ace dispara', () => {
  assert.equal(isBareMention(`<@${self}>`, self, true), true);
  assert.equal(isBareMention(`<@!${self}>  `, self, true), true);
  assert.equal(isBareMention(`<@${self}> a.ping`, self, true), false);
  assert.equal(isBareMention('oi', self, false), false);
});


test('cacheia regex de mencao por selfId e ignora prefixo seguido apenas de espacos', () => {
  assert.equal(isBareMention('<@111>   <@!111>', '111', true), true);
  assert.equal(isBareMention('<@222>', '222', true), true);
  assert.equal(isBareMention('<@222> texto', '222', true), false);
  assert.equal(unknownCommandMessage('a.   ', 'a.', ['ping']), undefined);
  assert.equal(unknownCommandMessage('a.', 'a.', ['ping']), undefined);
  assert.equal(stripMention(`<@${self}> qual o clima?`, self), 'qual o clima?');
  assert.equal(stripMention(`<@!${self}>   `, self), '');
});

test('regex de menção escapa caracteres especiais do selfId sem casar IDs parecidos', () => {
  assert.equal(stripMention('<@a.b> qual o clima?', 'a.b'), 'qual o clima?');
  assert.equal(stripMention('<@aXb> qual o clima?', 'a.b'), '<@aXb> qual o clima?');
});

test('sistemas e aliases antigos apontam ao dashboard com prefixo personalizado', () => {
  for (const name of ['agente', 'rr', 'reactionrole', 'ticket', 'convite', 'autorole', 'logs', 'audit']) {
    const reply = unknownCommandMessage(`!${name} off`, '!', ['ping']);
    assert.match(reply ?? '', /apenas no .*dashboard/);
    assert.doesNotMatch(reply ?? '', /oauth2/);
  }
});
