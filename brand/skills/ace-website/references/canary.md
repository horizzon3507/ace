# Ace Canary: ativo e legado

- **Ace padrão:** Ace Blue `#648DE5`, sem alteração.
- **Novo Ace Canary:** esfera chapada Electric `#165DF5`; apoio Deep `#0E4CD8` e Light `#E3EDFF`. Não varia com o tema da interface.
- **Olhos:** Ace Eye `#F1F1F1`, em todas as variantes.
- **Estados:** Online `#34B878`, Error `#E53E3E` e Unstable `#8C919A`, sem alteração.
- **Canary Orange:** `#F5841F`, Deep `#A94A0C`, Light `#F9C697`, deprecated. Apenas referência histórica, nunca padrão de novas peças.

## Assets

No repositório:
- `brand/kit/canary-electric/`: kit ativo.
- `brand/kit/canary/`: kit laranja deprecated, incluindo seu PDF original.
- Avatar: `canary-electric/05-avatar/ace-avatar-electric-discord.png`, 512 × 512.
- Banner: `canary-electric/06-banners/ace-banner-electric-discord.png`, 1500 × 600.
- Gradiente: `canary-electric/06-banners/ace-banner-electric-gradient-discord.png`, 1500 × 600, somente fundo, sem personagem nem texto.

Os caminhos de arquivo acima são relativos a `brand/kit/`. A skill `ace-bot` inclui uma cópia do kit ativo em `assets/kit/canary-electric/`.

O gradiente segue a composição diagonal oficial: superior direito `#ECF2FD`, inferior esquerdo Electric `#165DF5`. O avatar e o banner com personagem usam fundo Ink `#171717`. Não acrescentar anéis, brilho, contorno, sombra ou texto sobre a esfera.

## Tokens e geração

Fonte: `brand/tokens.json`; cópia standalone: `assets/tokens.json`.
- `character.canary`: identidade ativa Electric.
- `character.deprecatedCanary`: identidade laranja deprecated.
- `character.gradients.canary`: gradiente ativo Electric.
- `character.gradients.canaryDeprecated`: gradiente laranja histórico.
- `ui.warning`: avisos da interface, independentes da identidade Canary.

No bot, use `brand.canary`; na UI, `aceBrandHex.canary` e `--ace-canary`. Avisos usam `--ace-warning` e `--ace-warning-light`, não Canary.

Renderizador oficial da skill `ace-bot`:
```bash
python scripts/render_ace.py --expr normal --color "#165DF5" --bg "#171717" --size 512 --radius 0.32 --out ace-canary.png
```

O gerador de manuais publica o PDF ativo em `canary-electric/01-guia/`, sem sobrescrever o PDF laranja. `npm run brand:check` verifica a identidade ativa, o legado e os espelhos de tokens.
