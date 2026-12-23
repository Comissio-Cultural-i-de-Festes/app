import type { ReactNode } from 'react'

import { Button } from '@/ui/Button/Button'

/**
 * «Segur?» a la mateixa fila. `grid` perquè el `w-full` del botó no s'empassi la fila. Ambre i no
 * vermell, que és la marca (`src/design/states.test.ts`).
 */
export function Confirm({
  children,
  cta,
  cancel,
  busy = false,
  disabled = false,
  onConfirm,
  onCancel,
  className = '',
}: {
  /** Què passarà, dit abans de fer-ho. */
  readonly children: ReactNode
  readonly cta: string
  readonly cancel: string
  /** Mentre la crida va: desactiva els dos botons, no només el de fer. */
  readonly busy?: boolean
  /** Quan encara falta alguna cosa —una nota obligatòria, per exemple. */
  readonly disabled?: boolean
  readonly onConfirm: () => void
  readonly onCancel: () => void
  readonly className?: string
}) {
  return (
    <div className={className}>
      {children}
      <div className="mt-5 grid grid-cols-[1fr_auto] items-stretch gap-4">
        <Button variant="destructive" disabled={disabled || busy} onClick={onConfirm}>
          {cta}
        </Button>
        {/* Tancar el panell amb la crida en marxa no l'atura, només n'amaga la resposta. */}
        <Button variant="ghost" disabled={busy} onClick={onCancel}>
          {cancel}
        </Button>
      </div>
    </div>
  )
}
