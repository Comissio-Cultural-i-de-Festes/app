import { FieldShell } from 'app-comi'

/**
 * El codi d'invitació de només lectura, per al qual es va dibuixar la carcassa.
 */
export function InvitationCode() {
  return (
    <div className="w-[358px]">
      <FieldShell label="Invitació">
        <p className="mt-[7px] text-xl font-semibold tracking-[0.12em] text-fg">7QK-24M</p>
      </FieldShell>
    </div>
  )
}

/** `aside` ocupa la part dreta de la fila d'etiqueta: aquí, la caducitat. */
export function WithAnExpiry() {
  return (
    <div className="w-[358px]">
      <FieldShell
        label="Invitació"
        aside={
          <span className="text-2xs font-bold tracking-[0.08em] text-brand-accent uppercase">
            Caduca en 6 h
          </span>
        }
      >
        <p className="mt-[7px] text-xl font-semibold tracking-[0.12em] text-fg">7QK-24M</p>
      </FieldShell>
    </div>
  )
}

/**
 * Els discontinus signifiquen una cosa absent. El panell «sense invitació» de la
 * porta té la forma del bloc d'invitació precisament perquè la cosa que falta es
 * llegeixi com a absent i no com a res.
 */
export function DashedForSomethingAbsent() {
  return (
    <div className="w-[358px]">
      <FieldShell
        label="Sense invitació"
        variant="dashed"
        aside={
          <span className="text-2xs font-bold tracking-[0.08em] text-fg-dim uppercase">
            Ho aprova la junta
          </span>
        }
      >
        <p className="mt-[7px] text-xl font-semibold text-fg-muted">Cap codi</p>
      </FieldShell>
    </div>
  )
}

/** Apilats, com els fa servir la pantalla d'invitació. */
export function Stacked() {
  return (
    <div className="flex w-[358px] flex-col gap-4">
      <FieldShell
        label="Invitació"
        aside={
          <span className="text-2xs font-bold tracking-[0.08em] text-brand-accent uppercase">
            Caduca en 2 dies
          </span>
        }
      >
        <p className="mt-[7px] text-xl font-semibold tracking-[0.12em] text-fg">7QK-24M</p>
      </FieldShell>
      <FieldShell label="Sense invitació" variant="dashed">
        <p className="mt-[7px] text-xl font-semibold text-fg-muted">Cap codi</p>
      </FieldShell>
    </div>
  )
}
