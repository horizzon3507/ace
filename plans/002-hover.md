# 002 — Estabilizar seta

DONE · a18cc80 · MEDIUM · Interação · 1 arquivo

## Problema
O hover desloca os controles e pode persistir após toque. Trecho original em website/src/home/shared-page.css:125

```css
.ace-home .pill-ghost svg {
  width: 14px;
  height: 14px;
  color: var(--ink-2);
  transition:
    color 0.16s var(--ease),
    transform 0.16s var(--ease);
}

.ace-home .pill-ghost:hover {
  border-color: rgba(15, 15, 13, 0.35);
  background: rgba(255, 255, 255, 0.9);
}

.ace-home .pill-ghost:hover svg {
  color: var(--ink);
  transform: translate(2px, -2px);
}
```

## Alteração
Remova translate e a transição de transform do svg. Preserve a cor.
Siga shared-page.css:84. Mantenha cores em 160ms e pressão em 120ms com var(--ease), cubic-bezier(0.22, 1, 0.36, 1). Preserve layout e marcação. Pare se o trecho divergir além das mudanças anteriores.

## Verificação
Passe o mouse lentamente pela borda inferior em ambos os temas. Confira quadro a quadro que a posição fica fixa. Toque em celular e confira que a cor não fica presa. Com movimento reduzido, confirme ausência de deslocamento.
