# Tipografia

## Famílias

A Geist acompanha a skill em `assets/fonts/` (e o projeto em `assets/fonts/`). Use os arquivos incluídos; não substitua por outra fonte.

| Função | Família | Pesos | Arquivo |
|---|---|---|---|
| Principal | **Geist Variable** | 100–900 (uso: 400, 500, 600, 700) | `assets/fonts/geist-latin.woff2` |
| Monoespaçada | **Geist Mono Variable** | 100–900 (uso: 400, 500) | `assets/fonts/geist-mono-latin.woff2` |
| Serifada de apoio | **Geist Serif** | 400–600 | `assets/fonts/geist-serif.woff2` |

```css
@font-face {
  font-family: "Geist Variable";
  font-style: normal;
  font-weight: 100 900;
  src: url("assets/fonts/geist-latin.woff2") format("woff2-variations");
}
@font-face {
  font-family: "Geist Mono Variable";
  font-style: normal;
  font-weight: 100 900;
  src: url("assets/fonts/geist-mono-latin.woff2") format("woff2-variations");
}
@font-face {
  font-family: "Geist Serif";
  font-style: normal;
  font-weight: 400 600;
  src: url("assets/fonts/geist-serif.woff2") format("woff2-variations");
}

--font-sans: "Geist Variable", sans-serif;
--font-serif: "Geist Serif", serif;
--font-mono: "Geist Mono Variable", monospace;
```

Licenças: `assets/fonts/LICENSE-Geist.txt` e `assets/fonts/LICENSE-Geist-Serif.txt` (SIL Open Font License 1.1). O site carrega Geist e Geist Mono via `@fontsource-variable/geist` em `website/src/brand/fonts.css`; Geist Serif fica disponível nos assets das skills para peças editoriais.

Dentro do Fluxer, o texto das mensagens usa a fonte da própria plataforma. A Geist vale para peças gráficas: banners, imagens de status, manuais, apresentações e interfaces próprias.

## Escala

| Nível | Tamanho / altura de linha | Peso | Espaçamento entre letras | Observação |
|---|---|---|---|---|
| Display | 48 / 56 px | 700 | −1% | Chamadas grandes, capas |
| Título | 32 / 40 px | 700 | 0 | Título de página/seção |
| Subtítulo | 24 / 32 px | 600 | 0 | Subtítulo de bloco |
| Corpo | 16 / 24 px | 400 | 0 | Texto corrido e interface |
| Pequeno | 14 / 20 px | 400 | 0 | Apoio, legendas de UI |
| Legenda | 12 / 16 px | 500 | +1% | Rótulos, metadados |

Em banners de 1000 × 500 px, use 56 a 64 px para a chamada principal (700) e 24 a 28 px para a linha de apoio (500). Evite abaixo de 20 px, pois as imagens costumam ser reduzidas.

Em documentos/manuais: títulos 40 px (700), corpo 20 px (400); comandos e IDs em Geist Mono 14–16 px (400); legendas de imagem em Geist 15 px (400).

## Regras

1. **Capitalização de frase.** Nada de caixa-alta contínua. "Ace" sempre com A maiúsculo; "Ace Canary" com as duas iniciais maiúsculas.
2. **Cores de texto:** `#171717` sobre fundo claro; `#F1F1F1` sobre fundo escuro; texto secundário `#5B6475` sobre claro. O destaque de "online" usa `#1F9E60` no claro e `#34B878` no escuro. Nunca use o azul da marca em texto corrido; na interface, ação e foco usam Electric via `--ace-accent` (skill `ace-website`).
3. **Alinhamento:** à esquerda em documentos; centralizado apenas em chamadas de banner.
4. **Medida:** até 70 caracteres por linha em texto corrido.
5. **Idioma:** português do Brasil, com acentuação correta, em tom formal nos documentos.
6. **Texto e Ace lado a lado:** o Ace fica à esquerda, o texto à direita, na mesma linha. A altura das maiúsculas do texto equivale a cerca de metade do diâmetro da esfera, com espaço entre os dois de cerca de um quarto do diâmetro. O texto nunca fica sobre a esfera.
7. **Assinatura de status:** "Ace online e estável", com "online" em verde e o restante em Ink.

## Exemplos de uso por peça

| Peça | Fonte e peso | Tamanho |
|---|---|---|
| Banner de status | Geist 700 (chamada) | 56–64 px |
| Manual de marca | Geist 700 títulos, 400 corpo | 40 / 20 px |
| Legendas de imagens | Geist 400 | 15 px |
| Comandos e IDs | Geist Mono 400 | 14–16 px |
