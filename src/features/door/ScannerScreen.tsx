import { useQuery } from '@tanstack/react-query'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'

import { brand } from '@/config/brand'
import { toLocale } from '@/i18n/locales'
import { useBack } from '@/lib/useBack'
import { Titol } from '@/ui/Cartell/Titol'
import { move } from '@/ui/motion'

import {
  type DoorOutcome,
  type ScanRequest,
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
import {
  displacedWorthSaying,
  isSaved,
  keepDisplaced,
  owes,
  shownOf,
  verdictFill,
  verdictText,
} from './verdict'
import { useCamera } from './useCamera'
import { queueNotice, useQueue, useSettled } from './useQueue'
import { type Undo, useUndo, undoNoteKey } from './useUndo'
import { useWaitlisted } from './useWaitlisted'
import { useWakeLock } from './useWakeLock'

/**
 * La porta.
 *
 * Tot el que hi ha en aquesta pantalla s'ordena al voltant d'un fet: hi ha una
 * cua darrere la persona que tens davant, i tens mig segon per llegir la
 * resposta. Per això el veredicte ocupa la meitat de la pantalla, pintat del
 * color de la resposta, amb una icona, el nom tan gran com càpiga, i una
 * vibració; i la càmera mai no s'atura per això. Res no es mou tret per dir
 * que hi ha alguna cosa nova.
 *
 * Un escaneig s'escriu a una cua del dispositiu abans d'enviar-se i s'esborra
 * quan arriba. No és un pla de reserva després d'una fallada: una petició que
 * es queda penjada trenta segons en un soterrani es perdria pel mig.
 */

const COOLDOWN_MS = 2200
/** Més curta que qualsevol veredicte: només diu que el QR s'ha llegit. */
const READ_BUZZ = [20]

/** La targeta és d'una petició. Sense resultat, encara s'està mirant. */
interface Card {
  readonly request: ScanRequest
  readonly outcome: DoorOutcome | null
}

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

  const waitlisted = useWaitlisted(roster.data)
  const videoRef = useRef<HTMLVideoElement>(null)
  const [card, setCard] = useState<Card | null>(null)
  const outcome = card?.outcome ?? null
  const [displaced, setDisplaced] = useState<DoorOutcome | null>(null)
  const lastToken = useRef<{
    value: string
    at: number
    lost: boolean
    pending: boolean
  } | null>(null)
  const latestRequest = useRef<string | null>(null)
  const queue = useQueue()
  const { refresh: refreshQueue } = queue
  const notice = queueNotice(queue)
  // El mateix QR es queda davant de la lent un o dos segons després de llegir-se.
  // Sense això la targeta parpellejaria amb quatre escaneigs idèntics i la
  // persona no sabria si ja era dins.
  const onCode = useCallback(
    (value: string) => {
      const now = Date.now()
      const previous = lastToken.current
      // Mentre no hi ha resposta, tornar-lo a llegir només faria que la segona
      // petició digués «ja fet servir» d'algú que acaba d'entrar.
      if (
        previous !== null &&
        previous.value === value &&
        (previous.pending || now - previous.at < COOLDOWN_MS)
      ) {
        // Vist un altre cop, així que no ha marxat: l'espera torna a començar.
        // Si es comptés des de la primera lectura, algú que aixequés el mòbil
        // durant dos segons veuria com el seu verd es convertia en «ja usat».
        if (!previous.lost) previous.at = now
        return
      }
      const token = { value, at: now, lost: false, pending: true }
      lastToken.current = token

      const request = {
        clientRequestId: crypto.randomUUID(),
        eventId: id,
        qrToken: value,
        userId: null,
      }

      // La càmera no espera la resposta, així que n'hi pot haver dues en vol. La
      // targeta és de qui s'ha escanejat per últim, i mentre no se sàpiga res
      // d'ell no ensenya res del d'abans. Una resposta que arriba tard va a la
      // línia de sobre, amb el seu nom. La línia és de l'escaneig del mig, així
      // que un escaneig nou la neteja.
      latestRequest.current = request.clientRequestId
      const isLatest = () => latestRequest.current === request.clientRequestId
      setCard({ request, outcome: null })
      setDisplaced(null)
      buzz(READ_BUZZ)

      const arrived = (answer: DoorOutcome) => {
        if (!isLatest()) {
          if (displacedWorthSaying(answer)) setDisplaced((shown) => keepDisplaced(shown, answer))
          return
        }
        setCard({ request, outcome: answer })
        buzz(shownOf(answer, waitlisted).haptic)
      }

      void scan(request)
        .then((result) => {
          void roster.refetch()
          arrived({ kind: 'sent', request, result })
        })
        .catch((cause: unknown) => {
          // En cua, no perduda. La persona entra de totes dues maneres, així que la
          // targeta diu el que va passar de veritat i no diu a la junta que ho
          // torni a provar. Excepte si no és a la cua de cap manera: aquest és
          // el que un escaneig posterior no ha d'enterrar, perquè no és a cap
          // comptador i ningú no l'enviarà.
          const failed = outcomeFromFailure(request, cause)
          // Res no el va retenir, així que tenir el mateix QR davant ha de tornar a provar.
          if (failed.kind === 'unsaved') token.lost = true
          arrived(failed)
        })
        .finally(() => {
          token.pending = false
          refreshQueue()
        })
    },
    [id, roster, refreshQueue, waitlisted],
  )

  // Una targeta que deia «desat» es torna a dibuixar quan el buidatge
  // porti la resposta.
  useSettled((answer) => {
    setCard((previous) =>
      previous?.outcome == null
        ? previous
        : { ...previous, outcome: settleOutcome(previous.outcome, answer) },
    )
    void roster.refetch()
  })

  const camera = useCamera(videoRef, onCode)
  useWakeLock()

  // La persona equivocada, amb una cua darrere teu. Desfer-ho necessita que el
  // cens torni (deixen d'estar fitxats) i que el comptador de la cua torni,
  // perquè desfer una cosa que mai no va sortir en treu una entrada.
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
    <main className="flex h-dvh min-h-[520px] flex-col bg-[var(--ds-bg-door)] text-fg lg:mx-auto lg:h-[calc(100dvh-62px)] lg:max-w-[560px]">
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
          // Decoratiu: el veredicte l'anuncia la targeta, no la imatge.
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

      <DisplacedLine
        waitlisted={waitlisted}
        outcome={displaced}
        stray={undoLast.stray}
        priceCents={identity.priceCents}
      />

      {/* El preu, i null mentre no hagi arribat: la targeta no ha de dir que
          ningú deu res fins que sap que hi ha alguna cosa a deure. */}
      <Verdict
        eventId={id}
        request={card?.request.clientRequestId}
        outcome={outcome}
        undo={undoLast}
        priceCents={identity.priceCents}
        waitlisted={waitlisted}
        blind={camera.error !== null}
      />
    </main>
  )
}

const CORNERS = 'M4 24V4h20M76 4h20v20M96 76v20H76M24 96H4V76'

/** Les quatre cantonades. Sense caixa, perquè res no amagui la imatge. */
function Reticle() {
  return (
    <svg
      viewBox="0 0 100 100"
      fill="none"
      aria-hidden="true"
      className="max-h-[230px] min-h-0 flex-1"
    >
      {/* Fosc sobre clar: al darrere hi ha la pantalla en blanc d'algú. */}
      <path d={CORNERS} stroke="var(--ds-bg-door)" strokeWidth="6" />
      <path d={CORNERS} stroke="currentColor" strokeWidth="3" />
    </svg>
  )
}

/** Les paraules que omplen el panell quan el servidor encara no ha dit qui és. */
function bigWords(outcome: DoorOutcome): string {
  if (isSaved(outcome)) return 'door.big.unchecked'
  if (outcome.kind === 'unsaved') return 'door.big.notSaved'
  if (outcome.kind === 'sent' && outcome.result.status === 'not_a_member') return 'door.big.notOurs'
  return 'door.unknownPerson'
}

function Verdict({
  eventId,
  request,
  outcome,
  undo,
  priceCents,
  waitlisted,
  blind,
}: {
  /** Sense càmera no hi ha res per apuntar. */
  readonly blind: boolean
  readonly waitlisted: ReadonlySet<string>
  readonly eventId: string
  /** La petició de la targeta; sense res escanejat, cap. */
  readonly request: string | undefined
  /** Amb `request` i sense resultat, encara s'està mirant. */
  readonly outcome: DoorOutcome | null
  readonly undo: Undo
  readonly priceCents: number | null
}) {
  const { t, i18n } = useTranslation()
  const words = useRef<HTMLDivElement>(null)
  // Dues persones seguides poden tenir el mateix color i les mateixes paraules.
  // La sacsejada és el que diu que és una resposta nova, i a 120 ms ja s'ha
  // acabat abans de ser mirada.
  useEffect(() => {
    if (request === undefined) return
    move(words.current, [{ transform: 'translateY(6px)' }, { transform: 'none' }], {
      length: 'micro',
    })
  }, [request])

  const shown = outcome === null ? null : shownOf(outcome, waitlisted)
  const result = outcome?.kind === 'sent' ? outcome.result : null
  const nombre = result?.nombre ?? t('door.unknownPerson')
  const undoNote = undoNoteKey(undo.state, undo.error)

  // Una targeta desfeta no pot seguir afirmant que la persona és dins. Deixar el
  // verd «ja és dins» i els punts sobre una línia que diu el contrari és el
  // fracàs que tota aquesta pantalla vol evitar: d'un cop d'ull llegeixes el
  // color i el titular, i tots dos mentirien.
  const gone = undo.state === 'undone' || undo.state === 'dropped'
  const fill = outcome === null || shown === null ? null : verdictFill(outcome, gone, shown)

  // Quines paraules hi van: viu a `verdict.ts`, que es pot provar sense càmera.
  const text =
    shown === null
      ? null
      : verdictText(shown, result, {
          gone,
          undoNote,
          priceCents,
          locale: toLocale(i18n.language),
        })
  // El deute es llegeix d'un cop d'ull, amb la lletra gran.
  const debt = !gone && owes(result, priceCents) && shown?.admitted === true
  const detail = text?.detail.map((p) => t(p.key, p.params)).join(' · ') ?? ''

  return (
    <div
      style={
        fill === null
          ? undefined
          : { backgroundColor: `var(--ds-fill-${fill})`, color: `var(--ds-fill-${fill}-fg)` }
      }
      className={`flex min-h-[max(46svh,352px)] flex-none flex-col px-[var(--ds-gutter)] pt-7 pb-[calc(var(--ds-safe-bottom)+16px)] ${fill === null ? 'bg-surface-3' : ''}`}
    >
      {/* La regió no canvia mai; el de dins és nou a cada petició, que és el que fa
          que dos veredictes iguals es diguin tots dos. */}
      <div ref={words} role="status" aria-live="assertive" className="flex flex-1 flex-col">
        <div key={request ?? ''} className="flex flex-1 flex-col">
          {shown === null || text === null || outcome === null ? (
            request === undefined ? (
              blind ? null : (
                <>
                  <p className="text-2xl font-bold">{t('door.aim')}</p>
                  {typeof navigator.vibrate === 'function' ? (
                    <p className="mt-3 text-base text-fg-muted">{t('door.buzzes')}</p>
                  ) : null}
                </>
              )
            ) : (
              <div className="@container flex max-w-[480px] flex-1 flex-col justify-center py-5">
                <Titol as="p" text={t('door.checking')} alt={0.34} linies={2} />
              </div>
            )
          ) : (
            <>
              <p className="flex items-center gap-5 text-2xl leading-[1.15] font-bold">
                <ScanGlyph icon={shown.icon} />
                {/* Sense resposta, les paraules grosses de sota són el titular. */}
                {text.headlineKey === 'scanner.unchecked' ? null : (
                  <span
                    className={`min-w-0 [text-wrap:balance] ${debt ? 'display text-d-s leading-[1.05]' : ''}`}
                  >
                    {t(text.headlineKey, { nombre })}
                  </span>
                )}
              </p>
              <div className="@container flex max-w-[480px] flex-1 flex-col justify-center py-5">
                <Titol
                  as="p"
                  className="titol-porta"
                  text={result?.nombre ?? t(bigWords(outcome))}
                  alt={0.34}
                  linies={2}
                />
                {detail === '' ? null : (
                  <p className="mt-5 text-xl font-semibold [text-wrap:pretty]">{detail}</p>
                )}
                {text.actionKey === null ? null : (
                  <p
                    className={`${detail === '' ? 'mt-5' : 'mt-2'} text-lg leading-[1.3] font-semibold [text-wrap:pretty]`}
                  >
                    {t(text.actionKey, { nombre, ...text.actionParams })}
                  </p>
                )}
              </div>
            </>
          )}
        </div>
      </div>
      <div
        className={outcome === null ? 'grid flex-none pt-6' : 'grid flex-none grid-cols-2 gap-4'}
      >
        <Link
          to={`/junta/alta/${eventId}`}
          className="flex min-h-[60px] items-center justify-center px-5 text-center text-lg leading-[1.15] font-bold text-inherit no-underline shadow-[inset_0_0_0_2px_currentColor] [text-wrap:balance]"
        >
          {t('door.manual')}
        </Link>
        {outcome === null ? null : (
          <button
            type="button"
            onClick={undo.run ?? undefined}
            disabled={undo.run === null || undo.state === 'busy'}
            className="min-h-[60px] border-0 bg-transparent px-5 text-lg font-bold text-inherit shadow-[inset_0_0_0_2px_currentColor] disabled:opacity-40"
          >
            {undo.state === 'busy' ? t('door.undoing') : t('actions.undo')}
          </button>
        )}
      </div>
    </div>
  )
}

function buzz(pattern: readonly number[]): void {
  // No hi és a l'iOS Safari, que és la majoria de mòbils on corre això. La icona
  // i la targeta són el senyal; la vibració és el bonus.
  if (typeof navigator.vibrate === 'function') navigator.vibrate([...pattern])
}
