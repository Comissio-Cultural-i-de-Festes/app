import { TextField } from 'app-comi'

/** Buit, mostrant el marcador amb el pes fi. */
export function Empty() {
  return (
    <div className="w-[358px]">
      <TextField id="p-email" label="El teu correu" type="email" placeholder="tu@exemple.cat" />
    </div>
  )
}

/** Ple: el valor és la línia de pes display sota l'etiqueta en majúscules. */
export function Filled() {
  return (
    <div className="w-[358px]">
      <TextField
        id="p-email-2"
        label="El teu correu"
        type="email"
        defaultValue="marta@exemple.cat"
      />
    </div>
  )
}

/** El codi de sis dígits del correu, amb espais. */
export function CodeFromTheEmail() {
  return (
    <div className="w-[358px]">
      <TextField
        id="p-code"
        label="Codi del correu"
        inputMode="numeric"
        autoComplete="one-time-code"
        defaultValue="482 913"
      />
    </div>
  )
}

/** Una forma d'aquests, que és com es llegeix la pantalla d'oferta de viatge. */
export function AForm() {
  return (
    <div className="flex w-[358px] flex-col gap-4">
      <TextField id="p-from" label="D'on surts" defaultValue="Vila Beta Nord" />
      <TextField id="p-at" label="A quina hora" type="time" defaultValue="20:30" />
      <TextField id="p-notes" label="Alguna cosa més" placeholder="Quatre paraules" />
    </div>
  )
}
