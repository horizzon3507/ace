# 006 — Dar ritmo às conversas da home e do Agente

- Status: DONE
- Commit: a18cc80 (com alterações locais)
- Severity: HIGH
- Category: Purpose, accessibility
- Estimated scope: 7 arquivos em website/src

## Problema
home/agent-page.tsx:54 troca tudo em `<div className="chat-thread" key={scenario.id}>`.
home/home.css:936 usa `animation: chat-scene-in-next 0.36s var(--ease) both;` para todas as falas juntas.
home/pages.css limita os botões com `height: 42px;`.

## Alvo e execução
1. Em home/chat-demo.tsx e home/agent-page.tsx use um componente compartilhado para iniciais de membros, 32px, círculos claros ou Electric com contraste. Preserve AceIdleSvg para o bot. Em data/agent-demo.ts complete cada exemplo com uma pergunta contextual e resposta. Amplie as conversas da home também.
2. Em home/shared-page.css reutilize --ease de base.css (cubic-bezier(0.22, 1, 0.36, 1)). Revele falas com opacity 0 a 1 e translateY de 6px a 0 em 240ms, intervalo 400ms. Inicie ao entrar na tela. Sincronize piscada do Ace e barras scaleX da esquerda, 450ms como home/home.css:953. No exemplo de votação atualize os números e barras após novos votos.
3. Em home/chat-demo.tsx e home/home.css reduza saída e temporizador juntos para 160ms. Trocar rapidamente deve cancelar sequência anterior. Teclado e movimento reduzido mostram tudo imediatamente.
4. Em home/pages.css e shared-page.css ajuste controles para 44px no celular. Preserve foco, temas e legibilidade a 320px. Sem dependências, sem editar hero do céu ou painel. Pare se houver divergência de código.

## Verificação
Em website execute npm run typecheck e npm run build, ambos devem passar. Na raiz execute npm run brand:check. Confira a 10% que a entrada segue a conversa sem deslocar o quadro. Troque rapidamente, confira teclado e reduced motion, 320 e 1280px, sem corte ou sobreposição.
