# Logs: leitura e layout

Comparação com `1459cd2`, antes desta correção. Os testes geram capturas locais em
`../reports/logs-{before,after}-{320,768,1280,1920}-{light,dark}.png`; esses arquivos
não são versionados. Chrome headless 159, viewport de 900 px de altura, movimento reduzido,
fontes carregadas e respostas autenticadas simuladas.

| Medida | Antes | Depois |
| --- | ---: | ---: |
| Texto de apoio | 12 px | 14 px |
| Altura do seletor de canal | 43 px | 46 px |
| Largura de Logs em 320 px | 288 px | 288 px |
| Largura de Logs em 768 px | 728 px | 728 px |
| Largura de Logs em 1280 px | 934,44 px | 934,44 px |
| Largura de Logs em 1920 px | 1090 px | 1504 px |

Os oito casos depois da correção não têm overflow horizontal nem violações
nos testes axe WCAG A/AA. As capturas de celular e desktop foram revisadas.

## Decisões

- Geist e a escala existente da Ace UI preservam a identidade e aumentam a leitura.
- Electric usa tokens existentes; o token de hover melhora o contraste no tema escuro.
- Logs usa a largura disponível porque combina seleção, filtros e entrega por categoria.
- O grid depende de 800 px de espaço real no conteúdo, não só da largura da janela.
- Campos, botões e chips têm alvos de pelo menos 44 px; o switch mantém o desenho compacto com área de interação ampliada.
- Cards agrupam configuração e envio de teste; não foram adicionados efeitos editoriais ou ilustrações.
- Direção técnica Ace UI: ENERGY 2 / RHYTHM 2 / MOTION 1.

## Evidência de interação

Em 320, 768, 1280 e 1920 px, nos dois temas:

- Enter no seletor abre o diálogo de canal.
- Escape fecha o diálogo e devolve o foco ao seletor.
- Canais dedicados abre a configuração por categoria.
- Ignorar mensagens de bots muda o estado do switch.
- Enviar teste mostra confirmação de entrega em `#logs` com API simulada.
- Nenhum erro de página foi registrado.

A suíte completa passou: 44 testes de navegador, incluindo rotas, contratos,
animação, snapshots e exportações. Build/typecheck, brand check e diff check passaram.

## Delivery Gate

- **Hard Gate PASS:** oito viewports/temas sem overflow ou violações axe; controles exercitados por teclado e clique; nenhuma nova alegação, identidade fictícia ou asset de marca.
- **Purpose Gate PASS:** tipografia serve à leitura, largura e grid servem aos filtros, cores e raios permanecem no sistema Ace UI; nenhum efeito decorativo novo.
- **Liveliness PASS:** dials definidos, título e configuração de Logs como foco, espaçamento por grupos, Electric para seleção, esfera e tipografia existentes como identidade.
- **Craftsmanship PASS:** comportamento existente preservado; contratos de loading/erro e rotas cobertos pela suíte; oito casos interativos passaram sem erros de página.

## OAuth

Esta alteração não registra a aplicação no Fluxer. O callback externo ainda
precisa ser registrado exatamente como `https://tryace.site/api/auth/callback`.
Veja [oauth-login.md](oauth-login.md). Não houve deploy ou alteração de API.
