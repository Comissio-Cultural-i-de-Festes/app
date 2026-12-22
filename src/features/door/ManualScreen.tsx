import { useQuery } from '@tanstack/react-query'
import { useCallback, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'

import { byName, matchesName } from '@/lib/nom'
import { toneVar } from '@/design/states'
import { useAvailability } from '@/lib/useAvailability'
import { useBack } from '@/lib/useBack'

import {
  type DoorOutcome,
  type RosterRow,
  doorKeys,
  fetchRoster,
  outcomeFromFailure,
  scan,
  settleOutcome,
} from './api'
import { DisplacedLine } from './DisplacedLine'
import { DoorEvent, type DoorIdentity, DoorSession } from './DoorEvent'
import { ScanGlyph } from './icons'
import { HeldScans } from './HeldScans'
import { RosterNotice } from './RosterNotice'
import { queueNotice, useQueue, useSettled } from './useQueue'
import { type Undo, undoNoteKey, useUndo } from './useUndo'
import { useWaitlisted } from './useWaitlisted'
import {
  displacedWorthSaying,
  isSaved,
  keepDisplaced,
  shownOf,
  statusWords,
  verdictFill,
} from './verdict'

/**
 * Fitxar algú pel nom.
 *
 * La sortida quan el mòbil s'ha quedat sense bateria, un QR no es llegeix, o
 * ha aparegut algú que mai no ha obert l'app. Passa pel mateix `check_in`, així
 * que una entrada manual i una d'escanejada són la mateixa fila, amb els mateixos
 * punts i la mateixa traça d'auditoria.
 *
 * Aquí és també on és més probable un error: un escaneig és la persona correcta
 * per construcció, i un nom en una llista de dos-cents és a una ungla de la
 * equivocada. Per això l'última persona deixada entrar es queda a la pantalla
 * amb una manera de desfer-ho, que és la tira que el prototip dibuixa sobre la
 * llista.
 *
 * Una trampa que cal anomenar: `checkin_roster` torna zero files a qui no és a
 * la junta en lloc d'un error, així que una llista buida aquí pot voler dir
 * «no tens permís per preguntar». La pantalla només diu «ningú no ve» quan la
 * petició ha reeixit de veritat i l'esdeveniment no té ningú.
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
  readonly request: string
  /** Sense resultat, encara s'està fitxant. */
  readonly outcome: DoorOutcome | null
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
  const [busy, setBusy] = useState<ReadonlySet<string>>(() => new Set())
  const [last, setLast] = useState<LastIn | null>(null)
  const [late, setLate] = useState<DoorOutcome | null>(null)
  const latestRequest = useRef<string | null>(null)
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
  const waitlisted = useWaitlisted(roster.data)

  // Null mentre la consulta de l'esdeveniment no ha tornat o ha petat, que no
  // és el mateix que zero: `verdict.ts` en fa tres casos i no dos.
  const priceCents = identity.priceCents

  const names = useMemo(
    () => new Map((roster.data ?? []).map((row) => [row.user_id, row.nombre])),
    [roster.data],
  )

  const needle = query.trim()
  const rows = roster.data ?? []
  const shown = rows
    .filter((r) =>
      needle === '' ? r.estado === 'si' || r.checked_in : matchesName(r.nombre, needle),
    )
    .sort((a, b) => byName(a.nombre, b.nombre))

  // Tornar la fila a l'abast és la meitat de desfer. La tira pot dir «fet
  // enrere» tot el que vulgui; si el nom de sota encara diu «Ja és dins», la
  // junta no pot deixar entrar la persona correcta.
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
  const undoLast = useUndo(last?.outcome ?? null, afterUndo, last?.nombre)

  // La resposta del buidatge fa el que `scan` només podia desar. La fila i la
  // tira es tornen a dibuixar des de la resposta, i el cens es torna a demanar
  // perquè la persona ja és al servidor.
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
      previous?.outcome == null
        ? previous
        : { ...previous, outcome: settleOutcome(previous.outcome, answer) },
    )
    void roster.refetch()
  })

  function letIn(row: RosterRow) {
    const request = {
      clientRequestId: crypto.randomUUID(),
      eventId: id,
      qrToken: null,
      userId: row.user_id,
    }
    const mine = { userId: row.user_id, nombre: row.nombre, request: request.clientRequestId }
    latestRequest.current = request.clientRequestId
    setBusy((previous) => new Set(previous).add(row.user_id))
    setLast({ ...mine, outcome: null })
    setLate(null)

    // La tira és del darrer toc: una resposta d'un d'abans va a la seva fila i a
    // la línia de sobre, i no s'emporta el «Desfés».
    const arrived = (outcome: DoorOutcome) => {
      setDone((previous) => ({ ...previous, [row.user_id]: outcome }))
      if (latestRequest.current === request.clientRequestId) setLast({ ...mine, outcome })
      else if (displacedWorthSaying(outcome)) setLate((shown) => keepDisplaced(shown, outcome))
    }

    void scan(request)
      .then((result) => {
        arrived({ kind: 'sent', request, result })
        void roster.refetch()
      })
      .catch((cause: unknown) => {
        arrived(outcomeFromFailure(request, cause))
      })
      .finally(() => {
        setBusy((previous) => new Set([...previous].filter((other) => other !== row.user_id)))
        refreshQueue()
      })
  }

  return (
    <main className="flex min-h-dvh flex-col bg-[var(--ds-bg-door)] lg:mx-auto lg:max-w-[960px]">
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

        <h1 className="display mt-4 text-d-md leading-tight [text-wrap:balance] [@media(max-height:360px)]:sr-only">
          {t('door.manualTitle')}
        </h1>
      </header>

      {/* Deixa lloc per als resultats quan el títol de l'esdeveniment fa salts de
   línia i el teclat és obert. */}
      <div className="sticky top-0 z-20 border-b border-surface-5 bg-[var(--ds-bg-door)] px-[var(--ds-gutter)] pt-4 pb-6">
        <input
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
          }}
          // Més gran que enlloc més de l'app, a propòsit: això es tecleja amb un
          // polze, dempeus, amb gent esperant.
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

      <DisplacedLine
        outcome={late}
        stray={undoLast.stray}
        priceCents={priceCents}
        waitlisted={waitlisted}
      />

      <LastInStrip last={last} undo={undoLast} priceCents={priceCents} waitlisted={waitlisted} />

      {view.unavailable ? (
        <RosterNotice roster={roster} messageKey={view.messageKey} onRetry={view.retry} />
      ) : null}

      {view.loading ? (
        <p className="px-[var(--ds-gutter)] pt-10 text-fg-muted">{t('state.loading')}</p>
      ) : roster.data === undefined ? null : rows.length === 0 ? (
        // checkin_roster torna zero files, en lloc d'un error, a qui no és a la junta,
        // i en cas contrari torna TOTS els socis actius. Així que un cens buit
        // no vol dir una associació buida: és una negativa amb la mateixa cara
        // que un èxit.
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
            const said = outcome === undefined ? null : shownOf(outcome, waitlisted)
            const result = outcome?.kind === 'sent' ? outcome.result : null
            const inside =
              row.checked_in ||
              (result !== null &&
                (said?.admitted === true || result.status === 'already_checked_in'))
            // A la cua, tornar-lo a tocar hi posaria un segon fitxatge que el
            // «Desfés» del primer no trauria.
            const waiting = outcome !== undefined && isSaved(outcome)
            const blocked = inside || waiting
            const sending = busy.has(row.user_id)
            return (
              <li key={row.user_id}>
                <button
                  type="button"
                  disabled={sending || blocked}
                  onClick={() => {
                    letIn(row)
                  }}
                  className={
                    'flex min-h-[72px] w-full flex-wrap items-center gap-x-6 gap-y-2 border-b border-surface-5 ' +
                    'bg-transparent px-[var(--ds-gutter)] py-5 text-left text-fg'
                  }
                >
                  <span className="min-w-0 flex-1 basis-[150px] [overflow-wrap:anywhere]">
                    <span
                      className={'block text-2xl font-bold ' + (blocked ? 'text-fg-muted' : '')}
                    >
                      {row.nombre}
                    </span>
                    <span className="mt-1 block text-sm text-fg-muted">
                      {[
                        row.escola === null ? null : t(`escolaShort.${row.escola}`),
                        row.curs === null ? null : t(`onboarding.year.${row.curs}`),
                        row.pagado === true ? t('junta.payments.paid') : null,
                      ]
                        .filter((s): s is string => s !== null)
                        .join(' · ')}
                    </span>
                  </span>
                  {sending ? (
                    <span className="max-w-full text-md font-bold">{t('door.lettingIn')}</span>
                  ) : said === null && !inside ? (
                    // El dibuix d'un botó, a tota la fila: el que es prem és el nom.
                    <span
                      aria-hidden="true"
                      className="flex min-h-[44px] flex-none items-center px-6 text-lg font-bold shadow-[inset_0_0_0_2px_currentColor]"
                    >
                      {t('door.letIn')}
                    </span>
                  ) : (
                    <span
                      style={{
                        color: toneVar(
                          said === null || (inside && !said.admitted) ? 'success' : said.tone,
                        ),
                      }}
                      className="max-w-full text-md font-bold [overflow-wrap:anywhere]"
                    >
                      {said === null
                        ? t('door.alreadyIn')
                        : t(statusWords(said, result, priceCents).headlineKey)}
                    </span>
                  )}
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
 * L'última persona deixada entrar, i la manera de desfer-ho.
 *
 * Pintada com el veredicte de l'escàner i no com una fila: és la resposta al
 * darrer toc, i té uns quatre segons per ser vista abans del nom següent. La
 * regió viva hi és sempre i el de dins és nou a cada toc.
 */
function LastInStrip({
  last,
  undo,
  priceCents,
  waitlisted,
}: {
  readonly last: LastIn | null
  readonly undo: Undo
  /** Cèntims de l'esdeveniment, o null mentre no se sàpiga. */
  readonly priceCents: number | null
  readonly waitlisted: ReadonlySet<string>
}) {
  return (
    <div role="status" aria-live="polite">
      {last === null ? null : (
        <Strip
          key={last.request}
          last={last}
          undo={undo}
          priceCents={priceCents}
          waitlisted={waitlisted}
        />
      )}
    </div>
  )
}

function Strip({
  last,
  undo,
  priceCents,
  waitlisted,
}: {
  readonly last: LastIn
  readonly undo: Undo
  readonly priceCents: number | null
  readonly waitlisted: ReadonlySet<string>
}) {
  const { t } = useTranslation()
  const { outcome } = last
  const shown = outcome === null ? null : shownOf(outcome, waitlisted)
  const noteKey = undoNoteKey(undo.state, undo.error)

  // Un cop desfeta, la tira es posa grisa, perquè un tic verd sobre «fet enrere»
  // es llegiria com un fitxatge des de l'altra punta de la sala.
  const gone = undo.state === 'undone' || undo.state === 'dropped'
  const fill = outcome === null || shown === null ? 'quiet' : verdictFill(outcome, gone, shown)

  const result = outcome?.kind === 'sent' ? outcome.result : null
  const points = result?.points_awarded ?? 0
  // La frase surt de `verdict.ts` i no de `shown.messageKey`: és el mateix
  // estat i el mateix preu que a l'escàner, i per tant les mateixes paraules.
  const detail =
    shown === null
      ? t('door.checking')
      : [
          t(statusWords(shown, result, priceCents).headlineKey),
          points > 0 ? t('units.points', { count: points }) : null,
        ]
          .filter((s): s is string => s !== null)
          .join(' · ')

  return (
    <div
      style={{
        backgroundColor: `var(--ds-fill-${fill})`,
        color: `var(--ds-fill-${fill}-fg)`,
      }}
      className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3 px-[var(--ds-gutter)] py-6"
    >
      {shown === null ? null : <ScanGlyph icon={shown.icon} />}
      <div className="min-w-0 flex-1 basis-[180px] [overflow-wrap:anywhere]">
        <p className="display text-d-s">{last.nombre}</p>
        <p className="mt-1 text-base font-bold">
          {noteKey === null ? detail : t(noteKey, { nombre: last.nombre })}
        </p>
      </div>
      {undo.run === null ? null : (
        <button
          type="button"
          onClick={undo.run}
          disabled={undo.state === 'busy'}
          className="min-h-[48px] flex-none border-0 bg-transparent px-7 text-lg font-bold text-inherit shadow-[inset_0_0_0_2px_currentColor]"
        >
          {undo.state === 'busy' ? t('door.undoing') : t('actions.undo')}
        </button>
      )}
    </div>
  )
}
