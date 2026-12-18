# Fluxer: especificações e recomendações

O Fluxer é uma plataforma de comunidades de código aberto, com servidores (guilds), canais, bots e emojis personalizados. O Ace atua como bot nessa plataforma.

Os valores abaixo vêm da documentação pública do Fluxer consultada na criação desta skill e podem mudar. **Antes de entregar arquivos finais, confirme na documentação oficial (docs.fluxer.app).**

## Imagens e formatos

| Item | Formatos | Recomendação para o Ace |
|---|---|---|
| Avatar do bot | PNG, JPEG, WebP, GIF | 512 × 512 px, esfera inteira dentro do corte circular, fundo `#171717` |
| Banner | PNG, JPEG, WebP, GIF | 1000 × 500 px |
| Emoji personalizado | PNG, JPEG, WebP, GIF (documentação de criação: PNG, JPEG ou GIF) | 512 × 512 px com fundo transparente; 128 × 128 px é suficiente |
| Sticker | WebP, GIF | Ace em expressão única, fundo transparente |

## Emojis

- Limite informado por emoji: 256 KB em comunidades gratuitas (512 KB com premium).
- Nome do emoji: 2 a 32 caracteres, alfanuméricos e sublinhado.
- Nomes sugeridos: `ace_padrao`, `ace_online`, `ace_instavel`, `ace_erro` (e `ace_` + id da expressão para as demais).
- Um GIF de 512 × 512 pode passar de 256 KB: reduza para 128 × 128 px, diminua a paleta ou os quadros, ou use PNG estático.
- Use a menor quantidade de slots possível: um emoji por estado e por expressão realmente usada.

## Recomendações de aplicação (convenções do design, não regras da plataforma)

- Cor lateral de embeds e mensagens de status: use a cor do estado (`#34B878`, `#E53E3E`, `#8C919A`); no padrão, Ace Blue.
- Mensagens do bot: use o emoji do Ace com a expressão que corresponde ao resultado (consulte `expressions.md`).
- Avatar do bot em GIF só quando a plataforma permitir avatar animado para a conta do bot; mantenha sempre uma versão PNG de reserva.
