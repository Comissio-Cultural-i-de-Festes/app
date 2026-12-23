import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'react-router'

import { fetchReported, galleryKeys } from '@/features/gallery/api'
import { fetchProposals, proposalKeys } from '@/features/proposals/api'
import { fetchPeriods, rankingKeys } from '@/features/ranking/api'
import { useUserId } from '@/features/session/useUserId'
import {
  formatDateLong,
  formatDateTime,
  formatDayRange,
  formatDayNumber,
  formatMonthShort,
  formatTime,
  formatWeekdayLong,
} from '@/i18n/format'
import { type Locale, toLocale } from '@/i18n/locales'
import type { EventRow } from '@/lib/schema'
import { useNow } from '@/lib/useNow'
import { Button, ButtonLink } from '@/ui/Button/Button'
import { Titol } from '@/ui/Cartell/Titol'
import { NavRow } from '@/ui/Row/Row'
import { Skeleton, SkeletonBar } from '@/ui/Skeleton/Skeleton'
import { eventTitle } from '@/features/event/title'

import { AnteriorsADemanda } from './AnteriorsADemanda'
import { avisosKeys, fetchProposats } from './avisosApi'
import { type Stale, doorView, minutesAgo } from './doorView'
import { DitBlock } from './DitBlock'
import { EscanejosPendents } from './EscanejosPendents'
import { Heading } from './Heading'
import { fetchJuntaEvents, juntaEventKeys, juntaHorizonIso } from './eventsApi'
import { accionsSobre } from './estatAvisos'
import { JUNTA_AHEAD_MS } from './finestra'
import { type DoorNow, fetchJuntaHome, juntaHomeKeys, placesLeft } from './homeApi'
import { INPUT } from './formBits'
import { fetchHoresPendents, horesKeys } from './horesApi'
import { fetchMeetings, meetingListKeys } from './meetingsApi'
import { JuntaHeader } from './JuntaHeader'
import { LecturaFallida } from './LecturaFallida'
import { demanenFeina, estatDelPendent } from './pendents'
import { fetchPendentsEsperen, pendentsKeys } from './pendentsApi'
import { portaRecordada, portesDe, recordaPorta } from './portes'
import { recordaPortes } from './portesRecordades'
import { PortesRecordadesBlock } from './PortesRecordadesBlock'
import { useEstatsAvisos } from './useEstatsAvisos'
import { useNormativa } from './useNormativa'
import { Chevron } from '@/ui/Chevron/Chevron'

/**
 * La navegació no espera les dades. «No hi ha res» i «no s'ha pogut saber» es diuen
 * diferent. L'ordre: la porta, el que hi ha per fer, els plans, la gent i, plegat, el que
 * es toca un cop l'any.
 */

const GUTTER = 'px-[var(--ds-gutter)]'
const DAY_MS = 86_400_000
/** Quant esperen les files de feina perquè hi siguin totes. */
const ESPERA_FEINA_MS = 1500
/** Quantes del calendari es veuen sense demanar-ho. */
const SOON = 4
const ROW =
  'flex min-h-[62px] items-center gap-4 border-t border-surface-4 py-6 no-underline ' +
  `text-left w-full ${GUTTER}`

/** «N'hi ha més», a sota d'una llista. */
const MES = `flex min-h-[48px] w-full items-center text-left text-md font-bold text-fg underline underline-offset-4 ${GUTTER}`

export function JuntaHome() {
  const { t, i18n } = useTranslation()
  const locale = toLocale(i18n.resolvedLanguage)
  const jo = useUserId()

  const home = useQuery({ queryKey: juntaHomeKeys.home(), queryFn: fetchJuntaHome })

  // Cada resposta de la porta es desa en aquest mòbil, perquè l'endemà, en
  // fred i sense cobertura, l'escàner sigui a un toc (`portesRecordades.ts`).
  const userId = useUserId()
  useEffect(() => {
    if (home.data !== undefined) recordaPortes(userId, portesDe(home.data), home.dataUpdatedAt)
  }, [userId, home.data, home.dataUpdatedAt])

  const horizon = juntaHorizonIso()
  const events = useQuery({
    queryKey: juntaEventKeys.list(horizon),
    queryFn: () => fetchJuntaEvents(horizon),
  })

  // El primer esborrany pot no ser a la llista (té topall): llavors cau a /junta.
  const firstDraft = events.data?.find((e) => !e.published)

  // Per una sola fila: que els trimestres cobreixin el dia d'avui.
  const periods = useQuery({ queryKey: rankingKeys.periods(), queryFn: fetchPeriods })

  const pendents = useQuery({ queryKey: horesKeys.pendents(), queryFn: fetchHoresPendents })
  const perConfirmar = pendents.data?.activitats ?? 0

  // Només informa i porta a Socis (migració 84); no dona de baixa ningú.
  const { llindars } = useNormativa()
  const { marcats, llest: avisosLlests } = useEstatsAvisos()

  // Els avisos pendents que esperen: quants n'hi ha, i quants demanen una
  // decisió —ambigus o bloquejats—. Només aquests últims són feina: un pendent
  // sense enllaçar espera que la persona es faci soci, i no hi ha res a fer.
  const esperen = useQuery({ queryKey: pendentsKeys.esperen(), queryFn: fetchPendentsEsperen })
  const pendentsFeina = (esperen.data ?? []).filter((p) => demanenFeina(estatDelPendent(p))).length

  // La feina són els proposats que jo puc validar (migració 93), no els meus.
  const proposats = useQuery({ queryKey: avisosKeys.proposats(), queryFn: fetchProposats })
  const perValidar = (proposats.data ?? []).filter((a) => accionsSobre(a, jo).valida).length

  const denunciades = useQuery({ queryKey: galleryKeys.reports(), queryFn: fetchReported })
  const fotos = denunciades.data?.length ?? 0
  const propostes = useQuery({ queryKey: proposalKeys.list(), queryFn: fetchProposals })
  const idees = (propostes.data ?? []).filter((p) => p.estat === 'oberta').length

  const now = useNow()
  const reunions = useQuery({ queryKey: meetingListKeys.list(), queryFn: fetchMeetings })
  const perTancar = (reunions.data ?? []).filter(
    (m) => m.tancada_at === null && Date.parse(m.starts_at) <= now,
  )
  const senseTrimestre = periods.data !== undefined && !periodsCoverToday(periods.data)

  // El canvi de `hash` no fa baixar la pàgina sol en una SPA.
  const { hash } = useLocation()
  useEffect(() => {
    if (hash === '#reunions') document.getElementById('reunions')?.scrollIntoView()
  }, [hash])

  // A quina porta fa porta aquest mòbil, quan n'hi ha més d'una. El perquè de
  // recordar-ho aquí i no a la junta sencera és a `portes.ts`.
  const [tot, setTot] = useState(false)
  const [triada, setTriada] = useState(portaRecordada)
  const tria = (id: string) => {
    setTriada(id)
    recordaPorta(id)
  }

  // Les dades abans que l'error: el perquè és a `doorView.ts`.
  const door = doorView(home, events.data, undefined, triada)
  const retrying = home.fetchStatus !== 'idle'
  const retry = () => void home.refetch()

  // La feina que no surt de `junta_home`: cada una té la seva fila més avall.
  const altra =
    marcats +
    pendentsFeina +
    perValidar +
    perConfirmar +
    fotos +
    idees +
    perTancar.length +
    (senseTrimestre ? 1 : 0)
  // Les files surten juntes: una per una, cada consulta empenyia avall el calendari que
  // ja es llegia. Passat `ESPERA_FEINA_MS` surt el que hi hagi, encara que en falti una.
  const [prouEspera, setProuEspera] = useState(false)
  const falten =
    home.data !== undefined &&
    (!avisosLlests ||
      [pendents, esperen, proposats, denunciades, propostes].some((q) => q.isPending))
  useEffect(() => {
    if (!falten) return
    const timer = setTimeout(() => {
      setProuEspera(true)
    }, ESPERA_FEINA_MS)
    return () => {
      clearTimeout(timer)
    }
  }, [falten])
  const llegint = falten && !prouEspera
  // Amb una d'aquestes sense llegir, un zero no vol dir que no hi hagi res.
  const extraFallides = [pendents, esperen, proposats, denunciades, propostes].filter(
    (q) => q.isError && q.data === undefined,
  )
  const senseSaber =
    home.data !== undefined &&
    extraFallides.length > 0 &&
    workCount(home.data, door.kind === 'door' ? door.porta : null, altra) === 0

  // Les files de feina segueixen la porta triada; l'altra es veu al selector.
  const porta = door.kind === 'door' ? door.porta : null
  const proxim = events.data?.find((e) => e.published && Date.parse(e.starts_at) > now)

  return (
    <main className="min-h-dvh bg-app pb-[calc(var(--ds-safe-bottom)+24px)] lg:mx-auto lg:max-w-[960px]">
      <JuntaHeader to="/" label={t('nav.home')} title={t('junta.title')} senseTornar />

      <DitBlock />

      <EscanejosPendents />

      {door.kind === 'loading' ? (
        <>
          <DoorLoading scannerTo={scannerTo(door.scannerEventId)} />
          {door.scannerEventId === null ? <Recordades /> : null}
        </>
      ) : door.kind === 'failed' ? (
        <>
          <DoorFailed
            scannerTo={scannerTo(door.scannerEventId)}
            retrying={retrying}
            onRetry={retry}
          />
          {door.scannerEventId === null ? <Recordades /> : null}
        </>
      ) : (
        <>
          {door.stale === null ? null : (
            // Indexat pel moment, així que la pausa de dos segons torna a començar
            // a cada refresc i no una vegada per visita.
            <DoorStale
              key={door.stale.since}
              stale={door.stale}
              retrying={retrying}
              onRetry={retry}
            />
          )}
          {door.kind === 'none' ? (
            <DoorNone proxim={proxim} locale={locale} />
          ) : (
            <Door porta={door.porta} portes={door.portes} onPick={tria} locale={locale} />
          )}
        </>
      )}

      {/* ── Hi ha feina ── */}
      <Heading
        title={t('junta.home.work')}
        aside={
          home.data === undefined || llegint || senseSaber
            ? undefined
            : t('junta.home.workCount', {
                count: workCount(home.data, porta, altra),
              })
        }
      />

      {door.kind === 'loading' || llegint ? (
        <WorkSkeleton />
      ) : home.data === undefined || senseSaber ? (
        <div className={`flex items-center gap-6 pt-6 ${GUTTER}`}>
          <span className="display flex-none text-d-s leading-none text-fg-muted">—</span>
          <p className="flex-1 text-md text-fg-secondary [text-wrap:pretty]">
            {t('junta.home.workFailed')}
          </p>
          <RetryButton
            retrying={retrying}
            onRetry={() => {
              retry()
              for (const q of extraFallides) void q.refetch()
            }}
            className="min-h-[44px] flex-none px-4 text-sm"
          />
        </div>
      ) : workCount(home.data, porta, altra) === 0 ? (
        <div className={`pt-6 ${GUTTER}`}>
          <p className="text-md font-bold">{t('junta.home.workNone')}</p>
        </div>
      ) : (
        <div className="mt-6">
          {perTancar.length === 0 ? null : (
            <Count
              to={
                perTancar.length === 1
                  ? `/junta/reunio/${perTancar[0]?.id ?? ''}/tanca`
                  : { hash: '#reunions' }
              }
              n={perTancar.length}
              title={t('junta.home.perTancar', { count: perTancar.length })}
              sub={perTancar.length === 1 ? eventTitle(perTancar[0]?.titulo ?? '') : undefined}
            />
          )}
          {home.data.pendents === 0 ? null : (
            <Count
              to="/junta/invitacions"
              n={home.data.pendents}
              title={t('junta.home.pending', { count: home.data.pendents })}
            />
          )}
          {porta === null || porta.esperen === 0 ? null : (
            <Count
              to={`/junta/pagaments/${porta.id}`}
              n={porta.esperen}
              title={t('junta.home.waiting', { count: porta.esperen })}
              sub={eventTitle(porta.titulo)}
            />
          )}
          {porta === null || porta.no_pagats === 0 ? null : (
            <Count
              to={`/junta/pagaments/${porta.id}`}
              n={porta.no_pagats}
              title={t('junta.home.unpaid', { count: porta.no_pagats })}
              sub={eventTitle(porta.titulo)}
            />
          )}
          {home.data.esborranys === 0 ? null : (
            <Count
              to={firstDraft === undefined ? '/junta' : `/junta/esdeveniment/${firstDraft.id}`}
              n={home.data.esborranys}
              title={t('junta.home.drafts', { count: home.data.esborranys })}
              sub={firstDraft === undefined ? undefined : eventTitle(firstDraft.titulo)}
            />
          )}
          {perConfirmar === 0 ? null : (
            <Count
              to="/junta/hores"
              n={perConfirmar}
              title={t('junta.home.hores', { count: perConfirmar })}
            />
          )}
          {marcats === 0 ? null : (
            <Count
              to="/junta/socis"
              n={marcats}
              title={t('junta.home.avisos', { count: marcats })}
              sub={t('junta.home.avisosSub', { total: llindars.avis })}
            />
          )}
          {perValidar === 0 ? null : (
            <Count
              to="/junta/avisos"
              n={perValidar}
              title={t('junta.home.perValidar', { count: perValidar })}
            />
          )}
          {pendentsFeina === 0 ? null : (
            <Count
              to="/junta/avisos"
              n={pendentsFeina}
              title={t('junta.home.pendentsFeina', { count: pendentsFeina })}
              sub={t('junta.home.pendentsFeinaSub')}
            />
          )}
          {fotos === 0 ? null : (
            <Count to="/junta/fotos" n={fotos} title={t('junta.home.photos', { count: fotos })} />
          )}
          {idees === 0 ? null : (
            <Count to="/junta/idees" n={idees} title={t('junta.home.ideas', { count: idees })} />
          )}
          {senseTrimestre ? (
            <Count to="/junta/periodes" n={1} title={t('junta.home.periodsStale')} />
          ) : null}
        </div>
      )}

      <Heading
        title={t('junta.home.soon')}
        accio={{ to: '/junta/esdeveniment/nou', label: t('junta.newEvent') }}
      />
      {events.isPending ? (
        <CalendarSkeleton />
      ) : events.isError ? (
        <div className={`pt-6 ${GUTTER}`}>
          <p role="alert" className="text-md font-bold text-warning [text-wrap:pretty]">
            {t('junta.home.soonFailed')}
          </p>
          <p className="mt-2 text-sm text-fg-muted [text-wrap:pretty]">
            {t('junta.home.soonFailedSub')}
          </p>
          <Button
            variant="secondary"
            size="sm"
            className="mt-5"
            onClick={() => void events.refetch()}
          >
            {t('actions.retry')}
          </Button>
        </div>
      ) : events.data.length === 0 ? (
        <div className={`pt-6 ${GUTTER}`}>
          <p className="text-md text-fg-muted [text-wrap:pretty]">{t('junta.home.soonEmpty')}</p>
        </div>
      ) : (
        <div className="mt-6">
          {(tot ? events.data : events.data.slice(0, SOON)).map((e) => (
            <Link key={e.id} to={`/junta/esdeveniment/${e.id}`} className={ROW}>
              <span className="w-[50px] flex-none text-left">
                <span className="eyebrow block text-[var(--ds-text-muted-lo)]">
                  {formatMonthShort(new Date(e.starts_at), locale).replace('.', '')}
                </span>
                <span className="display mt-[1px] block text-d-sm leading-none text-fg">
                  {formatDayNumber(new Date(e.starts_at), locale)}
                </span>
              </span>
              <span className="min-w-0 flex-1 text-lg font-bold text-fg [text-wrap:pretty]">
                {eventTitle(e.titulo)}
                {e.published ? null : (
                  <span className="font-semibold text-[var(--ds-text-muted-lo)]">
                    {' · '}
                    {t('junta.draft')}
                  </span>
                )}
              </span>
              <Chevron />
            </Link>
          ))}
          {tot || events.data.length <= SOON ? null : (
            <button
              type="button"
              onClick={() => {
                setTot(true)
              }}
              className={MES}
            >
              {t('junta.home.soonAll', { count: events.data.length })}
            </button>
          )}
        </div>
      )}
      <AnteriorsADemanda />

      {/* Les reunions de junta només es veuen aquí (`events_select_member`). */}
      <span id="reunions" />
      <Heading
        title={t('meeting.title')}
        accio={{ to: '/junta/esdeveniment/nou?tipus=reunio', label: t('meeting.callNew') }}
      />
      <Meetings />

      <Heading title={t('junta.home.people')} />
      <ul className={`mt-4 grid grid-cols-2 gap-x-6 lg:grid-cols-3 ${GUTTER}`}>
        <Tool to="/junta/socis" title={t('junta.members.title')} />
        <Tool
          to="/junta/invitacions"
          title={t('junta.invites.title')}
          pendent={home.data?.pendents}
        />
        <Tool to="/junta/pagaments" title={t('junta.payments.title')} />
        <Tool to="/junta/hores" title={t('junta.hores.title')} pendent={perConfirmar} />
        <Tool to="/junta/idees" title={t('ideas.juntaTitle')} pendent={idees} />
        <Tool to="/junta/avisos" title={t('junta.avisos.title')} pendent={perValidar} />
      </ul>

      {/* El que es toca poques vegades l'any. */}
      <details className={`group pt-14 ${GUTTER}`}>
        <summary className="display flex min-h-[48px] cursor-pointer list-none items-center justify-between gap-5 text-d-s [&::-webkit-details-marker]:hidden">
          {t('junta.home.how')}
          <Chevron className="group-open:rotate-90" />
        </summary>
        <div className="mt-2 border-t border-surface-4">
          <NavRow to="/junta/rols" title={t('junta.roles.title')} />
          <NavRow to="/junta/periodes" title={t('junta.config.periods.title')} />
          <NavRow to="/junta/barem" title={t('junta.config.scale.title')} />
          <NavRow to="/junta/graus" title={t('junta.config.graus.title')} />
          <NavRow to="/junta/tauler" title={t('junta.dashboard.title')} />
          <NavRow to="/junta/fotos" title={t('junta.photos.title')} />
          <NavRow to="/junta/registre" title={t('junta.audit.title')} />
        </div>
      </details>
    </main>
  )
}

/** Els que han passat el llindar també compten, o el bloc diria «Res a fer». */
function workCount(
  data: { readonly pendents: number; readonly esborranys: number },
  porta: DoorNow | null,
  altra = 0,
): number {
  return data.pendents + data.esborranys + (porta?.esperen ?? 0) + (porta?.no_pagats ?? 0) + altra
}

/**
 * Cert si algun període del rànquing cobreix avui; cada setembre és l'error que no es
 * veu.
 */
function periodsCoverToday(
  periods: readonly { mena: string; starts_at: string | null; ends_at: string | null }[],
): boolean {
  const now = Date.now()
  return periods.some(
    (p) =>
      p.mena === 'tram' &&
      p.starts_at !== null &&
      p.ends_at !== null &&
      Date.parse(p.starts_at) <= now &&
      Date.parse(p.ends_at) > now,
  )
}

/**
 * Les portes desades, quan ni la porta ni la llista no han arribat: és l'únic
 * camí a l'escàner que queda en obrir l'app en fred sense xarxa.
 */
function Recordades() {
  return (
    <PortesRecordadesBlock className="border-b border-surface-5 bg-surface-1 px-[var(--ds-gutter)] py-9" />
  )
}

function scannerTo(eventId: string | null): string | null {
  return eventId === null ? null : `/junta/escaner/${eventId}`
}

// ── la porta ────────────────────────────────────────────────────────────────

function Door({
  porta,
  portes,
  onPick,
  locale,
}: {
  readonly porta: DoorNow
  readonly portes: readonly DoorNow[]
  readonly onPick: (id: string) => void
  readonly locale: Locale
}) {
  const { t } = useTranslation()
  const starts = new Date(porta.starts_at)
  const ends = porta.ends_at == null ? null : new Date(porta.ends_at)
  const left = placesLeft(porta)
  // Per durada i no per dia: una festa que passa de mitjanit és una sola nit.
  const when =
    ends !== null && ends.getTime() - starts.getTime() >= DAY_MS
      ? formatDayRange(starts, ends, locale)
      : formatDateLong(starts, locale)

  return (
    <section
      data-tinta="negre"
      className="bg-[var(--paper)] px-[var(--ds-gutter)] pt-8 pb-10 text-[var(--lletra)]"
    >
      <p className="display text-d-xs">{t('junta.home.doorNow')}</p>

      {/* Un `select` i no pestanyes: els títols no hi caben a 390 px. */}
      {portes.length > 1 ? (
        <label className="mt-6 block">
          <span className="text-md font-semibold">
            {t('junta.home.doorPick', { n: portes.length })}
          </span>
          <select
            value={porta.id}
            onChange={(e) => {
              onPick(e.target.value)
            }}
            className={INPUT}
          >
            {portes.map((p) => {
              // La feina de les altres només es veu en triar-les: aquí se'n diu quanta.
              const feina = p.id === porta.id ? 0 : p.esperen + p.no_pagats
              return (
                <option key={p.id} value={p.id}>
                  {formatWeekdayLong(new Date(p.starts_at), locale)} · {eventTitle(p.titulo)}
                  {feina === 0 ? '' : ` · ${t('junta.home.doorOther', { count: feina })}`}
                </option>
              )
            })}
          </select>
        </label>
      ) : null}

      <div className="@container mt-4 max-w-[480px]">
        <Titol as="h2" text={eventTitle(porta.titulo)} alt={0.3} linies={3} />
      </div>
      <p className="mt-6 text-lg font-semibold [text-wrap:pretty]">
        {[when, porta.ubicacion].filter((s): s is string => s !== null && s !== '').join(' · ')}
      </p>

      <dl className="mt-7 flex gap-8 border-y-[3px] border-current py-5">
        <Stat
          n={porta.fitxats}
          label={t('junta.home.doorIn')}
          to={`/junta/esdeveniment/${porta.id}/fitxatges`}
        />
        <Stat
          n={porta.diuen_si}
          label={t('junta.home.doorYes')}
          to={`/junta/pagaments/${porta.id}`}
        />
        <Stat n={left} label={t('junta.home.doorFree')} />
      </dl>

      <div className="mt-7 grid grid-cols-2 gap-4">
        <Link
          to={`/junta/escaner/${porta.id}`}
          className="display col-span-2 flex min-h-[84px] items-center justify-center bg-brand-cta px-6 text-d-md text-on-brand no-underline"
        >
          {t('junta.scan')}
        </Link>
        <Link to={`/junta/alta/${porta.id}`} className={DOOR_LINK}>
          {t('door.manual')}
        </Link>
        <Link to={`/junta/punts/${porta.id}`} className={DOOR_LINK}>
          {t('junta.givePoints')}
        </Link>
      </div>

      {/* Surt també amb zero fotos, perquè durant la festa la cua puja i baixa.
          `null` vol dir sense gimcana. */}
      {/* `== null`: una base d'abans de la migració 63 no envia la clau. */}
      {porta.gimcana_cua == null ? null : (
        <Link to={`/junta/gimcana/${porta.id}`} className={`mt-4 w-full ${DOOR_LINK}`}>
          {porta.gimcana_cua === 0
            ? t('junta.home.doorGimcana')
            : t('junta.home.doorGimcanaQueue', { count: porta.gimcana_cua })}
        </Link>
      )}
    </section>
  )
}

const DOOR_LINK =
  'flex min-h-[60px] items-center justify-center px-5 text-center text-lg font-bold text-inherit no-underline shadow-[inset_0_0_0_2px_currentColor] [text-wrap:balance]'

function Stat({
  n,
  label,
  to,
}: {
  readonly n: number | null
  readonly label: string
  readonly to?: string
}) {
  const nom = 'block text-md leading-[1.2] font-semibold [text-wrap:balance]'
  return (
    <div className="relative flex min-w-0 flex-1 flex-col-reverse justify-end">
      <dt className="mt-3">
        {to === undefined ? (
          <span className={nom}>{label}</span>
        ) : (
          <Link
            to={to}
            className={`${nom} text-inherit underline decoration-2 underline-offset-4 after:absolute after:inset-0`}
          >
            {label}
          </Link>
        )}
      </dt>
      <dd className="display tabular text-d-lg leading-[0.85]">{n ?? '—'}</dd>
    </div>
  )
}

function DoorNone({
  proxim,
  locale,
}: {
  readonly proxim: Pick<EventRow, 'titulo' | 'starts_at'> | undefined
  readonly locale: Locale
}) {
  const { t } = useTranslation()
  if (proxim === undefined) return null
  const starts = new Date(proxim.starts_at)
  return (
    <section className={`border-b border-surface-5 py-7 ${GUTTER}`}>
      <h2 className="sr-only">{t('junta.home.doorNone')}</h2>
      <p className="text-md font-bold [text-wrap:pretty]">
        {t('junta.home.doorNext', {
          titol: eventTitle(proxim.titulo),
          quan: formatDateTime(starts, locale),
        })}
      </p>
      <p className="mt-2 text-md text-fg-muted [text-wrap:pretty]">
        {t('junta.home.doorNextOpens', {
          quan: formatDateTime(new Date(starts.getTime() - JUNTA_AHEAD_MS), locale),
        })}
      </p>
    </section>
  )
}

/**
 * «No s'ha pogut saber», no «no hi ha res». Amb dades d'abans es dibuixa la porta. El
 * botó d'escàner es manté si se sap l'esdeveniment.
 */
function DoorFailed({
  scannerTo,
  retrying,
  onRetry,
}: {
  readonly scannerTo: string | null
  readonly retrying: boolean
  readonly onRetry: () => void
}) {
  const { t } = useTranslation()
  return (
    <section className="border-b border-surface-5 bg-surface-1 px-[var(--ds-gutter)] py-9">
      <p role="alert" className="text-lg font-bold text-warning [text-wrap:balance]">
        {t('junta.home.doorFailed')}
      </p>
      <p className="mt-4 text-base text-fg-secondary [text-wrap:pretty]">
        {t('junta.home.doorFailedSub')}
      </p>
      <div className="mt-7 flex flex-wrap gap-5">
        <RetryButton
          retrying={retrying}
          onRetry={onRetry}
          className="min-h-[50px] flex-1 px-6 text-md"
        />
        {scannerTo === null ? null : (
          <ButtonLink variant="secondary" size="sm" className="flex-1" to={scannerTo}>
            {t('junta.home.openScanner')}
          </ButtonLink>
        )}
      </div>
      {scannerTo === null ? null : (
        <p className="mt-5 text-sm-lo text-[var(--ds-text-muted-lo)] [text-wrap:pretty]">
          {t('junta.home.doorFailedNote')}
        </p>
      )}
    </section>
  )
}

/** Les dades són d'abans i es diu quants minuts fa, només a la franja de la porta. */
function DoorStale({
  stale,
  retrying,
  onRetry,
}: {
  readonly stale: Stale
  readonly retrying: boolean
  readonly onRetry: () => void
}) {
  const { t } = useTranslation()
  const now = useNow()
  // Un refresc que encara està en marxa no és notícia durant els primers dos
  // segons: cada tornada a l'app en comença un, i una franja que apareix i
  // desapareix sobre el botó de l'escàner mouria el botó sota el polze. Un que
  // ha fallat es diu de seguida.
  const [patient, setPatient] = useState(false)
  useEffect(() => {
    const wait = window.setTimeout(() => {
      setPatient(true)
    }, 2_000)
    return () => {
      window.clearTimeout(wait)
    }
  }, [])
  if (!stale.failed && !patient) return null
  const n = minutesAgo(stale.since, now)

  return (
    <div className="flex items-center gap-6 bg-[var(--ds-bg-door-panel)] px-[var(--ds-gutter)] py-5">
      <p role="status" className="flex-1 text-sm font-bold text-warning [text-wrap:pretty]">
        {!stale.failed
          ? t('junta.home.doorStaleRefreshing', { n })
          : n === 0
            ? t('junta.home.doorStaleNow')
            : t('junta.home.doorStale', { n })}
      </p>
      {stale.failed ? (
        <RetryButton
          retrying={retrying}
          onRetry={onRetry}
          className="min-h-[44px] flex-none px-4 text-sm"
        />
      ) : null}
    </div>
  )
}

/** Sense l'etiqueta de «s'està provant», el botó semblava no fer res. */
function RetryButton({
  retrying,
  onRetry,
  className,
}: {
  readonly retrying: boolean
  readonly onRetry: () => void
  readonly className: string
}) {
  const { t } = useTranslation()
  return (
    <Button
      variant="secondary"
      size="sm"
      className={className}
      onClick={onRetry}
      disabled={retrying}
    >
      {retrying ? t('junta.home.doorRetrying') : t('actions.retry')}
    </Button>
  )
}

/** Amb l'esdeveniment ja conegut, el botó d'escàner és real mentre carrega. */
function DoorLoading({ scannerTo }: { readonly scannerTo: string | null }) {
  const { t } = useTranslation()
  // Sense cap porta recordada, el més probable és que no n'hi hagi cap: la silueta fa
  // la mida d'aquell cas, i no la d'un panell sencer que després s'encongeix.
  if (scannerTo === null) {
    return (
      <section aria-busy="true" className={`border-b border-surface-5 py-7 ${GUTTER}`}>
        <h2 className="display text-d-s">{t('junta.home.doorNone')}</h2>
        <p className="mt-3 min-h-[2lh] text-md text-fg-muted">{t('junta.home.doorLoading')}</p>
      </section>
    )
  }
  return (
    <section
      aria-busy="true"
      className="border-b border-surface-5 bg-surface-1 px-[var(--ds-gutter)] py-9"
    >
      <SkeletonBar w="w-[45%]" h="h-[11px]" />
      <SkeletonBar w="w-[85%]" h="h-[26px]" className="mt-6" />
      <SkeletonBar w="w-[60%]" h="h-[13px]" className="mt-5" />
      <div className="mt-8 grid grid-cols-3 gap-[1px]">
        {[0, 1, 2].map((i) => (
          <div key={i} className="px-2">
            <SkeletonBar w="w-[60%]" h="h-[24px]" />
            <SkeletonBar w="w-[85%]" h="h-[9px]" className="mt-3" />
          </div>
        ))}
      </div>
      <div className="mt-8 grid grid-cols-2 gap-5">
        <Link
          to={scannerTo}
          className="flex min-h-[78px] items-center justify-center bg-brand-cta px-6 text-xl font-bold text-on-brand no-underline [text-wrap:balance]"
        >
          {t('junta.scan')}
        </Link>
        <SkeletonBar w="w-full" h="h-[78px]" />
      </div>
      <p className="mt-6 text-sm text-fg-muted">{t('junta.home.doorLoading')}</p>
    </section>
  )
}

function WorkSkeleton() {
  return (
    <Skeleton className="mt-6">
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          className={`flex min-h-[76px] items-center gap-6 border-t border-surface-4 py-6 ${GUTTER}`}
        >
          <SkeletonBar w="w-[38px]" h="h-[28px]" />
          <div className="flex-1">
            <SkeletonBar w="w-[70%]" h="h-[13px]" />
            <SkeletonBar w="w-[45%]" h="h-[10px]" className="mt-3" />
          </div>
        </div>
      ))}
    </Skeleton>
  )
}

function CalendarSkeleton() {
  return (
    <Skeleton className="mt-6">
      {[0, 1, 2, 3].map((i) => (
        <div
          key={i}
          className={`flex min-h-[58px] items-center gap-6 border-t border-surface-4 py-6 ${GUTTER}`}
        >
          <SkeletonBar w="w-[36px]" h="h-[30px]" />
          <SkeletonBar w="w-[55%]" h="h-[13px]" />
        </div>
      ))}
    </Skeleton>
  )
}

// ── les peces de què estan fetes les seccions ───────────────────────────────

/** Un lloc de la zona junta, amb el que hi ha pendent si n'hi ha. */
function Tool({
  to,
  title,
  pendent,
}: {
  readonly to: string
  readonly title: string
  readonly pendent?: number | undefined
}) {
  return (
    <li className="flex">
      <Link
        to={to}
        className="flex min-h-[52px] w-full items-start justify-between gap-3 border-t border-surface-4 pt-4 pb-3 text-fg no-underline"
      >
        <span className="display min-w-0 text-d-xs [text-wrap:balance]">{title}</span>
        {pendent === undefined || pendent === 0 ? null : (
          <span className="tabular flex-none text-md font-bold text-warning">{pendent}</span>
        )}
      </Link>
    </li>
  )
}

/** Un número que és una feina, i on anar a fer-la. */
function Count({
  to,
  n,
  title,
  sub,
}: {
  readonly to: string | { readonly hash: string }
  readonly n: number
  readonly title: string
  readonly sub?: string | undefined
}) {
  return (
    <Link to={to} className={`${ROW} min-h-[64px]`}>
      <span className="display tabular w-[50px] flex-none text-d-md">{n}</span>
      <span className="min-w-0 flex-1">
        <span className="block text-lg font-bold text-fg [text-wrap:pretty]">{title}</span>
        {sub === undefined ? null : (
          <span className="mt-[3px] block text-sm text-[var(--ds-text-muted-lo)] [text-wrap:pretty]">
            {sub}
          </span>
        )}
      </span>
      <Chevron />
    </Link>
  )
}

/** Ordre invers: primer la que toca tancar. */
export function Meetings() {
  const { t, i18n } = useTranslation()
  const locale = toLocale(i18n.resolvedLanguage)

  const meetings = useQuery({ queryKey: meetingListKeys.list(), queryFn: fetchMeetings })
  const now = useNow()
  const [totes, setTotes] = useState(false)

  if (meetings.isPending) return <CalendarSkeleton />

  if (meetings.isError) {
    return <LecturaFallida query={meetings} />
  }

  const obertes = meetings.data.filter((m) => m.tancada_at === null)
  const tancades = meetings.data.filter((m) => m.tancada_at !== null)
  const rows = totes ? meetings.data : [...obertes, ...tancades.slice(0, 1)]
  return (
    <>
      {rows.length === 0 ? (
        <p className={`pt-6 text-md text-fg-muted [text-wrap:pretty] ${GUTTER}`}>
          {t('meeting.none')}
        </p>
      ) : (
        <div className="mt-6">
          {rows.map((m) => {
            const closed = m.tancada_at !== null
            const starts = new Date(m.starts_at)
            // Fins que comenci no hi ha res a tancar: es va a editar.
            const ahead = !closed && starts.getTime() > now
            const sub = closed
              ? [
                  t('meeting.closed'),
                  m.acta === null || m.acta.trim() === '' ? null : t('meeting.withActa'),
                ]
                  .filter((part): part is string => part !== null)
                  .join(' · ')
              : [m.ubicacion, formatTime(starts, locale)]
                  .filter((part): part is string => part !== null && part !== '')
                  .join(' · ')

            const row = (
              <Link
                key={m.id}
                to={
                  closed
                    ? `/esdeveniment/${m.id}`
                    : ahead
                      ? `/junta/esdeveniment/${m.id}`
                      : `/junta/reunio/${m.id}/tanca`
                }
                className={closed ? `${ROW} border-b-0` : ROW}
              >
                <span className="w-[50px] flex-none text-left">
                  <span className="eyebrow block text-[var(--ds-text-muted-lo)]">
                    {formatMonthShort(starts, locale).replace('.', '')}
                  </span>
                  <span
                    className={
                      'display mt-[1px] block text-d-sm leading-none ' +
                      (closed ? 'text-fg-muted' : 'text-fg')
                    }
                  >
                    {formatDayNumber(starts, locale)}
                  </span>
                </span>
                <span className="min-w-0 flex-1">
                  <span
                    className={
                      'block text-lg font-bold [text-wrap:pretty] ' +
                      (closed ? 'text-fg-secondary' : 'text-fg')
                    }
                  >
                    {eventTitle(m.titulo)}
                  </span>
                  {sub === '' ? null : (
                    <span className="mt-[3px] block text-sm text-[var(--ds-text-muted-lo)] [text-wrap:pretty]">
                      {sub}
                    </span>
                  )}
                </span>
                {closed || ahead ? (
                  <Chevron />
                ) : (
                  <span className="flex-none text-md font-bold text-fg underline underline-offset-4 [text-wrap:balance]">
                    {t('meeting.close')}
                  </span>
                )}
              </Link>
            )
            if (!closed) return row
            return (
              <div key={m.id} className="border-b border-surface-4">
                {row}
                <Link
                  to={`/junta/reunio/${m.id}/tanca`}
                  className={`flex min-h-[44px] items-center text-md font-bold text-fg underline underline-offset-4 ${GUTTER}`}
                >
                  {t('meeting.fix')}
                </Link>
              </div>
            )
          })}
        </div>
      )}

      {totes || rows.length === meetings.data.length ? null : (
        <button
          type="button"
          onClick={() => {
            setTotes(true)
          }}
          className={MES}
        >
          {t('junta.home.meetingsAll', { count: meetings.data.length })}
        </button>
      )}
    </>
  )
}
