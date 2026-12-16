# Direção de design do website do Ace

Baseado em `../BRAND.md`.

- **Identidade:** Bot multifuncional e expressivo para o Fluxer, representado por uma esfera azul chapada com dois olhos em Eye White (`#F1F1F1`), sem boca, sem contorno, sem sombra e sem degradê na marca.
- **Dial:** `ENERGY 2 / RHYTHM 2 / MOTION 1`
- **Paleta:** Neutros do sistema Ace UI (`src/brand/ace-ui/tokens.css`: `--page`, `--surface`, `--fg`, `--fg-2`) com 1 acento deliberado em Ace Blue (`#648DE5`) para o CTA principal, menções `@Ace` e estado ativo. Sem gradientes ou glow decorativo em superfícies.
- **Tipografia:** Geist (UI e texto, legibilidade limpa em português) e Geist Mono (comandos `a.*`, IDs e códigos hex).
- **Ritmo de seções:** Abertura centrada no produto (preview interativo do Fluxer), alternância de blocos assimétricos (5/7 e 6/6) com listas agrupadas e tabelas técnicas, evitando grades uniformes de cards idênticos.
- **Motivo de identidade:** As expressões da esfera do Ace (incluindo a piscada ao passar o mouse no logo) e o estilo real de menções do Fluxer.
- **Movimento:** Transições curtas e orientadas a feedback (`--dur-instant` a `--dur-base`, `--ease-out` do Ace UI), sem loops automáticos sem gatilho do usuário e com suporte completo a `prefers-reduced-motion`.
