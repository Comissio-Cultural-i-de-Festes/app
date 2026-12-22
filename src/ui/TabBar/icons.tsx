/** L'única icona de la barra. `currentColor`, així que el bloc on es posa
 * la governa. */
export function QrIcon({ className }: { readonly className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M2 2h8v8H2zm2.500 2.500v3h3v-3zM14 2h8v8h-8zm2.500 2.500v3h3v-3zM2 14h8v8H2zm2.500 2.500v3h3v-3zM14 14h3.500v3.500H14zM18.500 18.500H22V22h-3.500zM14 19h3v3h-3z" />
    </svg>
  )
}
