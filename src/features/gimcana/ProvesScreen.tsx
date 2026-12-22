import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { type ComponentProps, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'

import { eventKeys, fetchEvent } from '@/features/event/api'
import { JuntaHeader } from '@/features/junta/JuntaHeader'
import { useAvailability } from '@/lib/useAvailability'
import { SendNote } from '@/features/shell/SendNote'

import { errorKey } from '@/lib/errors'
import { Button } from '@/ui/Button/Button'
import { Nota } from '@/ui/Nota/Nota'

import {
  fetchBoard,
  fetchGimcana,
  fetchTeams,
  type GimcanaTeam,
  gimcanaKeys,
  pickTeam,
} from './api'
import { teamName } from './teamName'
import { useProvesQueue } from './useProvesQueue'

/**
 * Les proves d'una nit.
 *
 * L'ESTAT D'UNA PROVA ÉS DEL TEU EQUIP, no teu. Si un company ja l'ha feta, ja
 * està feta: cinc persones enviant la mateixa foto no multipliquen els punts, i
 * la pantalla ho ha de dir abans que algú perdi deu minuts fent-la.
 *
 * I DIU QUANTES N'HI HA A LA CUA. La junta valida abans de puntuar —decisió
 * presa— i el cost és que el marcador va un pas enrere. Amagar-ho faria que
 * semblés que la teva prova s'ha perdut; dir-ho fa que s'entengui.
 */

const GUTTER = 'px-[var(--ds-gutter)]'
const ROW = 'flex items-center gap-5 border-b border-surface-4 py-7 px-[var(--ds-gutter)]'

export function ProvesScreen() {
  const { t } = useTranslation()
  const { id = '' } = useParams()
  const client = useQueryClient()

  useProvesQueue()

  const event = useQuery({
    queryKey: eventKeys.one(id),
    queryFn: () => fetchEvent(id),
    enabled: id !== '',
  })

  const gimcana = useQuery({
    queryKey: gimcanaKeys.one(id),
    queryFn: () => fetchGimcana(id),
    enabled: id !== '',
    // La cua es mou mentre mires: la junta valida al costat.
    refetchInterval: 20_000,
  })

  // Sense xarxa la consulta es posa en pausa i no falla. A la casa rural, que
  // és on es juga, «Un segon…» era el que es veia fins que tornava la cobertura.
  const view = useAvailability(gimcana)

  const open = gimcana.data?.estat === 'oberta' ? gimcana.data : null

  // Canviar d'equip torna a obrir la llista amb el teu marcat. Només s'ofereix
  // quan el servidor diu que es pot (`pots_canviar`), que és el mateix que
  // comprovarà `pick_team`: un botó que després diu que no és pitjor que cap.
  const [changing, setChanging] = useState(false)
  const picking =
    open !== null && open.mena_equips === 'lliure' && (open.equip === null || changing)

  const board = useQuery({
    queryKey: gimcanaKeys.board(open?.id ?? ''),
    queryFn: () => fetchBoard(open?.id ?? ''),
    enabled: open !== null,
  })

  return (
    <main className="with-tabbar min-h-dvh bg-app">
      <JuntaHeader
        viaHistory
        to={`/esdeveniment/${id}`}
        label={event.data?.titulo ?? t('gimcana.back')}
        title={t('gimcana.title')}
      />

      {view.loading ? (
        <p className={`py-8 text-fg-muted ${GUTTER}`}>{t('state.loading')}</p>
      ) : view.unavailable ? (
        <Buida
          alerta
          titol={t(view.messageKey)}
          accio={
            <Button variant="secondary" onClick={view.retry}>
              {t('actions.retry')}
            </Button>
          }
        />
      ) : gimcana.data?.estat === 'no_hi_es' ? (
        <Buida titol={t('gimcana.none')} />
      ) : gimcana.data?.estat === 'tancada' ? (
        <Buida titol={t('gimcana.closed')} />
      ) : open === null ? null : picking ? (
        <TeamPicker
          gimcanaId={open.id}
          current={open.equip}
          onPicked={() => {
            setChanging(false)
            void client.invalidateQueries({ queryKey: gimcanaKeys.all() })
          }}
          onStay={() => {
            setChanging(false)
          }}
        />
      ) : open.equip === null ? (
        // Mode junta (o un sorteig encara per fer): no es tria, s'espera. La
        // consulta es refresca cada vint segons, o sigui que quan la junta et
        // posa en un equip, aquesta pantalla canvia sola.
        <Buida titol={t('gimcana.wait.title')}>{t('gimcana.wait.lead')}</Buida>
      ) : (
        <>
          {/* Amb qui jugues i quant portes, sempre a la vista: és el que fa que
              una prova qualsevol sigui una prova per a algú. */}
          <div
            data-tinta="vermell"
            className="flex items-center gap-6 bg-[var(--paper)] px-[var(--ds-gutter)] py-6 text-[var(--lletra)]"
          >
            <div className="min-w-0 flex-1">
              <p className="display text-d-s [text-wrap:balance]">
                {t('gimcana.playingWith', { team: teamName(open.equip, 0, t) })}
              </p>
              <p className="mt-2 text-md font-semibold [text-wrap:pretty]">
                {t('gimcana.doneTonight', {
                  count: open.proves.filter((p) => p.estat === 'validada').length,
                })}
              </p>
            </div>
            <p className="tabular display flex-none text-d-xl leading-[0.8]">
              {String(board.data?.find((r) => r.meu)?.punts ?? 0)}
            </p>
          </div>

          {/* Qui s'ha equivocat ho ha de poder arreglar. Mentre no ha enviat
              res, sol; després, només la junta, i la pantalla ho diu. En mode
              escoles l'equip és la teva escola i no hi ha res a canviar aquí. */}
          {open.pots_canviar === true ? (
            <div className={GUTTER}>
              <button
                type="button"
                onClick={() => {
                  setChanging(true)
                }}
                className="-ml-2 mt-3 inline-flex min-h-[44px] items-center px-2 text-md font-bold text-brand-label"
              >
                {t('gimcana.change')}
              </button>
            </div>
          ) : open.mena_equips !== 'escoles' ? (
            <p className={`mt-4 text-sm-lo text-fg-muted-lo [text-wrap:pretty] ${GUTTER}`}>
              {t('gimcana.wrongTeam')}
            </p>
          ) : null}

          <ul className="mt-3">
            {open.proves.map((p) => (
              <li key={p.id}>
                {p.estat === 'validada' || p.estat === 'pendent' ? (
                  <div className={ROW}>
                    <div className="min-w-0 flex-1">
                      <p className="text-xl font-bold [text-wrap:pretty]">{p.titol}</p>
                      <p className="mt-1 text-md text-fg-muted [text-wrap:pretty]">
                        {p.estat === 'validada' && p.qui !== null
                          ? t('gimcana.sentBy', { name: p.qui })
                          : t('gimcana.juntaLooking')}
                      </p>
                    </div>
                    <div className="flex-none text-right">
                      {p.estat === 'validada' ? (
                        <>
                          <p className="tabular display text-d-sm text-success">+{p.punts}</p>
                          <p className="mt-1 text-sm font-bold text-success">
                            {t('gimcana.state.validada')}
                          </p>
                        </>
                      ) : (
                        <p className="text-sm-lo font-bold text-[var(--ds-warning-deep)]">
                          {t('gimcana.state.pendent')}
                        </p>
                      )}
                    </div>
                  </div>
                ) : (
                  <Link
                    to={`/esdeveniment/${id}/gimcana/${p.id}`}
                    className={`${ROW} no-underline`}
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-xl font-bold text-fg [text-wrap:pretty]">{p.titol}</p>
                      <p className="mt-1 text-md text-fg-muted [text-wrap:pretty]">
                        {p.estat === 'rebutjada'
                          ? t('gimcana.tryAgain')
                          : t('gimcana.worth', { n: p.punts })}
                      </p>
                    </div>
                    <span aria-hidden="true" className="flex-none text-2xl text-fg-muted-lo">
                      ›
                    </span>
                  </Link>
                )}
              </li>
            ))}
          </ul>

          <div className={`pt-8 pb-10 ${GUTTER}`}>
            <Link
              to={`/esdeveniment/${id}/gimcana/marcador`}
              className="flex min-h-[60px] items-center justify-between gap-5 bg-surface-3 px-7 py-6 text-fg no-underline"
            >
              <span className="min-w-0">
                <span className="block text-lg font-bold">{t('gimcana.boardLink')}</span>
                <span className="tabular mt-1 block text-sm-lo text-fg-muted-lo">
                  {(board.data ?? [])
                    .slice(0, 3)
                    .map((r, i) => `${teamName(r, i, t)} ${String(r.punts)}`)
                    .join(' · ')}
                </span>
              </span>
              <span aria-hidden="true" className="flex-none text-2xl text-fg-muted-lo">
                ›
              </span>
            </Link>
            <p className="mt-6 text-sm-lo text-fg-muted-lo [text-wrap:pretty]">
              {t('gimcana.rule')}
            </p>
            {open.a_la_cua > 0 ? (
              <p className="tabular mt-3 text-sm-lo font-bold text-[var(--ds-warning-deep)]">
                {t('gimcana.inQueue', { count: open.a_la_cua })}
              </p>
            ) : null}
          </div>
        </>
      )}
    </main>
  )
}

/** Una nota a la paret, amb l'aire que té aquí. */
function Buida(props: ComponentProps<typeof Nota>) {
  return (
    <div className="px-[12px] pt-9">
      <Nota {...props} />
    </div>
  )
}

/**
 * Triar equip, quan la gimcana és de les que se'ls fan ells.
 *
 * L'única pantalla dels quatre modes que demana res: als altres tres, o l'equip
 * surt del teu perfil, o te l'ha posat la junta, o te l'ha tocat el sorteig.
 *
 * TAMBÉ PER CANVIAR, amb el teu equip marcat i una sortida per quedar-t'hi.
 * Abans la llista només sortia a qui no tenia equip, i el text que deia «el
 * pots canviar» prometia un botó que no existia.
 */
function TeamPicker({
  gimcanaId,
  current,
  onPicked,
  onStay,
}: {
  readonly gimcanaId: string
  /** L'equip on ja ets, quan la llista s'obre per canviar. */
  readonly current: GimcanaTeam | null
  readonly onPicked: () => void
  readonly onStay: () => void
}) {
  const { t } = useTranslation()

  const teams = useQuery({
    queryKey: gimcanaKeys.teams(gimcanaId),
    queryFn: () => fetchTeams(gimcanaId),
  })

  const pick = useMutation({
    mutationFn: (equipId: string) => pickTeam(equipId),
    // `ple`, `ja_has_enviat` i `no_es_tria` arriben com a èxit i no ho són: la
    // llista es queda oberta i diu per què.
    onSuccess: (estat) => {
      if (estat === 'fet') onPicked()
    },
  })

  return (
    <div className={`pt-8 pb-10 ${GUTTER}`}>
      <h2 className="display text-d-s [text-wrap:balance]">
        {current === null ? t('gimcana.pick.title') : t('gimcana.pick.changeTitle')}
      </h2>
      <p className="mt-4 text-sm text-fg-muted [text-wrap:pretty]">{t('gimcana.pick.lead')}</p>

      <div className="mt-7 grid gap-4">
        {(teams.data ?? []).map((team, i) => {
          const mine = current !== null && team.id === current.id
          return (
            <button
              key={team.id}
              type="button"
              aria-pressed={mine}
              disabled={pick.isPending}
              onClick={() => {
                // Tornar a triar el teu és quedar-s'hi: no cal anar al servidor.
                if (mine) onStay()
                else pick.mutate(team.id)
              }}
              className={
                'flex min-h-[56px] items-center justify-between gap-5 px-8 py-6 text-left disabled:opacity-60 ' +
                (mine
                  ? 'border-0 bg-brand-cta text-on-brand'
                  : 'border-0 bg-transparent text-fg shadow-[inset_0_0_0_2px_currentColor]')
              }
            >
              <span className="min-w-0 text-xl font-bold [text-wrap:pretty]">
                {teamName(team, i, t)}
                {mine ? (
                  <span className="ml-3 text-md font-semibold">{t('gimcana.yours')}</span>
                ) : null}
              </span>
              <span className="tabular flex-none text-md font-semibold">
                {t('gimcana.pick.people', { count: team.quants })}
              </span>
            </button>
          )
        })}
      </div>

      {current === null ? null : (
        <button
          type="button"
          onClick={onStay}
          disabled={pick.isPending}
          className="-ml-2 mt-5 inline-flex min-h-[44px] items-center px-2 text-md font-bold text-fg-muted disabled:opacity-60"
        >
          {t('gimcana.pick.stay', { team: teamName(current, 0, t) })}
        </button>
      )}

      {/* Triar equip sense xarxa es posava en pausa i els botons es quedaven
          apagats sense dir res, a la casa rural, que és on es tria. */}
      <SendNote send={pick} className="mt-5" />

      {pick.data === 'ple' ? (
        <p role="alert" className="mt-5 text-md font-bold text-warning [text-wrap:pretty]">
          {t('gimcana.pick.full')}
        </p>
      ) : pick.data === 'ja_has_enviat' ? (
        <p role="alert" className="mt-5 text-md font-bold text-warning [text-wrap:pretty]">
          {t('gimcana.pick.alreadySent')}
        </p>
      ) : pick.data === 'no_es_tria' || pick.data === 'no_hi_es' ? (
        <p role="alert" className="mt-5 text-md font-bold text-warning [text-wrap:pretty]">
          {t('gimcana.pick.changed')}
        </p>
      ) : null}
      {pick.isError ? (
        <p role="alert" className="mt-5 text-md font-bold text-error [text-wrap:pretty]">
          {t(errorKey(pick.error))}
        </p>
      ) : null}
    </div>
  )
}
