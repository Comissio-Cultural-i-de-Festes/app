import { useQuery } from '@tanstack/react-query'
import { useCallback, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'

import { toneVar } from '@/design/states'
import { useAvailability } from '@/lib/useAvailability'
import { Avatar } from '@/ui/Avatar/Avatar'
import { useBack } from '@/lib/useBack'

import {
  type DoorOutcome,
  type RosterRow,
  doorKeys,
  fetchRoster,
  outcomeFromFailure,
  presentationOf,
  scan,
  settleOutcome,
} from './api'
import { DoorEvent, type DoorIdentity, DoorSession } from './DoorEvent'
import { ScanGlyph } from './icons'
import { HeldScans } from './HeldScans'
import { queueNotice, useQueue, useSettled } from './useQueue'
import { type Undo, undoNoteKey, useUndo } from './useUndo'
import { statusWords } from './verdict'

/**
 * Checking somebody in by name.
 *
 * The way out when a phone is flat, a QR will not read, or somebody has turned
 * up who never opened the app. It goes through the same `check_in`, so a
 * manual entry and a scanned one are the same row with the same points and the
 * same audit trail.
 *
 * This is also where a mistake is most likely: a scan is the right person by
 * construction, and a name in a list of two hundred is one thumb-width from
 * the wrong one. So the last person let in stays on screen with a way back,
 * which is the strip the prototype draws above the list.
 *
 * One trap worth naming: `checkin_roster` returns zero rows to somebody who is
 * not on the junta rather than an error, so an empty list here can mean "you
 * are not allowed to ask". The screen says "nobody is coming" only when the
 * request actually succeeded and the event genuinely has nobody.
 *
 * LES PARAULES DEL VEREDICTE VÉNEN DE `verdict.ts`, LES MATEIXES QUE LES DE
 * L'ESCÀNER. Aquesta pantalla llegia `presentationOf(outcome).messageKey` tal
 * qual, i per a `ok_walkin_review` aquella clau parla de cobrar: a una
 * activitat de franc —on el que fa saltar l'estat són les places, no el preu—
 * l'alta pel nom acusava d'un deute que no existeix, dues vegades, a la tira
 * de l'últim fitxat i a la fila que s'acaba de tocar. L'escàner ja ho tenia
 * arreglat i aquesta pantalla, que és la del costat, no.
 *
 * Per això `fetchEvent` ja no serveix només per al títol: el preu hi baixa
 * fins als dos llocs que diuen alguna cosa sobre algú.
 */

interface LastIn {
  readonly userId: string
  readonly nombre: string
  readonly outcome: DoorOutcome
}

export function ManualScreen() {
  const { eventId: id = '' } = useParams()
  return (
    <DoorSession id={id} backTo={`/junta/escaner/${id}`}>
      {(identity) => <ManualDoor key={id} id={id} identity={identity} />}
    </DoorSession>
  )
}

function ManualDoor({ id, identity }: { readonly id: string; readonly identity: DoorIdentity }) {
  const { t } = useTranslation()
  const { onClick: onBack } = useBack(`/junta/escaner/${id}`)
  const [query, setQuery] = useState('')
  const [done, setDone] = useState<Record<string, DoorOutcome>>({})
  const [busy, setBusy] = useState<string | null>(null)
  const [last, setLast] = useState<LastIn | null>(null)
  const queue = useQueue()
  const { refresh: refreshQueue } = queue
  const notice = queueNotice(queue)

  const roster = useQuery({
    queryKey: doorKeys.roster(id),
    queryFn: () => fetchRoster(id),
    enabled: id !== '',
  })
  // L'alta a mà és el que queda quan l'escàner no pot: a la porta, sense
  // cobertura. Sense xarxa la llista es posava en pausa i «Un segon…» era per
  // sempre, sense dir per què.
  const view = useAvailability(roster)

  // Null mentre la consulta de l'esdeveniment no ha tornat o ha petat, que no
  // és el mateix que zero: `verdict.ts` en fa tres casos i no dos.
  const priceCents = identity.priceCents

  const names = useMemo(
    () => new Map((roster.data ?? []).map((row) => [row.user_id, row.nombre])),
    [roster.data],
  )

  const needle = query.trim().toLowerCase()
  const rows = roster.data ?? []
  const shown =
    needle === ''
      ? rows.filter((r) => r.estado === 'si' || r.checked_in)
      : rows.filter((r) => r.nombre.toLowerCase().includes(needle))

  // Putting the row back within reach is half of undoing. The strip can say
  // "fet enrere" all it likes; if the name below it still reads "Ja és dins"
  // the junta cannot let the right person in.
  const afterUndo = useCallback(() => {
    if (last !== null) {
      const userId = last.userId
      setDone((previous) => {
        const next = { ...previous }
        delete next[userId]
        return next
      })
    }
    void roster.refetch()
    refreshQueue()
  }, [last, roster, refreshQueue])
  const undoLast = useUndo(last?.outcome ?? null, afterUndo)

  // The flush answers what `scan` could only save. Both the row and the strip
  // are redrawn from the answer, and the roster is asked again because the
  // person is now on the server.
  useSettled((answer) => {
    setDone((previous) =>
      Object.fromEntries(
        Object.entries(previous).map(([userId, outcome]) => [
          userId,
          settleOutcome(outcome, answer),
        ]),
      ),
    )
    setLast((previous) =>
      previous === null ? null : { ...previous, outcome: settleOutcome(previous.outcome, answer) },
    )
    void roster.refetch()
  })

  function letIn(row: RosterRow) {
    setBusy(row.user_id)
    const request = {
      clientRequestId: crypto.randomUUID(),
      eventId: id,
      qrToken: null,
      userId: row.user_id,
    }
    void scan(request)
      .then((result) => {
        const outcome: DoorOutcome = { kind: 'sent', request, result }
        setDone((previous) => ({ ...previous, [row.user_id]: outcome }))
        setLast({ userId: row.user_id, nombre: row.nombre, outcome })
        void roster.refetch()
      })
      .catch((cause: unknown) => {
        const outcome = outcomeFromFailure(request, cause)
        setDone((previous) => ({ ...previous, [row.user_id]: outcome }))
        setLast({ userId: row.user_id, nombre: row.nombre, outcome })
      })
      .finally(() => {
        setBusy(null)
        refreshQueue()
      })
  }

  return (
    <main className="flex min-h-dvh flex-col bg-[var(--ds-bg-door)]">
      <header className="px-[var(--ds-gutter)] pt-[max(calc(var(--ds-safe-top)+8px),12px)] pb-2">
        <div className="flex flex-wrap items-center gap-x-6">
          <Link
            to={`/junta/escaner/${id}`}
            onClick={onBack}
            className="-ml-4 flex min-h-[44px] flex-none items-center gap-1 px-4 text-md font-bold text-fg-muted no-underline"
          >
            <span aria-hidden="true" className="text-lg">
              ‹
            </span>
            {t('door.backToScanner')}
          </Link>
          <DoorEvent identity={identity} />
        </div>

        {notice === null ? null : (
          <p className="mt-4 flex items-center gap-3 text-sm font-bold text-[var(--ds-warning-deep)]">
            <span
              aria-hidden="true"
              className="size-[8px] flex-none rounded-full bg-[var(--ds-warning-deep)]"
            />
            {t(notice.key, notice.params)}
          </p>
        )}

        <h1 className="display mt-4 text-d-s leading-tight [text-wrap:balance] [@media(max-height:360px)]:sr-only">
          {t('door.manualTitle')}
        </h1>
      </header>

      {/* Keep room for matches when the event title wraps and the keyboard is open. */}
      <div className="sticky top-0 z-20 border-b border-surface-5 bg-[var(--ds-bg-door)] px-[var(--ds-gutter)] pt-4 pb-6">
        <input
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
          }}
          // Bigger than anywhere else in the app on purpose: this is typed
          // with one thumb, standing up, with people waiting.
          className="min-h-[54px] w-full border-[1.5px] border-[var(--ds-border-input)] bg-surface-1 px-7 py-6 text-xl font-semibold text-fg outline-none focus:border-brand-strong placeholder:font-medium placeholder:text-fg-dim"
          type="search"
          enterKeyHint="search"
          // El placeholder desapareix en escriure: per a un lector de pantalla
          // el camp es quedava sense nom just quan s'està fent servir.
          aria-label={t('door.searchName')}
          placeholder={t('door.searchName')}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
        />
      </div>

      <HeldScans
        rows={queue.held.filter((row) => row.eventId === id)}
        names={names}
        priceCents={priceCents}
        onChange={refreshQueue}
        className="mx-[var(--ds-gutter)] mt-4 pl-6"
      />

      {last === null ? null : <LastInStrip last={last} undo={undoLast} priceCents={priceCents} />}

      {view.loading ? (
        <p className="px-[var(--ds-gutter)] pt-10 text-fg-muted">{t('state.loading')}</p>
      ) : view.unavailable ? (
        <p role="alert" className="px-[var(--ds-gutter)] pt-10 text-md font-bold text-error">
          {t(view.messageKey)}
        </p>
      ) : rows.length === 0 ? (
        // checkin_roster hands back zero rows rather than an error to anybody
        // who is not on the junta, and it otherwise returns EVERY active
        // member. So an empty roster is not an empty association; it is a
        // refusal wearing the same clothes as a success.
        <p
          role="alert"
          className="px-[var(--ds-gutter)] pt-10 text-md font-bold text-error [text-wrap:pretty]"
        >
          {t('door.rosterRefused')}
        </p>
      ) : shown.length === 0 ? (
        <p className="px-[var(--ds-gutter)] pt-10 text-md text-fg-muted [text-wrap:pretty]">
          {needle === '' ? t('door.nobodyExpected') : t('door.noMatch')}
        </p>
      ) : (
        <ul className="pb-[calc(var(--ds-safe-bottom)+24px)]">
          {shown.map((row) => {
            const outcome = done[row.user_id]
            // Queued counts as in. The person is past the door; only the row
            // is late, and telling the junta to tap again would queue it twice.
            const already = row.checked_in || outcome?.kind === 'sent' || outcome?.kind === 'queued'
            return (
              <li key={row.user_id}>
                <button
                  type="button"
                  disabled={busy !== null || already}
                  onClick={() => {
                    letIn(row)
                  }}
                  className={
                    'grid min-h-[64px] w-full grid-cols-[auto_minmax(0,1fr)] items-start gap-x-5 gap-y-2 border-b border-surface-4 ' +
                    'px-[var(--ds-gutter)] py-6 text-left ' +
                    (already ? 'bg-[var(--ds-bg-paid)]' : '')
                  }
                >
                  <Avatar src={null} size={40} />
                  <span className="[overflow-wrap:anywhere]">
                    <span className="block text-lg font-semibold">{row.nombre}</span>
                    <span className="mt-[2px] block text-sm-lo text-[var(--ds-text-muted-lo)]">
                      {[
                        row.escola === null ? null : t(`escolaShort.${row.escola}`),
                        row.curs === null ? null : t(`onboarding.year.${row.curs}`),
                        row.pagado === true ? t('junta.payments.paid') : null,
                      ]
                        .filter((s): s is string => s !== null)
                        .join(' · ')}
                    </span>
                  </span>
                  <span
                    className={
                      'col-start-2 text-md font-bold [overflow-wrap:anywhere] ' +
                      (already ? 'text-success' : 'text-brand-label')
                    }
                  >
                    {outcome === undefined
                      ? already
                        ? t('door.alreadyIn')
                        : t('door.letIn')
                      : t(
                          statusWords(
                            presentationOf(outcome),
                            outcome.kind === 'sent' ? outcome.result : null,
                            priceCents,
                          ).headlineKey,
                        )}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </main>
  )
}

/**
 * The last person let in, and the way back.
 *
 * Louder than the rows below it — `--ds-bg-live` rather than the paid row's
 * tint — for the reason that token exists: this is a state, not a row in a
 * list, and it has about four seconds to be noticed before the next name is
 * tapped.
 */
function LastInStrip({
  last,
  undo,
  priceCents,
}: {
  readonly last: LastIn
  readonly undo: Undo
  /** Cèntims de l'esdeveniment, o null mentre no se sàpiga. */
  readonly priceCents: number | null
}) {
  const { t } = useTranslation()
  const shown = presentationOf(last.outcome)
  const noteKey = undoNoteKey(undo.state, undo.error)

  // Once it is taken back the strip goes grey, because a green tick above
  // "fet enrere" reads as a check-in from across the room.
  const gone = undo.state === 'undone' || undo.state === 'dropped'
  const tone = gone ? 'var(--ds-text-muted)' : toneVar(shown.tone)

  const result = last.outcome.kind === 'sent' ? last.outcome.result : null
  const points = result?.points_awarded ?? 0
  // La frase surt de `verdict.ts` i no de `shown.messageKey`: és el mateix
  // estat i el mateix preu que a l'escàner, i per tant les mateixes paraules.
  const words = statusWords(shown, result, priceCents)
  const detail = [t(words.headlineKey), points > 0 ? t('units.points', { count: points }) : null]
    .filter((s): s is string => s !== null)
    .join(' · ')

  return (
    <div
      role="status"
      aria-live="polite"
      style={{ borderColor: tone }}
      className={
        'mx-[var(--ds-gutter)] mt-6 grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-6 border-2 px-6 py-6 ' +
        (gone ? 'bg-surface-1' : 'bg-[var(--ds-bg-live)]')
      }
    >
      <span
        aria-hidden="true"
        style={{ backgroundColor: tone, color: 'var(--ds-on-state)' }}
        className="grid size-[40px] flex-none place-items-center rounded-full"
      >
        <ScanGlyph icon={shown.icon} size={24} />
      </span>
      <div className="[overflow-wrap:anywhere]">
        <p className="eyebrow text-[var(--ds-text-muted-lo)]">{t('door.lastIn')}</p>
        <p className="mt-2 text-lg font-bold">{last.nombre}</p>
        <p className="mt-1 text-[13px] font-semibold" style={{ color: tone }}>
          {noteKey === null ? detail : t(noteKey, { nombre: last.nombre })}
        </p>
      </div>
      {undo.run === null ? null : (
        <button
          type="button"
          onClick={undo.run}
          disabled={undo.state === 'busy'}
          style={{ color: tone }}
          className="col-start-2 min-h-[44px] justify-self-start text-left text-[13px] font-extrabold tracking-[0.06em] uppercase [overflow-wrap:anywhere]"
        >
          {undo.state === 'busy' ? t('door.undoing') : t('actions.undo')}
        </button>
      )}
    </div>
  )
}
