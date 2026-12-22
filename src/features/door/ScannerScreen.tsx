import { useQuery } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'

import { brand } from '@/config/brand'
import { SCAN_PRESENTATION, toneVar } from '@/design/states'
import { useBack } from '@/lib/useBack'
import { Titol } from '@/ui/Cartell/Titol'
import { move } from '@/ui/motion'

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
import { displacedWorthSaying, isSaved, statusWords, verdictFill, verdictText } from './verdict'
import { useCamera } from './useCamera'
import { queueNotice, useQueue, useSettled } from './useQueue'
import { type Undo, useUndo, undoNoteKey } from './useUndo'

/**
 * The door.
 *
 * Everything on this screen is arranged around one fact: there is a queue
 * behind the person in front of you, and you get about half a second to read
 * the answer. So the verdict is half the screen, painted the colour of the
 * answer, with an icon, the name as large as it fits, and a buzz — and the camera
 * never stops for it. Nothing here moves except to say that something is new.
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
  const lastToken = useRef<{ value: string; at: number; lost: boolean } | null>(null)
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
      if (previous !== null && previous.value === value && now - previous.at < COOLDOWN_MS) {
        // Seen again, so it has not gone away: the wait starts over. Counting from
        // the first read meant that somebody holding their phone up for two seconds
        // watched their own green turn into "already used".
        if (!previous.lost) previous.at = now
        return
      }
      lastToken.current = { value, at: now, lost: false }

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
          // Nothing kept it, so holding the same QR there has to try again.
          if (failed.kind === 'unsaved' && lastToken.current?.value === value)
            lastToken.current.lost = true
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
    <main className="flex h-dvh min-h-[520px] flex-col bg-[var(--ds-bg-door)] text-fg">
      <h1 className="sr-only">{t('door.backToScanner')}</h1>
      <header className="flex items-center gap-6 px-7 pt-[calc(var(--ds-safe-top-min)+2px)] pb-6">
        <Link
          to="/junta"
          onClick={onBack}
          aria-label={t('actions.close')}
          className="grid size-[56px] flex-none place-items-center bg-surface-6 text-3xl text-fg no-underline"
        >
          <span aria-hidden="true">✕</span>
        </Link>
        <DoorEvent identity={identity} />
        <p className="ml-auto flex-none text-right leading-none">
          <span className="sr-only">
            {t('door.checkedIn', { count: checkedIn, total: expected })}
          </span>
          <span aria-hidden="true" className="display tabular block text-d-lg leading-[0.8]">
            {checkedIn}/{expected}
          </span>
          <span aria-hidden="true" className="mt-3 block text-sm font-semibold">
            {t('door.areIn')}
          </span>
        </p>
      </header>

      {notice === null ? null : (
        <p className="bg-[var(--ds-fill-saved)] px-7 py-4 text-base font-bold text-[var(--ds-fill-saved-fg)]">
          {t(notice.key, notice.params)}
        </p>
      )}

      <HeldScans
        rows={queue.held.filter((row) => row.eventId === id)}
        names={names}
        priceCents={identity.priceCents}
        onChange={refreshQueue}
        className="px-7 pt-4 pb-3"
      />

      <div className="relative min-h-[84px] flex-1 overflow-hidden bg-surface-1">
        <video
          ref={videoRef}
          playsInline
          muted
          // Decorative: the verdict is announced by the card, not by the picture.
          aria-hidden="true"
          className="absolute inset-0 size-full object-cover"
        />
        <div aria-hidden="true" className="door-scrim absolute inset-0" />
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-6 px-[var(--ds-gutter)] py-6">
          {camera.error === null ? (
            <Reticle />
          ) : (
            // El missatge ja apunta a l'alta pel nom, que és el botó del peu. El
            // que faltava era poder tornar-hi a provar: fins ara l'error es
            // quedava fins que algú sortia de la pantalla, amb cua al davant.
            <>
              <p
                role="alert"
                className="max-w-[300px] text-center text-lg font-bold [text-wrap:pretty]"
              >
                {t(`door.camera.${camera.error}`, { app: brand.shortName })}
              </p>
              <button
                type="button"
                onClick={camera.retry}
                className="min-h-[48px] border-2 border-current bg-transparent px-8 text-lg font-bold"
              >
                {t('actions.retry')}
              </button>
            </>
          )}
        </div>
      </div>

      {displaced === null ? null : (
        <DisplacedLine outcome={displaced} priceCents={identity.priceCents} />
      )}

      {/* El preu, i null mentre no hagi arribat: la targeta no ha de dir que
          ningú deu res fins que sap que hi ha alguna cosa a deure. */}
      <Verdict eventId={id} outcome={outcome} undo={undoLast} priceCents={identity.priceCents} />
    </main>
  )
}

const CORNERS = 'M4 24V4h20M76 4h20v20M96 76v20H76M24 96H4V76'

/** The four corners. No box, so nothing hides the picture. */
function Reticle() {
  return (
    <svg
      viewBox="0 0 100 100"
      fill="none"
      aria-hidden="true"
      className="max-h-[230px] min-h-0 flex-1"
    >
      {/* Dark under light: what is behind it is somebody's white screen. */}
      <path d={CORNERS} stroke="var(--ds-bg-door)" strokeWidth="6" />
      <path d={CORNERS} stroke="currentColor" strokeWidth="3" />
    </svg>
  )
}

/** The words that fill the panel when the server has not said who it is. */
function bigWords(outcome: DoorOutcome): string {
  if (isSaved(outcome)) return 'door.big.saved'
  if (outcome.kind === 'unsaved') return 'door.big.notSaved'
  return 'door.unknownPerson'
}

function Verdict({
  eventId,
  outcome,
  undo,
  priceCents,
}: {
  readonly eventId: string
  /** Null fins que s'escaneja algú: el plafó hi és igual, i no salta res. */
  readonly outcome: DoorOutcome | null
  readonly undo: Undo
  readonly priceCents: number | null
}) {
  const { t } = useTranslation()
  const words = useRef<HTMLDivElement>(null)
  const request = outcome?.request.clientRequestId
  // Two people in a row can get the same colour and the same words. The nudge is
  // what says it is a new answer, and at 120 ms it is over before it is looked at.
  useEffect(() => {
    if (request === undefined) return
    move(words.current, [{ transform: 'translateY(6px)' }, { transform: 'none' }], {
      length: 'micro',
    })
  }, [request])

  const manual = (
    <Link
      to={`/junta/alta/${eventId}`}
      className="flex min-h-[60px] items-center justify-center px-5 text-center text-lg leading-[1.15] font-bold text-inherit no-underline shadow-[inset_0_0_0_2px_currentColor] [text-wrap:balance]"
    >
      {t('door.manual')}
    </Link>
  )
  const frame =
    'flex min-h-[max(46svh,352px)] flex-none flex-col px-[var(--ds-gutter)] pt-7 pb-[calc(var(--ds-safe-bottom)+16px)]'

  if (outcome === null) {
    return (
      <div className={`${frame} bg-surface-3`}>
        <p className="text-2xl font-bold">{t('door.aim')}</p>
        {typeof navigator.vibrate === 'function' ? (
          <p className="mt-3 text-base text-fg-muted">{t('door.buzzes')}</p>
        ) : null}
        <div className="mt-auto pt-6">{manual}</div>
      </div>
    )
  }

  const shown = presentationOf(outcome)
  const result = outcome.kind === 'sent' ? outcome.result : null
  const nombre = result?.nombre ?? t('door.unknownPerson')
  const undoNote = undoNoteKey(undo.state, undo.error)

  // An undone card must stop claiming the person is in. Leaving the green
  // "ja és dins" and the points above a line saying the opposite is the
  // failure this whole screen is built to avoid: at a glance you read the
  // colour and the headline, and both would be lying.
  const gone = undo.state === 'undone' || undo.state === 'dropped'
  const fill = verdictFill(outcome, gone)

  // Quines paraules hi van: viu a `verdict.ts`, que es pot provar sense càmera.
  const text = verdictText(shown, result, { gone, undoNote, priceCents })
  const detail = text.detail.map((p) => t(p.key, p.params)).join(' · ')

  return (
    <div
      style={{
        backgroundColor: `var(--ds-fill-${fill})`,
        color: `var(--ds-fill-${fill}-fg)`,
      }}
      className={frame}
    >
      <div ref={words} role="status" aria-live="assertive" className="flex flex-1 flex-col">
        <p className="flex items-center gap-5 text-2xl leading-[1.15] font-bold">
          <ScanGlyph icon={shown.icon} />
          <span className="min-w-0 [text-wrap:balance]">{t(text.headlineKey, { nombre })}</span>
        </p>
        <div className="@container flex max-w-[480px] flex-1 flex-col justify-center py-5">
          <Titol as="p" text={result?.nombre ?? t(bigWords(outcome))} alt={0.34} linies={2} />
          {detail === '' ? null : (
            <p className="mt-5 text-xl font-semibold [text-wrap:pretty]">{detail}</p>
          )}
          {text.actionKey === null ? null : (
            <p
              className={`${detail === '' ? 'mt-5' : 'mt-2'} text-lg leading-[1.3] font-semibold [text-wrap:pretty]`}
            >
              {t(text.actionKey, { nombre })}
            </p>
          )}
        </div>
      </div>
      <div className="grid flex-none grid-cols-2 gap-4">
        {manual}
        <button
          type="button"
          onClick={undo.run ?? undefined}
          disabled={undo.run === null || undo.state === 'busy'}
          className="min-h-[60px] border-0 bg-transparent px-5 text-lg font-bold text-inherit shadow-[inset_0_0_0_2px_currentColor] disabled:opacity-40"
        >
          {undo.state === 'busy' ? t('door.undoing') : t('actions.undo')}
        </button>
      </div>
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

  return (
    <p
      role="status"
      style={{ color: toneVar(shown.tone) }}
      className="flex-none bg-surface-2 px-[var(--ds-gutter)] py-5 text-base font-bold [text-wrap:pretty]"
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
