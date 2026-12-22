import { Wordmark } from 'app-comi'

/** Signatura única a les mides compacta i d'entrada. */
export function Sizes() {
  return (
    <div className="flex flex-col items-start gap-8">
      <Wordmark size={49} />
      <Wordmark size={52} />
      <Wordmark size={72} />
    </div>
  )
}

/** La pantalla d'entrada: logotip sobre l'eslògan, que és configuració. */
export function OnTheEntryScreen() {
  return (
    <div className="w-[358px]">
      <Wordmark size={86} />
      <p className="mt-6 text-md font-bold text-fg-muted">Campus Alfa</p>
    </div>
  )
}
