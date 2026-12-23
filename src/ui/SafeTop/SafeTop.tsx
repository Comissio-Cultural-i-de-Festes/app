/**
 * Franja opaca perquè, amb `viewport-fit=cover`, el contingut no passi per darrere de la barra
 * d'estat en fer scroll. S'enganxa a `--ds-sticky-top`, com les capçaleres. Vegeu
 * `tests/safe-area.test.ts`.
 */
export function SafeTop() {
  return (
    <div
      aria-hidden="true"
      className="sticky top-[var(--ds-sticky-top)] z-20 h-[var(--ds-safe-top-min)] bg-app"
    />
  )
}
