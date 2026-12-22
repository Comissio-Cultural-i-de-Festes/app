/**
 * El «hi ha més cap a dins» d'una fila. `aria-hidden` sempre: on va la fila ho
 * diu l'enllaç.
 */
export function Chevron({ className = '' }: { readonly className?: string }) {
  return (
    <span aria-hidden="true" className={`flex-none text-2xl text-fg-muted ${className}`}>
      ›
    </span>
  )
}
