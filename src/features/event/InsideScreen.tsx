import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router'

import { eventKeys, fetchEvent } from '@/features/event/api'
import { JuntaHeader } from '@/features/junta/JuntaHeader'
import { MemberLink } from '@/features/member/MemberLink'
import { useUserId } from '@/features/session/useUserId'
import { errorKey } from '@/lib/errors'
import { hasEnded } from '@/lib/eventEnd'
import { Avatar } from '@/ui/Avatar/Avatar'

import { fetchInside, insideKeys } from './insideApi'

/**
 * Qui és a la sala.
 *
 * El rectangle de la presidència, llegit de la manera que no costa res: la
 * caixa és el local i les bombolles són les persones que l'escàner ha deixat
 * entrar. Sense un plànol amb zones (això necessita que tothom s'hi posi i es
 * torni a posar cada mitja hora, i a les dues de la matinada ningú no ho fa),
 * així que un plànol caducat menteix més del que informa.
 *
 * UN CANVI RESPECTE AL DIBUIX. El disseny diu «els que han fitxat i encara no
 * han marxat». No es registra cap sortida (no hi ha escaneig de sortida, i la
 * foto de sortida tampoc), així que la frase aquí diu el que és realment cert:
 * els que l'escàner ha deixat entrar. El número principal és el mateix en tots
 * dos casos.
 */

const GUTTER = 'px-[var(--ds-gutter)]'

const BUBBLE = 44
/** Espai per al nom sota una cara, i aire abans de la caixa. */
const LABEL = 22
const GAP = 8

const TOP = BUBBLE + LABEL + GAP
const BOX_H = 208
const BOTTOM = TOP + BOX_H + GAP
const RING_H = BOTTOM + BUBBLE + LABEL

/**
 * L'anella al voltant de la caixa, en sentit horari des de dalt a l'esquerra.
 *
 * Ancorada a la vora més propera en lloc de la x absoluta del dibuix, perquè
 * l'anella mantingui la seva forma des d'un telèfon de 360 px fins a un de
 * 430 px. Les dues files es queden fora de la caixa en lloc de seure sobre la
 * seva vora: el dibuix no tenia noms per encabir sota les cares, i els reals
 * necessiten el seu espai.
 */
const EDGE = 6
const RING = [
  { left: EDGE, top: 0 },
  { left: 84, top: 0 },
  { right: 84, top: 0 },
  { right: EDGE, top: 0 },
  { right: EDGE, top: TOP + 34 },
  { right: EDGE, top: TOP + 118 },
  { right: EDGE, top: BOTTOM },
  { right: 84, top: BOTTOM },
  { left: 84, top: BOTTOM },
  { left: EDGE, top: TOP + 118 },
] as const

export function InsideScreen() {
  const { t } = useTranslation()
  const { eventId } = useParams()
  const id = eventId ?? ''
  const meId = useUserId()
  // Una lectura del rellotge per render, com al detall de l'esdeveniment.
  const [now] = useState(() => Date.now())

  const event = useQuery({
    queryKey: eventKeys.one(id),
    queryFn: () => fetchEvent(id),
    enabled: id !== '',
  })
  const inside = useQuery({
    queryKey: insideKeys.list(id),
    queryFn: () => fetchInside(id),
    enabled: id !== '',
    // La porta encara funciona mentre algú mira això.
    refetchInterval: 60_000,
  })

  // «Ara mateix» ha de deixar de ser cert quan acaba la festa. Enllaçat des
  // d'un xat setmanes més tard, la mateixa pantalla diu «aquella nit» i el
  // punt està apagat.
  const e = event.data
  const live = e == null || !hasEnded(e.starts_at, e.ends_at, now)

  const rows = inside.data ?? []
  // Primer els meus, perquè qui busca el seu nom s'hi trobi, i després les
  // arribades més recents, que és la meitat de la sala que són notícia.
  const ordered = [...rows].sort((a, b) => {
    if (a.user_id === meId) return -1
    if (b.user_id === meId) return 1
    return b.checked_in_at.localeCompare(a.checked_in_at)
  })
  // L'última casella és el recompte de sobrants, tret que hi càpiguen tots.
  const full = ordered.length > RING.length
  const shown = ordered.slice(0, full ? RING.length - 1 : RING.length)
  const rest = ordered.length - shown.length

  return (
    <main className="with-tabbar min-h-dvh bg-app">
      <JuntaHeader
        viaHistory
        to={`/esdeveniment/${id}`}
        label={e?.titulo ?? t('actions.back')}
        title={t(live ? 'inside.link' : 'inside.linkPast')}
      />

      <div className={`pt-6 pb-4 ${GUTTER}`}>
        <p className="flex items-center gap-5">
          {live ? (
            <span
              aria-hidden="true"
              className="size-[10px] flex-none animate-pulse rounded-full bg-success"
            />
          ) : null}
          <span className={`eyebrow ${live ? 'text-success' : 'text-fg-muted'}`}>
            {t(live ? 'inside.now' : 'inside.was')}
          </span>
        </p>
        {/* No és un títol: la capçalera de dalt ja porta l'h1. I amb ningú dins
            encara, el número no és la notícia: ho és el buit. */}
        <p className="display mt-6 text-d-md leading-[0.88] tracking-[-0.05em] [text-wrap:balance]">
          {rows.length === 0
            ? t('inside.nobody')
            : t(live ? 'inside.count' : 'inside.countPast', {
                count: rows.length,
                where: e?.ubicacion ?? '',
              })}
        </p>
        <p className="mt-5 text-base text-fg-secondary [text-wrap:pretty]">
          {t(live ? 'inside.lede' : 'inside.ledePast')}
        </p>
      </div>

      {inside.isPending ? (
        <p className={`pt-8 text-fg-muted ${GUTTER}`}>{t('state.loading')}</p>
      ) : inside.isError ? (
        <p
          role="alert"
          className={`pt-8 text-md font-bold text-error [text-wrap:pretty] ${GUTTER}`}
        >
          {t(errorKey(inside.error))}
        </p>
      ) : rows.length === 0 ? null : (
        <div className={GUTTER}>
          <div className="relative" style={{ height: RING_H }}>
            {/* El local. Una caixa amb un número, no un mapa. */}
            <div
              aria-hidden="true"
              className="absolute right-[60px] left-[60px] flex flex-col items-center justify-center border-2 border-[var(--ds-car-line)] bg-[var(--ds-venue)]"
              style={{ top: TOP, height: BOX_H }}
            >
              <span className="display text-[58px] leading-[0.86] tracking-[-0.055em]">
                {rows.length}
              </span>
              {e?.ubicacion == null ? null : (
                <span className="eyebrow mt-5 max-w-full truncate px-4 text-xs-lo tracking-[0.18em] text-fg-muted">
                  {e.ubicacion}
                </span>
              )}
              {/* Només on hi ha un límit sota el qual estar. Sense límit, «de 24
                  apuntats» al costat de 24 dins no diu res. */}
              {e?.plazas == null ? null : (
                <span className="mt-2 text-sm-lo text-[var(--ds-text-muted-lo)]">
                  {t('inside.ofExpected', { count: e.plazas })}
                </span>
              )}
            </div>

            {shown.map((r, index) => {
              const slot = RING[index]
              if (slot === undefined) return null
              return (
                <Bubble
                  key={r.user_id}
                  slot={slot}
                  userId={r.user_id}
                  from={e?.titulo ?? t('actions.back')}
                  name={r.user_id === meId ? t('rides.you') : r.nombre}
                  src={r.avatar_url}
                  ringed={r.user_id === meId}
                />
              )
            })}

            {/* Les cares són una mostra; el número del mig és la veritat. */}
            {rest > 0 ? (
              <div className="absolute" style={RING[RING.length - 1]}>
                <span
                  className="grid place-items-center rounded-full border-[1.5px] border-surface-8 text-sm font-bold text-fg-muted"
                  style={{ width: BUBBLE, height: BUBBLE }}
                >
                  {`+${String(rest)}`}
                </span>
              </div>
            ) : null}
          </div>

          <p className="pt-8 text-sm-lo text-[var(--ds-text-muted-lo)] [text-wrap:pretty]">
            {t('inside.note')}
          </p>
        </div>
      )}
    </main>
  )
}

type Slot = { readonly top: number } & ({ readonly left: number } | { readonly right: number })

/**
 * Una cara del rotllo, i ara també la porta al seu perfil.
 *
 * Aquesta pantalla és el cas que millor explica per què l'enllaç ha de recordar
 * d'on ve: qui toca una cara aquí ve de «qui hi ha dins» d'una festa concreta, i
 * la fletxa de tornar ha de dir el nom d'aquella festa. Per això el títol viatja
 * fins aquí en comptes que el perfil s'ho imagini.
 */
function Bubble({
  slot,
  userId,
  from,
  name,
  src,
  ringed,
}: {
  readonly slot: Slot
  readonly userId: string
  readonly from: string
  readonly name: string
  readonly src: string | null
  readonly ringed: boolean
}) {
  return (
    <div className="absolute" style={{ ...slot, width: BUBBLE }}>
      <MemberLink userId={userId} label={from} className="block text-fg no-underline">
        <span
          className={`block rounded-full ${ringed ? 'outline-2 outline-offset-2 outline-brand' : ''}`}
        >
          <Avatar src={src} size={BUBBLE} />
        </span>
        {/* Més ample que la cara i centrat sobre ella, però només tant com el propi
            marge de l'anella: més, i un nom de cantonada surt de la pantalla. */}
        <span className="mt-2 -ml-[4px] block w-[52px] truncate text-center text-xs font-bold">
          {name}
        </span>
      </MemberLink>
    </div>
  )
}
