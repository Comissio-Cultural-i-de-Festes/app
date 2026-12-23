import { LogoMark } from 'app-comi'

/** Decorative system icon shown during installation. */
export function Sizes() {
  return (
    <div className="flex items-end gap-8">
      <LogoMark size={62} />
      <LogoMark size={64} />
      <LogoMark size={96} />
    </div>
  )
}

/** A la mida d'icona d'aplicació, que és la mida per a la qual es va dibuixar. */
export function AppIcon() {
  return <LogoMark size={120} />
}
