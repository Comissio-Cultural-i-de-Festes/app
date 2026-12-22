import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useCallback } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { doorKeys } from '@/features/door/api'
import { fetchPointValues } from '@/features/junta/eventFormApi'
import { MemberLink } from '@/features/member/MemberLink'
import { useUserId } from '@/features/session/useUserId'
import { formatDateLong } from '@/i18n/format'
import { type Locale, toLocale } from '@/i18n/locales'
import { errorKey } from '@/lib/errors'
import { useAvailability } from '@/lib/useAvailability'
import { Avatar } from '@/ui/Avatar/Avatar'
import { Titol } from '@/ui/Cartell/Titol'
import { Nota } from '@/ui/Nota/Nota'
import { Notice } from '@/ui/Notice/Notice'
import { SafeTop } from '@/ui/SafeTop/SafeTop'
import { Skeleton, SkeletonBar } from '@/ui/Skeleton/Skeleton'

import { type Proposal, fetchMyVotes, fetchProposals, proposalKeys, vote, withdraw } from './api'
import { useIdeaQueue } from './useIdeaQueue'

/**
 * Idees, que hi són per omplir les setmanes en què no hi ha res.
 *
 * L'estat buit és el que importa. Si els esdeveniments van separats dues o
 * tres setmanes, aquesta pantalla és l'única raó per obrir l'app entremig —
 * i una pantalla que diu «res per aquí» el dia que s'estrena és una pantalla
 * on ningú no proposa mai res. Així que el buit convida, amb tres idees per
 * començar.
 *
 * «Ha fallat» diu una cosa diferent a propòsit. No saber quantes idees hi ha
 * no és el mateix que no n'hi hagi cap, i només un d'aquests dos casos és un
 * motiu per desconfiar de la pantalla.
 */

const GUTTER = 'px-[var(--ds-gutter)]'
const SEEDS = ['ideas.emptySeed1', 'ideas.emptySeed2', 'ideas.emptySeed3'] as const

export function IdeasScreen() {
  const { t, i18n } = useTranslation()
  const locale = toLocale(i18n.resolvedLanguage)
  const userId = useUserId()
  const client = useQueryClient()

  const list = useQuery({ queryKey: proposalKeys.list(), queryFn: fetchProposals })
  const view = useAvailability(list)
  const votes = useQuery({ queryKey: proposalKeys.myVotes(), queryFn: fetchMyVotes })
  const values = useQuery({ queryKey: doorKeys.pointValues(), queryFn: fetchPointValues })

  const reward = values.data?.find((v) => v.mena === 'motiu' && v.clau === 'propuso')?.punts ?? null
  const points = reward === null ? '' : t('units.points', { count: reward })

  const refresh = async () => {
    await client.invalidateQueries({ queryKey: proposalKeys.list() })
    await client.invalidateQueries({ queryKey: proposalKeys.myVotes() })
  }

  const onSent = useCallback(() => {
    void client.invalidateQueries({ queryKey: proposalKeys.list() })
  }, [client])
  const queue = useIdeaQueue(onSent)

  const toggle = useMutation({
    mutationFn: (v: { readonly id: string; readonly on: boolean }) => vote(v.id, userId, v.on),
    onSuccess: refresh,
  })

  const remove = useMutation({ mutationFn: withdraw, onSuccess: refresh })

  const rows = list.data ?? []
  const open = rows.filter((p) => p.estat === 'oberta')
  const accepted = rows.filter((p) => p.estat === 'acceptada')
  const mine = rows.filter((p) => p.user_id === userId && p.estat !== 'oberta')
  // La barra és una proporció del líder, no de la base de socis: diu
  // «aquest està a prop» i no «aquest té el 3% de la comi darrere».
  const top = Math.max(1, ...open.map((p) => p.vots))

  return (
    <main className="with-tabbar min-h-dvh bg-app">
      <SafeTop />
      <header className={`pt-6 pb-8 ${GUTTER}`}>
        <div className="flex items-center justify-between gap-6">
          <h1 className="display text-d-md">{t('ideas.title')}</h1>
          {/* Mai no espera la llista. Algú que ha obert aquesta pantalla per dir
              alguna cosa no s'ha de retardar per un recompte. */}
          <Link
            to="/idees/nova"
            className="flex min-h-[48px] flex-none items-center bg-brand-cta px-8 text-lg font-bold text-on-brand no-underline"
          >
            {t('ideas.propose')}
          </Link>
        </div>
        <p className="mt-3 max-w-[340px] text-md text-fg-muted [text-wrap:pretty]">
          {t('ideas.lede')}
        </p>
      </header>

      {queue.queued === 0 ? null : (
        <p
          role="status"
          className={`flex items-center gap-3 pb-6 text-sm font-bold text-[var(--ds-warning-deep)] ${GUTTER}`}
        >
          <span
            aria-hidden="true"
            className="size-[8px] flex-none animate-pulse rounded-full bg-[var(--ds-warning-deep)]"
          />
          {queue.online
            ? t('ideas.queued', { count: queue.queued })
            : t('ideas.queuedOffline', { count: queue.queued })}
        </p>
      )}

      {view.loading ? (
        <>
          <p className={`pb-6 text-sm-lo font-semibold text-fg-muted ${GUTTER}`}>
            {t('ideas.loading')}
          </p>
          <IdeasSkeleton />
        </>
      ) : view.unavailable ? (
        <Failed messageKey={view.messageKey} onRetry={view.retry} />
      ) : rows.length === 0 ? (
        <Empty points={points} />
      ) : (
        <>
          {open.map((p, index) => (
            <OpenRow
              key={p.id}
              proposal={p}
              // Al davant de debò: amb vots, i més que la segona. Amb un empat no en
              // guanya cap, i un cartell per a una que ningú ha votat seria mentida.
              first={index === 0 && p.vots > (open[1]?.vots ?? 0)}
              top={top}
              mine={p.user_id === userId}
              voted={votes.data?.has(p.id) ?? false}
              busy={toggle.isPending || remove.isPending}
              onToggle={(on) => {
                toggle.mutate({ id: p.id, on })
              }}
              onWithdraw={() => {
                remove.mutate(p.id)
              }}
            />
          ))}

          {accepted.map((p) => (
            <AcceptedRow key={p.id} proposal={p} locale={locale} mine={p.user_id === userId} />
          ))}

          {mine.length === 0 ? null : <Mine rows={mine} points={points} locale={locale} />}
        </>
      )}

      {toggle.isError || remove.isError ? (
        <p
          role="alert"
          className={`pt-8 text-md font-bold text-error [text-wrap:pretty] ${GUTTER}`}
        >
          {t(errorKey(toggle.error ?? remove.error))}
        </p>
      ) : null}
    </main>
  )
}

// ── les obertes ───────────────────────────────────────────────────────────────

function OpenRow({
  proposal,
  first,
  top,
  mine,
  voted,
  busy,
  onToggle,
  onWithdraw,
}: {
  readonly proposal: Proposal
  readonly first: boolean
  readonly top: number
  readonly mine: boolean
  readonly voted: boolean
  readonly busy: boolean
  readonly onToggle: (on: boolean) => void
  readonly onWithdraw: () => void
}) {
  const { t } = useTranslation()

  const vota = (
    <button
      type="button"
      disabled={busy}
      aria-pressed={voted}
      onClick={() => {
        onToggle(!voted)
      }}
      className={
        'flex min-h-[48px] min-w-[104px] flex-none items-center justify-center gap-3 border-0 px-6 ' +
        'text-lg font-bold disabled:opacity-60 ' +
        (first
          ? voted
            ? 'bg-[var(--ds-fill-quiet)] text-on-brand'
            : 'bg-on-brand text-brand'
          : voted
            ? 'bg-fg text-app'
            : 'bg-transparent text-fg shadow-[inset_0_0_0_2px_currentColor]')
      }
    >
      {voted ? (
        <svg width="16" height="13" viewBox="0 0 16 13" fill="none" aria-hidden="true">
          <path d="M1.5 6.5 6 11 14.5 1.5" stroke="currentColor" strokeWidth="3" />
        </svg>
      ) : null}
      {voted ? t('ideas.voted') : t('ideas.vote')}
    </button>
  )
  // Qui l'ha proposada, i ara també qui és. L'enllaç només agafa la cara i el nom:
  // la fila ja té el botó de votar, i fer-la tota enllaç voldria dir que prémer
  // «aquesta idea m'agrada» de vegades et porta al perfil d'algú.
  const autor = (
    <MemberLink
      userId={proposal.user_id}
      label={t('nav.proposals')}
      className="flex min-h-[44px] max-w-full items-center gap-4 text-inherit no-underline"
    >
      <Avatar src={proposal.autor?.avatar_url ?? null} size={26} />
      <span className="min-w-0 truncate text-md font-semibold">{proposal.autor?.nombre ?? ''}</span>
    </MemberLink>
  )
  // Només mentre ningú no l'ha avalat. Treure una idea que la gent ha votat
  // també n'elimina el vot, per això la política ho diu i no només aquest botó.
  const esborra =
    mine && proposal.vots === 0 ? (
      <button
        type="button"
        disabled={busy}
        onClick={onWithdraw}
        className="-ml-3 min-h-[44px] border-0 bg-transparent px-3 text-md font-bold text-inherit underline underline-offset-4"
      >
        {t('ideas.withdraw')}
      </button>
    ) : null

  // La que va guanyant ja és un cartell: és el que li passarà si tira endavant.
  if (first) {
    return (
      <article
        data-tinta="vermell"
        className="mb-4 bg-[var(--paper)] px-[var(--ds-gutter)] pt-6 pb-6 text-[var(--lletra)]"
      >
        <p className="display flex items-baseline justify-between gap-6 border-b-[3px] border-current pb-3 text-d-xs">
          <span>{t('ideas.winning')}</span>
          <span className="tabular">{t('ideas.votes', { count: proposal.vots })}</span>
        </p>
        <div className="@container mt-5 max-w-[430px]">
          <Titol as="h2" text={proposal.titol} alt={0.42} linies={3} />
        </div>
        {proposal.descripcio === null ? null : (
          <p className="mt-5 text-lg font-semibold [text-wrap:pretty]">{proposal.descripcio}</p>
        )}
        <div className="mt-5 flex items-center justify-between gap-6">
          <div className="min-w-0">{autor}</div>
          {vota}
        </div>
        {esborra}
      </article>
    )
  }

  return (
    <article className="border-b border-surface-5 px-[var(--ds-gutter)] py-6">
      <div className="flex items-start gap-6">
        <p className="display tabular w-[42px] flex-none text-d-lg leading-[0.85]">
          <span aria-hidden="true">{proposal.vots}</span>
          <span className="sr-only">{t('ideas.votes', { count: proposal.vots })}</span>
        </p>
        <div className="min-w-0 flex-1">
          <h2 className="text-xl leading-[1.2] font-bold [overflow-wrap:anywhere] [text-wrap:pretty]">
            {proposal.titol}
          </h2>
          {proposal.descripcio === null ? null : (
            <p className="mt-2 text-md text-fg-muted [text-wrap:pretty]">{proposal.descripcio}</p>
          )}
        </div>
      </div>
      <div className="mt-3 flex items-center justify-between gap-6 pl-[54px]">
        <div className="min-w-0">{autor}</div>
        {vota}
      </div>
      {esborra}
      <span
        aria-hidden="true"
        style={{ width: `${String(Math.round((proposal.vots / top) * 100))}%` }}
        className="mt-5 block h-[6px] bg-fg"
      />
    </article>
  )
}

function AcceptedRow({
  proposal,
  locale,
  mine,
}: {
  readonly proposal: Proposal
  readonly locale: Locale
  readonly mine: boolean
}) {
  const { t } = useTranslation()
  const when =
    proposal.esdeveniment === null
      ? null
      : formatDateLong(new Date(proposal.esdeveniment.starts_at), locale)

  return (
    <article className="flex items-start gap-6 border-b border-surface-5 px-[var(--ds-gutter)] py-6">
      <p className="display tabular w-[42px] flex-none text-d-lg leading-[0.85] text-fg-muted">
        <span aria-hidden="true">{proposal.vots}</span>
        <span className="sr-only">{t('ideas.votes', { count: proposal.vots })}</span>
      </p>
      <div className="min-w-0 flex-1">
        <p className="display inline-block bg-fg px-4 py-2 text-d-xs text-app">
          {t('ideas.accepted')}
        </p>
        <h2 className="mt-3 text-xl leading-[1.2] font-bold [overflow-wrap:anywhere] [text-wrap:pretty]">
          {proposal.titol}
        </h2>
        <p className="mt-2 text-md text-fg-muted [text-wrap:pretty]">
          {when === null
            ? (proposal.autor?.nombre ?? '')
            : t('ideas.hasDate', {
                who: mine ? t('ideas.byYou') : (proposal.autor?.nombre ?? ''),
                when,
              })}
        </p>
        {proposal.event_id === null ? null : (
          <Link
            to={`/esdeveniment/${proposal.event_id}`}
            className="mt-2 inline-flex min-h-[44px] items-center text-lg font-bold text-fg underline decoration-2 underline-offset-4"
          >
            {t('ideas.goToEvent')}
          </Link>
        )}
      </div>
    </article>
  )
}

// ── les que només són teves ───────────────────────────────────────────────────

function Mine({
  rows,
  points,
  locale,
}: {
  readonly rows: readonly Proposal[]
  readonly points: string
  readonly locale: Locale
}) {
  const { t } = useTranslation()

  return (
    <section className="pt-12">
      <div className={GUTTER}>
        <h2 className="display text-d-s">{t('ideas.mine')}</h2>
        <p className="mt-3 text-md text-fg-muted [text-wrap:pretty]">{t('ideas.mineLede')}</p>
      </div>

      <div className="mt-6">
        {rows.map((p) => (
          <div
            key={p.id}
            className={`flex items-start gap-6 border-t border-surface-4 py-6 ${GUTTER}`}
          >
            <span className="tabular display w-[42px] flex-none text-d-md text-fg-muted">
              {p.vots}
            </span>
            <span className="min-w-0 flex-1">
              {p.estat === 'descartada' ? (
                <span className="eyebrow block text-[var(--ds-warning-deep)]">
                  {t('ideas.discarded')}
                </span>
              ) : null}
              <span className="mt-2 block text-lg font-bold [text-wrap:pretty]">{p.titol}</span>

              {p.estat === 'acceptada' && points !== '' ? (
                <span className="mt-3 block text-sm-lo text-success">
                  <span className="font-bold">{`+${points}`}</span>
                  {` ${t('ideas.minePaid')}`}
                </span>
              ) : null}

              {/* El motiu, i qui l'ha escrit. Un segell sense frase és exactament el que
                  aquesta columna existeix per substituir. */}
              {p.nota_junta === null ? null : (
                <Notice as="span" tone="neutral" size="tight" className="mt-5">
                  <span className="eyebrow block text-[var(--ds-text-muted-lo)]">
                    {t('ideas.juntaSays')}
                  </span>
                  <span className="mt-3 block text-sm text-fg-secondary [text-wrap:pretty]">
                    {p.nota_junta}
                  </span>
                  {p.decisor === null || p.decided_at === null ? null : (
                    <span className="mt-3 block text-sm text-fg-muted">
                      {t('ideas.decidedBy', {
                        who: p.decisor.nombre,
                        when: formatDateLong(new Date(p.decided_at), locale),
                      })}
                    </span>
                  )}
                </Notice>
              )}
            </span>
          </div>
        ))}
      </div>

      <p className={`pt-8 text-sm-lo text-[var(--ds-text-muted-lo)] [text-wrap:pretty] ${GUTTER}`}>
        {t('ideas.privateNote')}
      </p>
    </section>
  )
}

// ── els tres estats ───────────────────────────────────────────────────────────

/**
 * Buit, i convidant.
 *
 * Els tres suggeriments no són farciment: un camp de títol en blanc en una
 * pantalla que algú ha obert per curiositat és on una idea es mor. Tocar-ne un
 * omple el títol, i el formulari continua sent editable.
 */
function Empty({ points }: { readonly points: string }) {
  const { t } = useTranslation()

  return (
    <section className={`pt-6 ${GUTTER}`}>
      <Nota titol={t('ideas.emptyTitle')}>{t('ideas.emptyLede')}</Nota>

      <p className="eyebrow pt-10 text-fg-muted">{t('ideas.emptyPick')}</p>
      <ul className="mt-4">
        {SEEDS.map((key) => (
          <li key={key}>
            <Link
              to={`/idees/nova?titol=${encodeURIComponent(t(key))}`}
              className="flex min-h-[52px] items-center border-b border-surface-4 text-base font-semibold text-fg no-underline"
            >
              {t(key)}
            </Link>
          </li>
        ))}
      </ul>
      <p className="mt-5 text-sm-lo text-[var(--ds-text-muted-lo)] [text-wrap:pretty]">
        {t('ideas.emptyPickNote')}
      </p>

      <Link
        to="/idees/nova"
        className="mt-9 flex min-h-[56px] w-full items-center justify-center bg-brand-cta px-8 text-lg font-bold text-on-brand no-underline [text-wrap:balance]"
      >
        {t('ideas.emptyCta')}
      </Link>
      <p className="mt-6 pb-8 text-sm text-fg-muted [text-wrap:pretty]">
        {t('ideas.emptyFoot', { points })}
      </p>
    </section>
  )
}

/**
 * No és «cap idea».
 *
 * Aquesta pantalla mai no diu que la llista és buida quan no s'ha pogut
 * llegir, perquè les dues coses porten a llocs diferents: una convida i
 * l'altra avisa. Proposar continua funcionant, i dir-ho també.
 *
 * «No s'ha pogut llegir» inclou no haver-ho demanat mai. Fora de línia la
 * consulta es posa en pausa en lloc de fallar, i això solia quedar-se a
 * l'esquelet mentre no hi havia senyal — `useAvailability` també ho compta
 * com a no disponible.
 */
function Failed({
  messageKey,
  onRetry,
}: {
  readonly messageKey: string
  readonly onRetry: () => void
}) {
  const { t } = useTranslation()

  return (
    <section className={`pt-6 pb-8 ${GUTTER}`}>
      <p role="alert" className="display text-d-s [text-wrap:balance]">
        {t('ideas.failed')}
      </p>
      <p className="mt-5 text-md text-fg-secondary [text-wrap:pretty]">{t('ideas.failedSub')}</p>
      <p className="mt-3 text-sm text-fg-muted [text-wrap:pretty]">{t(messageKey)}</p>

      <div className="mt-8 flex flex-wrap gap-5">
        <button
          type="button"
          onClick={onRetry}
          className="min-h-[50px] flex-1 border-0 bg-fg px-6 text-lg font-bold text-app"
        >
          {t('actions.retry')}
        </button>
        <Link
          to="/idees/nova"
          className="flex min-h-[50px] flex-1 items-center justify-center px-6 text-lg font-bold text-fg no-underline shadow-[inset_0_0_0_2px_currentColor]"
        >
          {t('ideas.failedAnyway')}
        </Link>
      </div>

      <div className="mt-10 border-t border-surface-4 pt-8">
        <p className="eyebrow text-fg-muted">{t('ideas.failedVotes')}</p>
        <p className="display mt-3 text-d-sm leading-none text-fg-muted">—</p>
        <p className="mt-3 text-sm text-fg-muted [text-wrap:pretty]">{t('ideas.failedVotesSub')}</p>
      </div>
    </section>
  )
}

function IdeasSkeleton() {
  return (
    <Skeleton>
      {[0, 1, 2].map((i) => (
        <div key={i} className={`flex items-start gap-6 border-b border-surface-4 py-6 ${GUTTER}`}>
          <SkeletonBar w="w-[34px]" h="h-[26px]" className="flex-none" />
          <span className="min-w-0 flex-1">
            <SkeletonBar w="w-[75%]" h="h-[13px]" />
            <SkeletonBar w="w-[45%]" h="h-[11px]" className="mt-4" />
          </span>
          <SkeletonBar w="w-[88px]" h="h-[44px]" className="flex-none" />
        </div>
      ))}
    </Skeleton>
  )
}
