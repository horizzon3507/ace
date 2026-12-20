# Ace UI: camada de interface

A Ace UI é o sistema de design do site e do painel do Ace. Ela vive em `website/src/brand/` e é **separada** da marca do personagem:

- **Personagem:** a esfera do Ace é sempre Ace Blue `#648DE5` (ou Canary Electric `#165DF5` no canal canary). Estados: Online `#34B878`, Error `#E53E3E`, Unstable `#8C919A`.
- **Interface:** botões, foco, links e ação usam **Electric** `#165DF5` como acento (`--ace-accent`). Electric também pinta a esfera do novo Canary, nunca a do Ace padrão.
- **Superfícies:** o branco de complemento `#FFFFFF` é a base de página; a superfície usa o papel quente `#F6F5F2`.
- **Cores específicas:** Online, Error e Unstable ficam no próprio estado. Canary usa Electric no seu canal; avisos usam `--ace-warning`, nunca o token Canary.

**Dither/halftone:** só nas páginas editoriais do site (home, projetos, security, contribuições, termos e afins). Páginas técnicas — `uitests`, docs, dashboard etc. — são limpas, chapadas.

## Onde está

| Arquivo | Papel |
|---|---|
| `website/src/brand/ace-brand.css` | Primitivas `--ace-*` (personagem, estados, Canary, Electric) e papéis semânticos de claro e escuro. |
| `website/src/brand/ace-brand.ts` | Espelho TS (`aceBrandHex`) para canvas, SVG inline e testes. |
| `website/src/brand/ace-ui.css` | Tokens e estilos dos componentes da Ace UI, ligados às primitivas `--ace-*`. |
| `website/src/brand/ace-ui/` | Componentes React (`AceButton`, `AceCard`, `AceChip`, `AceField`, `AceSwitch`, `AceBadge`, avatar etc.). |
| `website/src/brand/ace-icons.tsx` | Ícones do sistema. |
| `website/src/brand/fonts.css` | Carregamento da Geist e da Geist Mono. |
| `assets/tokens.json` | Fonte única de tokens que alimenta esses arquivos. |

## Regras da interface

1. **Nunca hex manual.** Consuma `var(--ace-*)` em CSS e `aceBrandHex` em TS/canvas. Mudar a marca é mudar `assets/tokens.json` e os espelhos gerados/verificados.
2. **Claro e escuro usam papéis, não primitivas.** Use `--ace-accent`, `--ace-accent-hover`, `--ace-accent-active`, `--ace-accent-wash`, `--ace-accent-line`, `--ace-on-accent`; o tema escuro (`[data-theme="dark"]`) resolve os valores.
3. **Texto sobre o acento usa `--ace-on-accent`:** branco `#FFFFFF` no claro (5,36:1 sobre Electric) e tinta `#0F0F0D` no escuro (4,78:1 sobre `#2B78FF`).
4. **A esfera do Ace não muda com o tema.** Em qualquer superfície, o personagem mantém Ace Blue (ou Canary no canal canary) e olhos `#F1F1F1`.
5. **Canary é canal, não padrão.** Só entra por `[data-hue="canary"]` ou equivalente; nunca como cor padrão da UI.
6. **Componentes da Ace UI primeiro.** Antes de criar botão, campo, card, chip, switch ou badge, use o componente existente em `website/src/brand/ace-ui/`; ele já carrega estados, foco visível e contraste.
7. **Foco visível e contraste.** Mantenha foco com `--ace-accent-line`, contraste AA em texto (Ink sobre claro, Ace Eye sobre escuro, `#5B6475` para secundário no claro) e áreas de toque confortáveis.
8. **Tipografia:** Geist para interface e texto; Geist Mono para comandos, IDs e código. Capitalização de frase, nunca caixa-alta contínua em textos longos.
9. **Movimento:** transições curtas e funcionais; respeite `prefers-reduced-motion`. Animações de marca (olhar, piscada, respiração) pertencem ao personagem, não a dados funcionais.

## Superfícies

| Superfície | Acento | Personagem | Observação |
|---|---|---|---|
| Site público editorial (home, projetos, security, contribuições, termos) | Electric (`--ace-accent`) | Ace Blue | Pode usar dither/halftone. |
| Site público técnico e docs | Electric (`--ace-accent`) | Ace Blue | Limpo, sem dither/halftone. |
| Painel do servidor (dashboard) | Electric (`--ace-accent`) | Ace Blue em avatar/estado | Componentes da Ace UI; limpo, sem dither/halftone. |
| Página de testes (`uitests`) | Electric (`--ace-accent`) | Ace Blue | Limpa, sem dither/halftone. |
| Embeds e mensagens do bot | Cor específica do estado (`brand.primary`, `brand.online`, `brand.error`, `brand.unstable`, `brand.canary`) | Ace Blue ou estado | O bot não pinta fundo de UI; a faixa lateral do embed carrega a cor do estado. |
| Documentos e manuais | Sem acento de UI | Ace Blue / Canary | Geist, tom formal, Ace à esquerda do texto. |

## Verificação

- O arquivo usa `var(--ace-*)` ou `aceBrandHex`, sem hex solto?
- O acento é Electric, a esfera padrão usa Ace Blue e o novo Canary usa Electric?
- O tema escuro foi conferido?
- O texto sobre o acento usa `--ace-on-accent`?
- O componente da Ace UI existente foi reaproveitado?
- `npm run brand:check` passa?
