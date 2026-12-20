# Estúdio do Ace

O Estúdio é o gerador completo da marca: artefato de estúdio, peça do site e fonte de exportação.

## Onde está

| Caminho | Papel |
|---|---|
| `#/docs/marca` (seção Estúdio) | Estúdio embutido no manual de marca. |
| `website/src/home/ace-studio-panel.tsx` | Painel/gerador (controles, timeline, exportação), usado no manual e no standalone. |
| `website/src/home/ace-studio.tsx` | Motor vetorial em SVG (esfera, olhos, olhar, piscada, respiração, gestos e estados). |
| `#uit-estudio` | Seção Estúdio dentro do Brandkit (`uitests`). |
| `assets/estudio/ace-estudio.html` | Artefato standalone autocontido acoplado à skill (abre direto do disco). |

## Personalização

- Expressão, estado (`idle`, `thinking`, `working`, `waiting`, `blocked`, `done`), gesto (`Padrão`, `Respirar`, `Feliz`, `Dorminhoco`).
- Cor da esfera: presets (Ace Blue, Canary Electric, Online, Erro, Instável), color picker e hex.
- Fundo: transparente, escuro, claro ou cor custom.
- Palco: pose (assinatura/frontal), tamanho, formatos de exportação.
- Olhar: automático, mouse ou manual (sliders H/V), velocidade lenta/normal/rápida, piscada automática, piscar agora e segurar piscada.
- Formatos: avatar 512×512, emoji 128×128, banner 1000×500, quadrado 1080×1080, horizontal 1920×1080, vertical 1080×1920.
- Escala de exportação 1×, 2× ou 3×.

## Movimento

- Timeline com duração (0,5–30 s), loop e keyframes de tempo, expressão e olhar X/Y.
- Reprodução ao vivo no palco com playhead.
- O motor do Estúdio implementa as expressões em `ace-studio.tsx` (11 expressões do kit + `working` interno).

## Exportação

- **SVG, PNG, WebP** do quadro atual (com fundo e formato escolhidos).
- **GIF** e **APNG** da timeline (expressão + olhar).
- **Vídeo** MP4/WebM via `MediaRecorder`, conforme suporte do navegador (expressão + olhar).
- **Folha PNG** com as expressões do Estúdio.
- **Copiar JSON** da configuração atual.
- Estado com fitas (`working`, `done` etc.) aparece no palco e nos exports SVG/PNG/WebP do quadro atual.

## Fonte única

- Cores via `aceBrandHex` (`assets/tokens.json` → `ace-brand.ts`).
- Expressões no motor `ace-studio.tsx`.
- Dependências de exportação: `gifenc` (GIF) e `upng-js` (APNG).

## Artefato desacoplado

A skill já traz o artefato pronto em `assets/estudio/ace-estudio.html`: um HTML único e autocontido com React, painel, motor, CSS, fontes (WOFF2 inline) e `gifenc`/`upng-js` embutidos, tema claro/escuro próprio e sem dependência das rotas/header do site. Pode ser aberto direto do disco.

Para regenerar no repositório:

```bash
npm run build:estudio
```

Gera `dist-estudio/ace-estudio.html`.

