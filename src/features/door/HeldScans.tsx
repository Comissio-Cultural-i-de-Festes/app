import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { type CheckInStatus, SCAN_PRESENTATION } from '@/design/states'
import { formatTime } from '@/i18n/format'
import { toLocale } from '@/i18n/locales'
import type { QueuedScan } from '@/lib/queue'

import { discardHeld, resendHeld, resendable } from './api'
import { statusWords } from './verdict'

/**
 * Els escaneigs que un buidatge no va poder esborrar, encara al mòbil.
 *
 * Ningú no va veure la seva targeta. Estaven en cua fa una hora sense senyal,
 * la persona va entrar fiant-se del «desat», i la resposta va arribar a una
 * pantalla buida: un QR que el servidor va refusar de tot, o un que va acceptar
 * i va dir alguna cosa (no és soci, no és actiu, dins sense estar apuntat).
 * Aquesta llista és el que queda per dir-ho, i es manté fins que algú hi actua.
 *
 * CADA LÍNIA DIU QUI ÉS, en la mesura que se sàpiga. Un nom marcat a la llista
 * manual porta el seu `userId`, i el cens que la pantalla ja té el converteix
 * en un nom. Un QR només és un token fins que el servidor el llegeix, així que
 * el seu nom és el que `check_in` hagi respost, si ha respost; si no, l'hora és
 * l'única referència, i a una porta és una referència prou bona. Sense res
 * d'això, «Descarta» era un botó que llençava algú que ningú no podia anomenar.
 *
 * Només s'ofereix tornar a enviar el que podria rebre una altra resposta
 * (`resendable`): els refusats, i un esdeveniment que no estava obert.
 *
 * UNA LÍNIA AMB EL COMPTADOR, I LA LLISTA DARRERE D'UN TOC. A l'escàner això va
 * per sobre de la càmera, i amb les files a la vista, en un mòbil petit el nom i
 * els botons del veredicte quedaven fora de la pantalla. Oberta, la llista fa
 * scroll dins seu.
 */
export function HeldScans({
  rows,
  names,
  priceCents,
  onChange,
  className = '',
}: {
  readonly rows: readonly QueuedScan[]
  /** `user_id` a anomenar, des del cens. */
  readonly names: ReadonlyMap<string, string>
  /** Cèntims de l'esdeveniment, o null mentre no se sàpiga: `verdict.ts` en fa tres casos. */
  readonly priceCents: number | null
  readonly onChange: () => void
  readonly className?: string
}) {
  const { t, i18n } = useTranslation()
  const locale = toLocale(i18n.language)
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState(false)
  // Les que hi havia en demanar-ho: una que arribi mentre es confirma no s'ha vist.
  const [dropping, setDropping] = useState<readonly string[] | null>(null)

  if (rows.length === 0) return null

  const act = (work: () => Promise<unknown>) => {
    setBusy(true)
    void work().finally(() => {
      setBusy(false)
      onChange()
    })
  }

  const why = (row: QueuedScan): string => {
    const held = row.held
    if (held?.kind !== 'answered' || !(held.status in SCAN_PRESENTATION)) {
      return t('door.heldRefused')
    }
    const status = held.status as CheckInStatus
    const result = held.estat === undefined ? { status } : { status, estat: held.estat }
    return t(statusWords(SCAN_PRESENTATION[status], result, priceCents).headlineKey)
  }

  const who = (row: QueuedScan): string => {
    if (row.held?.kind === 'answered' && row.held.nombre !== null) return row.held.nombre
    if (row.userId !== null) return names.get(row.userId) ?? t('door.unknownPerson')
    return t('door.heldQr')
  }

  return (
    <div className={`bg-surface-3 px-6 ${className}`}>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => {
          setOpen(!open)
          setDropping(null)
        }}
        className="flex min-h-[44px] w-full items-center justify-between gap-4 text-left text-sm font-bold text-error"
      >
        <span role="alert">{t('door.held', { count: rows.length })}</span>
        <span aria-hidden="true">{open ? '▴' : '▾'}</span>
      </button>
      {!open ? null : (
        <div className="max-h-[30dvh] overflow-y-auto">
          <ul>
            {rows.map((row) => (
              <li key={row.clientRequestId} className="flex items-center gap-4">
                <p className="min-w-0 flex-1 text-sm text-fg [overflow-wrap:anywhere] [text-wrap:pretty]">
                  <span className="font-bold">{who(row)}</span>
                  {' · '}
                  {t('door.heldAt', { hora: formatTime(new Date(row.at), locale) })}
                  {' · '}
                  {why(row)}
                </p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    act(() => discardHeld(row.clientRequestId))
                  }}
                  className="min-h-[44px] flex-none px-2 text-sm font-bold text-fg-secondary disabled:opacity-50"
                >
                  {t('door.heldDrop')}
                </button>
              </li>
            ))}
          </ul>
          {dropping === null ? (
            <div className="flex flex-wrap gap-x-8">
              {rows.some((row) => row.held !== undefined && resendable(row.held)) ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    act(resendHeld)
                  }}
                  className="min-h-[44px] text-sm font-bold text-brand-label disabled:opacity-50"
                >
                  {t('door.heldRetry')}
                </button>
              ) : null}
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setDropping(rows.map((row) => row.clientRequestId))
                }}
                className="min-h-[44px] text-sm font-bold text-fg-secondary disabled:opacity-50"
              >
                {t('door.heldDropAll')}
              </button>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-x-8">
              <p role="alert" className="text-sm font-bold [text-wrap:pretty]">
                {t('door.heldConfirm', { count: dropping.length })}
              </p>
              <button
                type="button"
                onClick={() => {
                  setDropping(null)
                  act(() => Promise.all(dropping.map(discardHeld)))
                }}
                className="min-h-[44px] text-sm font-bold text-error"
              >
                {t('door.heldDropAll')}
              </button>
              <button
                type="button"
                onClick={() => {
                  setDropping(null)
                }}
                className="min-h-[44px] text-sm font-bold text-fg-secondary"
              >
                {t('actions.cancel')}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
