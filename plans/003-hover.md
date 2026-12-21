# 003 — Limitar hover ao mouse

DONE · a18cc80 · MEDIUM · Interação · 1 arquivo

## Problema
O hover desloca os controles e pode persistir após toque. Trecho original em website/src/home/shared-page.css:90

```css
.ace-home .pill:active {
  transform: scale(0.98);
}

.ace-home .pill-solid {
  border-color: var(--accent);
  background: var(--accent);
  color: #ffffff;
}

.ace-home .pill-solid:hover {
  background: var(--accent-hover);
  border-color: var(--accent-hover);
}

html[data-theme="dark"] .ace-home .pill-solid {
  border-color: #ffffff;
  background: #ffffff;
  color: #090a0d;
}

html[data-theme="dark"] .ace-home .pill-solid:hover {
  background: #f2f5fa;
  border-color: #f2f5fa;
}

.ace-home .pill-ghost {
  gap: 6px;
  border-color: rgba(15, 15, 13, 0.18);
  background: rgba(255, 255, 255, 0.6);
  color: var(--ink);
  -webkit-backdrop-filter: blur(6px);
  backdrop-filter: blur(6px);
}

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

html[data-theme="dark"] .ace-home .pill-ghost {
  border-color: rgba(255, 255, 255, 0.34);
  background: color-mix(in srgb, black 90%, white);
  color: #ffffff;
}

html[data-theme="dark"] .ace-home .pill-ghost svg {
  color: rgba(255, 255, 255, 0.85);
}

html[data-theme="dark"] .ace-home .pill-ghost:hover {
  border-color: rgba(255, 255, 255, 0.6);
  background: color-mix(in srgb, black 82%, white);
}

html[data-theme="dark"] .ace-home .pill-ghost:hover svg {
  color: #ffffff;
}
```

## Alteração
Agrupe as seis regras de hover de .pill-solid e .pill-ghost, inclusive svg e tema escuro, em @media (hover: hover) and (pointer: fine). Aplique scale(0.98) em :active somente com prefers-reduced-motion: no-preference.
Siga shared-page.css:84. Mantenha cores em 160ms e pressão em 120ms com var(--ease), cubic-bezier(0.22, 1, 0.36, 1). Preserve layout e marcação. Pare se o trecho divergir além das mudanças anteriores.

## Verificação
Passe o mouse lentamente pela borda inferior em ambos os temas. Confira quadro a quadro que a posição fica fixa. Toque em celular e confira que a cor não fica presa. Com movimento reduzido, confirme ausência de deslocamento.
