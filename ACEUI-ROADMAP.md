# Roadmap da AceUI

Proposta para o futuro, sem prazo ou compromisso de implementação. A ideia é publicar Ace Icons primeiro e AceUI depois, como projetos de código aberto independentes do bot.

## 1. Ace Icons

- [ ] Revisar os ícones do Ace e listar os que faltam no site e na dashboard.
- [ ] Criar uma coleção própria em grade de 24 × 24, com traços consistentes, pontas arredondadas e versões de contorno e preenchidas.
- [ ] Usar Remix Icons temporariamente onde faltar um ícone próprio.
- [ ] Publicar `@aceui/icons` em SVG e React, com importação individual, tree-shaking e animações opcionais.
- [ ] Criar um catálogo com busca, prévia e cópia de código.

## 2. AceUI

- [ ] Extrair os componentes existentes e usar o site e a dashboard como primeiros consumidores.
- [ ] Reunir cores, espaçamento, tipografia e movimento em `@aceui/tokens`.
- [ ] Separar gestos, navegação por teclado e controle de foco em `@aceui/behaviors`.
- [ ] Oferecer componentes com estilo padrão e personalização em `@aceui/react`.
- [ ] Validar teclado, leitores de tela, toque, alto contraste e movimento reduzido.
- [ ] Documentar instalação, exemplos e acessibilidade antes do lançamento público.

Radix, Base UI e UI SDK são referências de arquitetura. Os nomes dos pacotes são provisórios.
