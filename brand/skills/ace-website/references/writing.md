# Escrita da interface

Regras para a copy do site, docs, dashboard e componentes (pt-BR). A voz do produto vem antes do gosto pessoal: só aponte desvio quando houver ambiguidade, inconsistência, risco de tradução ou tom incompatível com o risco.

## Inventário primeiro

Antes de escrever, leia as strings em volta e use o mesmo termo para a mesma coisa:

| Objeto | Termo |
|---|---|
| O bot e o personagem | Ace |
| Onde os comandos rodam | servidor |
| Onde as mensagens são enviadas | canal |
| Quem usa o servidor | membro |
| Cargo de permissão | cargo |
| Tela de administração | painel |
| Conjunto de ajustes | configurações |

Ação: `Salvar`, `Excluir`, `Remover`, `Atualizar`, `Copiar`, `Adicionar`. Se o menu diz `Arquivar`, o toast não diz "Mover para o armazenamento".

## Uma voz, um vocabulário

- Fluxo com vários passos: `Começar` para entrar, `Continuar` ou `Avançar` para seguir, `Concluir` para terminar. Nunca misture `Avançar` com `Próximo`.
- Tom por contexto: sucesso/onboarding/vazio = caloroso, leve; rotina/configurações = neutro, mínimo; erros e confirmações destrutivas = calmo, direto, sem piada; perda de dados/segurança = sério e explícito.
- Fale direto com a pessoa: "você", nunca "o usuário". Em erro, não use "nós" como deflexão.
- Evite possessivos: "Favoritos" em vez de "Seus favoritos". Não misture "Minha conta" com "Suas configurações".
- Palavras simples, frase curta, sem gíria, idioma ou humor que não traduz.
- Botões começam com verbo: `Salvar`, `Excluir projeto`, `Enviar`. Nunca `OK!`, `Vamos lá!`, `Sim` ou `Não`.
- Botão só de ícone: o nome acessível é a ação (`Excluir projeto`, `Fechar diálogo`), nunca o desenho (`Lixeira`, `X`).
- Links descrevem o destino: `Ler a documentação de cobrança`, nunca `Clique aqui`. `Saiba mais` sozinho não; use `Saiba mais sobre exportação`.
- Uma política de capitalização por tipo de elemento. Padrão: frase (`Salvar alterações`), não título (`Salvar Alterações`).
- Toggle descreve o estado ligado: `Enviar recibos de leitura`, nunca `Não enviar recibos`.
- Placeholder é exemplo real do formato (`a.kick`, `nome@exemplo.com`), não instrução.

## Erros

O erro é uma instrução, fica ao lado do campo que falhou e diz como resolver:

| Evite | Prefira |
|---|---|
| A senha é muito curta | Escolha uma senha com pelo menos 8 caracteres |
| Data inválida | Digite uma data no formato DD/MM/AAAA |
| Ops! Algo deu errado. | Não foi possível salvar. Verifique sua conexão e tente de novo. |

Sem culpa, sem "ops", sem exclamação. Fraseie o requisito na positiva (`Use pelo menos 8 caracteres`). Mostre o requisito conhecido como texto de apoio antes do campo, não só no erro.

## Confirmação e desfazer

- Ação reversível e frequente (arquivar, mover, excluir para lixeira): execute e ofereça `Desfazer` no resultado.
- Ação irreversível, que afeta outras pessoas ou apaga muitos itens: confirme antes. O título nomeia a ação e o objeto (`Excluir projeto`), nunca `Tem certeza?`; o corpo diz o que se perde e o que não volta, com contagem quando houver; botões = verbo + objeto (`Excluir projeto`) e `Cancelar`; para conta, servidor ou repositório, peça para digitar o nome.
- Nunca `Sim`/`Não` em diálogo destrutivo.

## Estados vazios e status

- Estado vazio diz o que é este lugar e como preenchê-lo, com uma ação clara: título (`Nenhum projeto ainda`), uma linha explicando e um botão (`Criar projeto`).
- Filtro sem resultado nomeia a busca e oferece saída: `Nenhum resultado para "trimestral". Limpar filtros`.
- Não coloque informação permanente em estado vazio.
- Sucesso sem "com sucesso": `Alterações salvas`. Carregando: `Carregando…`; salvando: `Salvando…`.

## Antes de terminar

| Padrão a detectar | Correção |
|---|---|
| `Clique aqui`, link `aqui`, dois `Saiba mais` iguais | Nomeie o destino |
| `Ops`, `Algo deu errado`, `!` em erro | Diga o que falhou e o próximo passo |
| `" + n + "`, frase montada em pedaços, `=== 1 ? "" : "s"` | Uma mensagem com plural do locale |
| `OK`, `Sim`, `Não` em botão de diálogo | Verbo + objeto |
| `Tem certeza` | Nomeie a ação e o objeto |
| `com sucesso` | Corte: `Alterações salvas` |
| `Por favor` em instrução de rotina | Corte |
| Toggle começando com `Não`, `Desativar`, `Ocultar` | Descreva o estado ligado |
| `aria-label="Lixeira"`, `"Ícone de fechar"`, `"X"` | Nomeie a ação |
| `toLocaleDateString()` sem locale ou data montada com `getMonth()` | `Intl.DateTimeFormat` com o locale da pessoa |
| `Salvar Alterações` ao lado de `Descartar alterações` | Uma capitalização por tipo de elemento |

Texto da voz do bot (respostas curtas como `pong!`, `trancado.`, `feito.`) pertence à skill `ace-bot`; em manuais e documentos, tom formal sem gírias.
