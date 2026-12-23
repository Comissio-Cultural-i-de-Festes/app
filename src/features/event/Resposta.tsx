import { useQueryClient } from '@tanstack/react-query'
import { Suspense, lazy, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import type { AnswersState } from '@/features/home/answer'
import type { EventSummary } from '@/features/home/summary'
import { oblidaFallada, useAnswer } from '@/features/home/useHome'
import type { Answer } from '@/lib/model'
import type { EventRow } from '@/lib/schema'
import { type Tira, Tires } from '@/ui/Cartell/Tires'
import { tintaDe } from '@/ui/Cartell/tinta'
import { Confirm } from '@/ui/Confirm/Confirm'

import { AnswerNote } from './AnswerNote'
import { meetingKeys } from './meetingApi'
import { type Perdua, perdues } from './perdues'
import { jaVista, marcaVista, useEsVeu } from './respostaALaVista'
import { eventTitle } from './title'
import { useDadesPosades } from './useDadesPosades'
import { esApuntat } from './viatger'

/**
 * Les mateixes tires a la paret i a la fitxa. La gran diu cua o sol·licitud quan toca.
 * Una reunió en té dues i no té resguard. El resguard només surt del sí d'aquesta
 * crida.
 */

const loadResguard = () => import('./Resguard')
const Resguard = lazy(loadResguard)

/** Quant es queda a la vista el que ha dit l'última resposta. */
const AVIS_MS = 4_500

type Dit = 'potser' | 'no' | 'cua' | 'demanada' | 'reunio' | 'reunioNo'

interface Props {
  readonly event: EventRow
  readonly summary: EventSummary
  readonly left: number | null
  readonly answers: AnswersState
  /** El lloc a la cua, ja escrit: «3r». */
  readonly position?: string | null
  /** El servidor diu que la plaça lliure és meva. */
  readonly meToca?: boolean
  /** Quanta gent hi ha a la cua, o `null` si no se sap. */
  readonly esperant?: number | null
  readonly onRetry: () => void
}

export function Resposta(props: Props) {
  const caixa = useRef<HTMLDivElement>(null)
  const esVeu = useEsVeu(caixa, props.event.id, props.answers === 'known')
  return (
    <div ref={caixa}>
      <Contesta {...props} esVeu={esVeu} />
    </div>
  )
}

function Contesta({
  event,
  summary,
  left,
  answers,
  position = null,
  meToca = false,
  esperant = null,
  onRetry,
  esVeu,
}: Props & { readonly esVeu: boolean }) {
  const { t } = useTranslation()
  const client = useQueryClient()
  const answer = useAnswer(event.id)
  const { mine } = summary
  const tinta = tintaDe(event.tipo)
  const reunio = event.tipo === 'reunio'

  const { falladaId } = answer
  const fallada = useRef(falladaId)
  useEffect(() => {
    fallada.current = falladaId
    if (falladaId !== null && esVeu) marcaVista(falladaId)
  }, [falladaId, esVeu])
  useEffect(
    () => () => {
      if (fallada.current !== null && jaVista(fallada.current))
        oblidaFallada(client, fallada.current)
    },
    [client],
  )

  const [dins, setDins] = useState(false)
  const [dit, setDit] = useState<Dit | null>(null)
  /** L'última resposta era agafar la plaça que em tocava. */
  const [agafant, setAgafant] = useState(false)
  /** Una resposta que faria perdre alguna cosa, esperant que es digui que sí. */
  const [dubte, setDubte] = useState<{
    readonly estado: Answer
    readonly perd: readonly Perdua[]
  } | null>(null)
  const dades = useDadesPosades(event.id, answers === 'known' && esApuntat(mine))
  useEffect(() => {
    if (dit === null) return
    const id = window.setTimeout(() => {
      setDit(null)
    }, AVIS_MS)
    return () => {
      window.clearTimeout(id)
    }
  }, [dit])

  if (answers !== 'known') {
    return (
      <div data-tinta={tinta} className="tires-caixa">
        <div className="tires" data-tires="1" aria-busy={answers === 'waiting'}>
          <div className="tira-forat">
            <div className="tira" />
            {answers === 'waiting' ? null : (
              // Un «Hi vaig» aquí podria trepitjar una llista d'espera o una
              // sol·licitud que no es veu: `set_attendance` reescriu la fila.
              <div
                role="status"
                className="absolute inset-0 flex items-center justify-between gap-5 px-8 pt-4 text-md font-semibold text-[var(--text)]"
              >
                <p className="[text-wrap:pretty]">{t('home.cta.unknown')}</p>
                <button
                  type="button"
                  onClick={onRetry}
                  className="min-h-[44px] flex-none text-md font-bold underline decoration-2 underline-offset-4"
                >
                  {t('actions.retry')}
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    )
  }

  // El mateix compte que fa la base: un sí nou va darrere de tots els que esperen.
  const full = left !== null && (esperant ?? 0) + 1 > left
  const request = event.cal_confirmacio && mine !== 'si'
  // Mentre s'envia segueix penjant, encara que la xarxa se'n vagi pel mig.
  const toca = mine === 'espera' && (meToca || (agafant && answer.enviant === 'si'))
  const espera = mine === 'espera' && !toca && !request
  const queues = full && !request && !toca && mine !== 'si'

  const siNoPots = t('tires.feta.siSub', { no: t(reunio ? 'meeting.no' : 'actions.no') })

  const si: Tira = reunio
    ? {
        id: 'si',
        text: t('meeting.yes'),
        pista: event.puntos > 0 ? t('meeting.points', { punts: event.puntos }) : undefined,
        feta: t('tires.feta.reunio'),
        nota: event.puntos > 0 ? t('tires.feta.reunioSub') : siNoPots,
      }
    : espera
      ? {
          id: 'si',
          text: t('event.ask.queue'),
          feta: t('tires.feta.cua'),
          nota: position === null ? undefined : t('tires.feta.cuaSub', { position }),
        }
      : mine === 'sollicitat'
        ? {
            id: 'si',
            text: t('tires.demana'),
            feta: t('tires.feta.demanada'),
            nota: t('tires.pista.demana'),
          }
        : {
            id: 'si',
            text: t(
              request
                ? 'tires.demana'
                : toca
                  ? 'tires.entra'
                  : queues
                    ? 'tires.cua'
                    : 'actions.yes',
            ),
            pista: t(
              request
                ? 'tires.pista.demana'
                : toca
                  ? 'tires.pista.toca'
                  : queues
                    ? 'tires.pista.cua'
                    : left !== null && esperant === null
                      ? 'tires.pista.siQueda'
                      : 'tires.pista.si',
            ),
            feta: t('tires.feta.si'),
            nota: siNoPots,
          }

  const feta =
    mine === 'si' || mine === 'asistio' || espera || mine === 'sollicitat'
      ? 'si'
      : mine === 'potser' || mine === 'no'
        ? mine
        : null

  const tria = (id: string) => {
    const estado = id as Answer
    const perd = perdues(mine, estado, full ? 0 : left, dades, event.cal_confirmacio)
    if (perd.length === 0) envia(estado)
    else {
      setDit(null)
      setDubte({ estado, perd })
    }
  }

  const envia = (estado: Answer) => {
    setDubte(null)
    setDit(null)
    setAgafant(toca && estado === 'si')
    // Es demana ara i no en confirmar-se: quan el servidor contesti, el resguard
    // ja hi és. Si no hi arriba, el cartell queda segellat igual.
    if (estado === 'si') void loadResguard().catch(() => undefined)
    answer.mutate(
      { eventId: event.id, estado, optimistic: false, titol: eventTitle(event.titulo) },
      {
        onSuccess: (result) => {
          if (reunio) void client.invalidateQueries({ queryKey: meetingKeys.roster(event.id) })
          if (result.estado === 'si') {
            if (reunio) setDit('reunio')
            else setDins(true)
          } else if (result.estado === 'espera') {
            setDit('cua')
          } else if (result.estado === 'sollicitat') setDit('demanada')
          else if (result.estado === 'no') setDit(reunio ? 'reunioNo' : 'no')
          else if (result.estado === 'potser') setDit('potser')
        },
      },
    )
  }

  return (
    <>
      <Tires
        nom={t(reunio ? 'meeting.canYou' : 'tires.nom')}
        tinta={tinta}
        tires={[
          si,
          ...(reunio
            ? []
            : [{ id: 'potser', text: t('actions.maybe'), feta: t('tires.feta.potser') }]),
          {
            id: 'no',
            text: t(reunio ? 'meeting.no' : 'actions.no'),
            feta: t(reunio ? 'tires.feta.reunioNo' : 'tires.feta.no'),
          },
        ]}
        feta={feta}
        enviant={answer.enviant}
        espera={t('tires.espera')}
        onTria={tria}
        avis={
          <>
            {dubte === null ? null : (
              <Pregunta
                perd={dubte.perd}
                onConfirm={() => {
                  envia(dubte.estado)
                }}
                onCancel={() => {
                  setDubte(null)
                }}
              />
            )}
            <AnswerNote answer={answer} />
            <p role="status" className={dit === null ? 'sr-only' : ''}>
              {dit === null ? '' : t(`tires.dit.${dit}`)}
            </p>
          </>
        }
      />
      {dins ? (
        <Suspense fallback={null}>
          <Resguard
            event={event}
            faces={summary.faces}
            going={Math.max(1, summary.going)}
            onClose={() => {
              setDins(false)
            }}
          />
        </Suspense>
      ) : null}
    </>
  )
}

/** «Segur?», sobre les tires, i només quan hi ha alguna cosa a perdre. */
function Pregunta({
  perd,
  onConfirm,
  onCancel,
}: {
  readonly perd: readonly Perdua[]
  readonly onConfirm: () => void
  readonly onCancel: () => void
}) {
  const { t } = useTranslation()
  const caixa = useRef<HTMLDivElement>(null)
  const surt = useRef(onCancel)
  useEffect(() => {
    surt.current = onCancel
  })
  // El focus hi va en obrir-se i torna a la tira en tancar-se: es pinta abans que les
  // tires, i qui no la veu no sabria que hi ha una pregunta.
  useEffect(() => {
    const tira = document.activeElement
    caixa.current?.focus()
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') surt.current()
    }
    window.addEventListener('keydown', tecla)
    return () => {
      window.removeEventListener('keydown', tecla)
      if (tira instanceof HTMLElement) tira.focus()
    }
  }, [])
  return (
    <div
      ref={caixa}
      role="group"
      tabIndex={-1}
      aria-labelledby="tires-pregunta"
      className="tires-pregunta"
    >
      <Confirm
        cta={t('tires.perd.cta')}
        cancel={t('actions.cancel')}
        onConfirm={onConfirm}
        onCancel={onCancel}
      >
        <p id="tires-pregunta" className="[text-wrap:pretty]">
          {perd.map((p) => t(`tires.perd.${p}`)).join(' ')}
        </p>
      </Confirm>
    </div>
  )
}
