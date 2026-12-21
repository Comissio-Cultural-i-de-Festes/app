import { useQuery } from '@tanstack/react-query'
import { useCallback, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'

import { brand } from '@/config/brand'
import { SCAN_PRESENTATION, toneVar } from '@/design/states'
import { useBack } from '@/lib/useBack'
import { ButtonLink } from '@/ui/Button/Button'

import {
  type DoorOutcome,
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
import { displacedWorthSaying, statusWords, verdictText } from './verdict'
import { useCamera } from './useCamera'
import { queueNotice, useQueue, useSettled } from './useQueue'
import { type Undo, useUndo, undoNoteKey } from './useUndo'

/**
 * The door.
 *
 * Everything on this screen is arranged around one fact: there is a queue
 * behind the person in front of you, and you get about half a second to read
 * the answer. So the verdict is a full-width card at thumb height with an icon,
 * a name at display size, and a buzz — and the camera never stops for it.
 *
 * A scan is written to an on-device queue before it is sent and cleared when it
 * lands. It is not a fallback after a failure: a request that hangs for thirty
 * seconds in a basement would be lost in between.
 */

const COOLDOWN_MS = 2200

export function ScannerScreen() {
  const { eventId: id = '' } = useParams()
  return (
    <DoorSession id={id} backTo={'/junta'}>
      {(identity) => <ScannerDoor key={id} id={id} identity={identity} />}
    </DoorSession>
  )
}

function ScannerDoor({ id, identity }: { readonly id: string; readonly identity: DoorIdentity }) {
  const { t } = useTranslation()
  const { onClick: onBack } = useBack('/junta')

  const roster = useQuery({
    queryKey: doorKeys.roster(id),
    queryFn: () => fetchRoster(id),
    enabled: id !== '',
    refetchInterval: 30_000,
  })

  const videoRef = useRef<HTMLVideoElement>(null)
  const [outcome, setOutcome] = useState<DoorOutcome | null>(null)
  const [displaced, setDisplaced] = useState<DoorOutcome | null>(null)
  const lastToken = useRef<{ value: string; at: number } | null>(null)
  const latestRequest = useRef<string | null>(null)
  const queue = useQueue()
  const { refresh: refreshQueue } = queue
  const notice = queueNotice(queue)
  // The same QR stays in front of the lens for a second or two after it is
  // read. Without this the card would flicker through four identical scans and
  // the person would not know whether they were in.
  const onCode = useCallback(
    (value: string) => {
      const now = Date.now()
      const previous = lastToken.current
      if (previous !== null && previous.value === value && now - previous.at < COOLDOWN_MS) return
      lastToken.current = { value, at: now }

      const request = {
        clientRequestId: crypto.randomUUID(),
        eventId: id,
        qrToken: value,
        userId: null,
      }

      // The camera does not wait for an answer, so on a slow night two can be
      // in flight at once. The card belongs to whoever was scanned last: an
      // older answer arriving late would put somebody else's name over the
      // person standing there. What the older one said is not thrown away,
      // though. If it asks for something — not a member, already in, not
      // signed up — it goes on the line above the card; a plain "in" has
      // nothing to say, and one that never arrived is in the queue count.
      // The line belongs to the scan in between, so a new scan clears it.
      latestRequest.current = request.clientRequestId
      const isLatest = () => latestRequest.current === request.clientRequestId
      setDisplaced(null)

      void scan(request)
        .then((result) => {
          void roster.refetch()
          const sent: DoorOutcome = { kind: 'sent', request, result }
          if (!isLatest()) {
            if (displacedWorthSaying(sent)) setDisplaced(sent)
            return
          }
          setOutcome(sent)
          buzz(SCAN_PRESENTATION[result.status].haptic)
        })
        .catch((cause: unknown) => {
          // Queued, not lost. The person walks in either way, so the card says
          // what actually happened rather than telling the junta to try again.
          // Unless it is not queued at all, which is the one a later scan must
          // not bury: it is in no count and nothing will send it.
          const failed = outcomeFromFailure(request, cause)
          if (!isLatest()) {
            if (displacedWorthSaying(failed)) setDisplaced(failed)
            return
          }
          setOutcome(failed)
          buzz(presentationOf(failed).haptic)
        })
        .finally(refreshQueue)
    },
    [id, roster, refreshQueue],
  )

  // A card that said "saved" is redrawn when the flush brings the answer.
  useSettled((answer) => {
    setOutcome((previous) => (previous === null ? null : settleOutcome(previous, answer)))
    setDisplaced((previous) => (previous === null ? null : settleOutcome(previous, answer)))
    void roster.refetch()
  })

  const camera = useCamera(videoRef, onCode)

  // The wrong person, with a queue behind you. Undoing needs the roster back
  // — they stop being checked in — and the queue count back, because an undo
  // of something that never left removes an entry from it.
  const afterUndo = useCallback(() => {
    void roster.refetch()
    refreshQueue()
  }, [roster, refreshQueue])
  const undoLast = useUndo(outcome, afterUndo)

  const names = useMemo(
    () => new Map((roster.data ?? []).map((row) => [row.user_id, row.nombre])),
    [roster.data],
  )

  const checkedIn = roster.data?.filter((r) => r.checked_in).length ?? 0
  const expected = roster.data?.filter((r) => r.estado === 'si' || r.checked_in).length ?? 0

  return (
    <main className="relative flex min-h-dvh flex-col bg-[var(--ds-bg-door)] text-fg">
      <video
        ref={videoRef}
        playsInline
        muted
        // Decorative: the verdict is announced by the card, not by the picture.
        aria-hidden="true"
        className="absolute inset-0 size-full object-cover opacity-90"
      />
      <div aria-hidden="true" className="door-scrim absolute inset-0" />

      <header className="relative z-10 pt-[max(calc(var(--ds-safe-top)+8px),12px)]">
        <div className="flex items-center gap-6 bg-[var(--ds-scrim-bar)] px-8 py-4">
          <Link
            to="/junta"
            onClick={onBack}
            aria-label={t('actions.close')}
            className="flex size-[56px] flex-none items-center justify-center rounded-full bg-[var(--ds-scrim-chip)] text-xl font-bold text-fg no-underline"
          >
            <span aria-hidden="true">✕</span>
          </Link>
          <DoorEvent identity={identity} />
        </div>

        <div className="mx-8 mt-6 flex flex-wrap items-center justify-between gap-x-6 gap-y-2 rounded-[10px] bg-[var(--ds-scrim-chip)] px-7 py-5">
          <p className="text-md font-bold">
            {t('door.checkedIn', { count: checkedIn, total: expected })}
          </p>
          {notice === null ? null : (
            <p className="flex items-center gap-3 text-sm font-bold text-[var(--ds-warning-deep)]">
              <span
                aria-hidden="true"
                className="size-[8px] flex-none animate-pulse rounded-full bg-[var(--ds-warning-deep)]"
              />
              {t(notice.key, notice.params)}
            </p>
          )}
        </div>

        <HeldScans
          rows={queue.held.filter((row) => row.eventId === id)}
          names={names}
          priceCents={identity.priceCents}
          onChange={refreshQueue}
          className="mx-8 mt-4 bg-[var(--ds-scrim-chip)] px-7 pt-5 pb-2"
        />
      </header>

      <div className="relative z-10 flex flex-1 flex-col items-center justify-center px-[var(--ds-gutter)]">
        {camera.error === null ? (
          <>
            <Reticle compact={outcome !== null} />
            <p
              className={`mt-8 text-center text-sm text-fg-secondary [text-wrap:pretty] ${outcome === null ? '' : '[@media(max-height:650px)]:sr-only'}`}
            >
              {t('door.aim')}
            </p>
          </>
        ) : (
          // El missatge ja apunta a l'alta pel nom, que és el botó del peu. El
          // que faltava era poder tornar-hi a provar: fins ara l'error es
          // quedava fins que algú sortia de la pantalla, amb cua al davant.
          <>
            <p
              role="alert"
              className="max-w-[280px] text-center text-lg font-bold text-warning [text-wrap:pretty]"
            >
              {t(`door.camera.${camera.error}`, { app: brand.shortName })}
            </p>
            <button
              type="button"
              onClick={camera.retry}
              className="mt-7 min-h-[44px] px-4 text-md font-bold text-brand-label"
            >
              {t('actions.retry')}
            </button>
          </>
        )}
      </div>

      {displaced === null ? null : (
        <DisplacedLine outcome={displaced} priceCents={identity.priceCents} />
      )}

      {outcome === null ? null : (
        // El preu, i null mentre no hagi arribat: la targeta no ha de dir que
        // ningú deu res fins que sap que hi ha alguna cosa a deure.
        <Verdict outcome={outcome} undo={undoLast} priceCents={identity.priceCents} />
      )}

      <footer className="relative z-10 border-t border-surface-5 bg-[var(--ds-scrim-bar)] px-8 pt-7 pb-[calc(var(--ds-safe-bottom)+16px)] backdrop-blur-[14px]">
        <ButtonLink to={`/junta/alta/${id}`} size="lg" className="no-underline">
          {t('door.manual')}
        </ButtonLink>
        {typeof navigator.vibrate === 'function' ? (
          <p className="mt-5 text-right text-sm-lo font-bold text-fg-secondary">
            {t('door.buzzes')}
          </p>
        ) : null}
      </footer>
    </main>
  )
}

/** The four corners from the prototype. No box, so nothing hides the picture. */
function Reticle({ compact }: { readonly compact: boolean }) {
  // Keep guiding the next scan without pushing the current verdict off a short screen.
  const corner = `absolute size-[46px] border-fg ${compact ? '[@media(max-height:650px)]:size-[22px]' : ''}`
  return (
    <div
      aria-hidden="true"
      className={`relative aspect-square w-full max-w-[min(250px,40dvh)] ${compact ? '[@media(max-height:650px)]:max-w-[96px]' : ''}`}
    >
      <span className={`${corner} top-0 left-0 rounded-tl-[8px] border-t-4 border-l-4`} />
      <span className={`${corner} top-0 right-0 rounded-tr-[8px] border-t-4 border-r-4`} />
      <span className={`${corner} bottom-0 left-0 rounded-bl-[8px] border-b-4 border-l-4`} />
      <span className={`${corner} right-0 bottom-0 rounded-br-[8px] border-r-4 border-b-4`} />
    </div>
  )
}

function Verdict({
  outcome,
  undo,
  priceCents,
}: {
  readonly outcome: DoorOutcome
  readonly undo: Undo
  readonly priceCents: number | null
}) {
  const { t } = useTranslation()
  const shown = presentationOf(outcome)
  const result = outcome.kind === 'sent' ? outcome.result : null
  const nombre = result?.nombre ?? t('door.unknownPerson')
  const undoNote = undoNoteKey(undo.state, undo.error)

  // An undone card must stop claiming the person is in. Leaving the green
  // "ja és dins" and the points above a line saying the opposite is the
  // failure this whole screen is built to avoid: at a glance you read the
  // colour and the headline, and both would be lying.
  const gone = undo.state === 'undone' || undo.state === 'dropped'
  const tone = gone ? 'var(--ds-text-secondary)' : toneVar(shown.tone)

  // Quines paraules hi van: viu a `verdict.ts`, que es pot provar sense càmera.
  const words = verdictText(shown, result, { gone, undoNote, priceCents })
  const detail = words.detail.map((p) => t(p.key, p.params)).join(' · ')
  const headline = t(words.headlineKey, { nombre })
  const noteKey = words.actionKey

  return (
    <div
      role="status"
      aria-live="assertive"
      style={{ color: tone, borderColor: tone }}
      className="relative z-10 mx-8 mb-8 flex items-center gap-7 border-l-[5px] bg-[var(--ds-scrim-bar)] px-8 py-8 backdrop-blur-[14px]"
    >
      <ScanGlyph icon={shown.icon} />
      <div className="min-w-0 flex-1">
        <p className="display text-d-sm leading-tight [overflow-wrap:anywhere] [text-wrap:balance]">
          {nombre}
        </p>
        <p className="mt-4 text-lg font-bold">{headline}</p>
        {detail === '' ? null : (
          <p className="mt-2 text-sm opacity-85 [text-wrap:pretty]">{detail}</p>
        )}
        {noteKey === null ? null : (
          <p className="mt-2 text-sm text-fg-secondary [text-wrap:pretty]">
            {t(noteKey, { nombre })}
          </p>
        )}
      </div>
      {undo.run === null ? null : (
        <button
          type="button"
          onClick={undo.run}
          disabled={undo.state === 'busy'}
          // The prototype's control, from the manual list: uppercase, small
          // and set apart, so it never competes with the name for the glance
          // you get. Padded up to a thumb rather than left at its 16px height.
          className="-mr-4 flex min-h-[44px] flex-none items-center px-4 text-[13px] font-extrabold tracking-[0.06em] uppercase"
          style={{ color: tone }}
        >
          {undo.state === 'busy' ? t('door.undoing') : t('actions.undo')}
        </button>
      )}
    </div>
  )
}

/**
 * What an earlier scan said, once the card belongs to somebody else.
 *
 * One line in the earlier verdict's colour, above the card and smaller than
 * it, so the glance still lands on the person in front. No undo: the card's
 * button is for the card, and what this line asks for is somebody walking
 * over, not a tap.
 */
function DisplacedLine({
  outcome,
  priceCents,
}: {
  readonly outcome: DoorOutcome
  readonly priceCents: number | null
}) {
  const { t } = useTranslation()
  const shown = presentationOf(outcome)
  const result = outcome.kind === 'sent' ? outcome.result : null
  const nombre = result?.nombre
  const verdict = t(statusWords(shown, result, priceCents).headlineKey, {
    nombre: nombre ?? t('door.unknownPerson'),
  })
  const tone = toneVar(shown.tone)

  return (
    <p
      role="status"
      style={{ color: tone, borderColor: tone }}
      className="relative z-10 mx-8 mb-4 border-l-[3px] bg-[var(--ds-scrim-bar)] px-7 py-5 text-sm font-bold backdrop-blur-[14px] [text-wrap:pretty]"
    >
      {nombre === undefined
        ? t('door.displacedUnknown', { verdict })
        : t('door.displaced', { nombre, verdict })}
    </p>
  )
}

function buzz(pattern: readonly number[]): void {
  // Absent on iOS Safari, which is most of the phones this runs on. The icon
  // and the card are the signal; the buzz is the bonus.
  if (typeof navigator.vibrate === 'function') navigator.vibrate([...pattern])
}
