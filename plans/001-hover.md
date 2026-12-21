# 001 — Estabilizar botões

DONE · a18cc80 · HIGH · Interação · 1 arquivo

## Problema
O hover desloca os controles e pode persistir após toque. Trecho original em website/src/home/home.css:232

```css
.ace-home .hero-actions .pill:hover,
.ace-home .cta-actions .pill:hover {
  transform: translateY(-2px);
}

.ace-home .hero-actions .pill:active,
.ace-home .cta-actions .pill:active {
  transform: scale(0.98);
}
```

## Alteração
Remova o bloco de hover e o active duplicado. Preserve o active compartilhado em shared-page.css:90.
Siga shared-page.css:84. Mantenha cores em 160ms e pressão em 120ms com var(--ease), cubic-bezier(0.22, 1, 0.36, 1). Preserve layout e marcação. Pare se o trecho divergir além das mudanças anteriores.

## Verificação
Passe o mouse lentamente pela borda inferior em ambos os temas. Confira quadro a quadro que a posição fica fixa. Toque em celular e confira que a cor não fica presa. Com movimento reduzido, confirme ausência de deslocamento.
