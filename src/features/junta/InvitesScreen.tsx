import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { escolaLabel } from '@/features/member/escolaLabel'
import { formatDateTime } from '@/i18n/format'
import { errorKey } from '@/lib/errors'
import { toLocale } from '@/i18n/locales'
import { Notice } from '@/ui/Notice/Notice'
import { Skeleton, SkeletonBar } from '@/ui/Skeleton/Skeleton'

import { JuntaHeader } from './JuntaHeader'
import { LecturaFallida } from './LecturaFallida'
import { noLlegida } from './noLlegida'
import {
  type InviteRow,
  activeInvite,
  createInvite,
  fetchInvites,
  fetchPending,
  inviteLink,
  juntaKeys,
  revokeInvite,
  setMemberState,
  usesOf,
} from './invitesApi'
import { Confirm } from '@/ui/Confirm/Confirm'
import { Button } from '@/ui/Button/Button'

/**
 * Qui hi entra.
 *
 * Un sol codi viu alhora, i el model que hi ha darrere és el punt: una sola
 * cadena per enganxar al grup, i invalidar-la és una acció en lloc d'una
 * investigació de quin dels nou codis s'ha filtrat. Qui ja hi és, s'hi queda:
 * revocar només tanca la porta darrere d'ells.
 */

const GUTTER = 'px-[var(--ds-gutter)]'
const CODE_DAYS = 7
const CODE_USES = 40

export function InvitesScreen() {
  const { t, i18n } = useTranslation()
  const locale = toLocale(i18n.resolvedLanguage)
  const client = useQueryClient()
  const [copied, setCopied] = useState(false)
  const [confirming, setConfirming] = useState(false)

  const invites = useQuery({ queryKey: juntaKeys.invites(), queryFn: fetchInvites })
  const pending = useQuery({ queryKey: juntaKeys.pending(), queryFn: fetchPending })

  const rotate = useMutation({
    mutationFn: async (current: InviteRow | null) => {
      if (current) await revokeInvite(current.id)
      const expires = new Date(Date.now() + CODE_DAYS * 24 * 60 * 60 * 1000)
      await createInvite(expires, CODE_USES)
    },
    onSuccess: async () => {
      setConfirming(false)
      await client.invalidateQueries({ queryKey: juntaKeys.invites() })
    },
  })

  // La fila desapareix en el moment que es decideix, així que la confirmació
  // s'ha de prendre abans que la llista es torni a carregar, o no quedaria
  // res a qui anomenar. El mateix truc que la pantalla de punts, que fa una
  // foto del recompte abans de buidar la selecció.
  const [decided, setDecided] = useState<{ nombre: string; estat: 'actiu' | 'baixa' } | null>(null)
  const [deciding, setDeciding] = useState<string | null>(null)
  const [refusing, setRefusing] = useState<string | null>(null)

  const decide = useMutation({
    mutationFn: ({ id, estat }: { id: string; estat: 'actiu' | 'baixa'; nombre: string }) =>
      setMemberState(id, estat),
    onSuccess: async (_data, variables) => {
      setDecided({ nombre: variables.nombre, estat: variables.estat })
      setDeciding(null)
      setRefusing(null)
      await client.invalidateQueries({ queryKey: juntaKeys.pending() })
    },
    onError: () => {
      setDeciding(null)
    },
  })

  const live = activeInvite(invites.data ?? [])
  const shareText =
    live === null
      ? ''
      : t('junta.invites.shareText', { link: inviteLink(live.codi), code: live.codi })

  async function copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(shareText)
      setCopied(true)
      setTimeout(() => {
        setCopied(false)
      }, 2500)
    } catch {
      // Permís del portapapers denegat, o origen no segur. El text és a la pantalla
      // i es pot seleccionar, que és el recurs que sempre funciona.
      setCopied(false)
    }
  }

  return (
    <main className="min-h-dvh bg-app pb-[calc(var(--ds-safe-bottom)+24px)]">
      <JuntaHeader
        viaHistory
        to="/junta"
        className="lg:hidden"
        label={t('junta.back')}
        title={t('junta.invites.title')}
      />

      {/* El mòbil posa el títol de la pàgina a la capçalera per on es torna enrere.
          En un portàtil aquesta capçalera és la barra de dalt, així que el
          títol necessita una fila pròpia; i la pàgina necessita un h1 de tota
          manera. */}
      <div className="hidden items-center border-b border-surface-5 px-14 py-7 lg:flex">
        <h1 className="display text-d-md">{t('junta.invites.title')}</h1>
      </div>

      <div className="lg:grid lg:grid-cols-[404px_1fr] lg:items-start lg:gap-15 lg:px-14 lg:pb-16">
        <section className={`pt-8 ${GUTTER}`}>
          <h2 className="eyebrow text-fg">{t('junta.invites.whoEnters')}</h2>
          <p className="mt-4 text-sm text-fg-muted [text-wrap:pretty]">
            {t('junta.invites.oneCode')}
          </p>

          {noLlegida(invites) ? (
            <LecturaFallida query={invites} className="mt-8" />
          ) : invites.isPending ? (
            <CodeSkeleton />
          ) : live === null ? (
            <div className="mt-8 border-[1.5px] border-dashed border-[var(--ds-border-input)] bg-surface-1 px-9 py-8">
              <p className="text-md text-fg-secondary [text-wrap:pretty]">
                {t('junta.invites.none')}
              </p>
            </div>
          ) : (
            <>
              <div className="mt-8 border border-border-strong bg-surface-1 px-9 py-8">
                <p className="eyebrow-sm text-fg-muted">{t('junta.invites.activeCode')}</p>
                <p className="display mt-4 text-d-sm tracking-[0.02em]">{live.codi}</p>
                <p className="mt-4 text-sm font-semibold text-fg-muted [text-wrap:pretty]">
                  {live.expires_at === null
                    ? t('junta.invites.neverExpires')
                    : t('junta.invites.expires', {
                        when: formatDateTime(new Date(live.expires_at), locale),
                      })}
                </p>
                <p className="mt-2 text-sm font-semibold text-fg-muted">
                  {live.max_usos === null
                    ? t('junta.invites.usesOpen', { used: usesOf(live) })
                    : t('junta.invites.uses', { used: usesOf(live), max: live.max_usos })}
                </p>
              </div>

              <p className="eyebrow-sm mt-9 text-fg-muted">{t('junta.invites.willPaste')}</p>
              <Notice size="tight" className="mt-4">
                {shareText}
              </Notice>

              <Button className="mt-6" onClick={() => void copy()}>
                {copied ? t('junta.invites.copied') : t('junta.invites.copy')}
              </Button>
            </>
          )}

          {/* Amb codi viu, dos temps. Aquest botó revoca a l'instant l'enllaç
              que hi ha enganxat al grup de WhatsApp: un toc per error i deixa
              de funcionar per a cent persones que no se n'assabenten fins que
              algú es queixa. Sense codi viu no hi ha res a perdre i queda d'un
              toc, com abans. */}
          {invites.data === undefined ? null : confirming ? (
            <div className="mt-9">
              <p className="text-sm-lo text-fg-muted-lo [text-wrap:pretty]">
                {t('junta.invites.killSure')}
              </p>
              <div className="mt-5 flex gap-4">
                <Button
                  variant="secondary"
                  size="sm"
                  className="flex-1"
                  disabled={rotate.isPending}
                  onClick={() => {
                    rotate.mutate(live)
                  }}
                >
                  {rotate.isPending ? t('state.updating') : t('junta.invites.killAndRemake')}
                </Button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirming(false)
                  }}
                  className="min-h-[46px] flex-none px-5 text-md font-bold text-fg-muted"
                >
                  {t('actions.cancel')}
                </button>
              </div>
            </div>
          ) : (
            <>
              {live === null ? (
                <Button
                  className="mt-9"
                  disabled={rotate.isPending}
                  onClick={() => {
                    rotate.mutate(live)
                  }}
                >
                  {rotate.isPending ? t('state.updating') : t('junta.invites.makeFirst')}
                </Button>
              ) : (
                <button
                  type="button"
                  disabled={rotate.isPending}
                  onClick={() => {
                    setConfirming(true)
                  }}
                  className="mt-9 min-h-[44px] cursor-pointer border-0 bg-transparent p-0 text-left text-md font-bold text-fg underline underline-offset-2 disabled:opacity-70"
                >
                  {rotate.isPending ? t('state.updating') : t('junta.invites.killAndRemake')}
                </button>
              )}
              <p className="mt-2 text-sm text-fg-muted-lo [text-wrap:pretty]">
                {t('junta.invites.killExplains')}
              </p>
            </>
          )}
          {rotate.isError ? (
            <p role="alert" className="mt-4 text-md font-bold text-error">
              {t(errorKey(rotate.error))}
            </p>
          ) : null}
        </section>

        <section className={`pt-12 ${GUTTER}`}>
          <h2 className="eyebrow text-fg">{t('junta.invites.wantIn')}</h2>

          {decide.isError ? (
            <p role="alert" className="pt-6 text-md font-bold text-error [text-wrap:pretty]">
              {t(errorKey(decide.error))}
            </p>
          ) : null}

          {decided === null ? null : (
            <p
              role="status"
              className={
                'pt-6 text-md font-bold [text-wrap:pretty] ' +
                (decided.estat === 'actiu' ? 'text-success' : 'text-fg-muted')
              }
            >
              {decided.estat === 'actiu'
                ? t('junta.invites.letInDone', { name: decided.nombre })
                : t('junta.invites.rejectDone', { name: decided.nombre })}
            </p>
          )}

          {noLlegida(pending) ? (
            <LecturaFallida query={pending} className="py-8" />
          ) : pending.isPending ? (
            <PendingSkeleton />
          ) : (pending.data?.length ?? 0) === 0 ? (
            <p className="py-8 text-md text-fg-muted [text-wrap:pretty]">
              {t('junta.invites.nobodyWaiting')}
            </p>
          ) : (
            <ul className="mt-2">
              {pending.data?.map((p) => (
                <li
                  key={p.id}
                  className="flex flex-wrap items-center gap-4 border-b border-surface-4 py-[15px]"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-base font-bold">{p.nombre}</p>
                    <p className="mt-[3px] text-sm-lo text-[var(--ds-text-muted-lo)]">
                      {escolaLabel(p, t) ?? t('junta.invites.noSchool')}
                      {' · '}
                      {formatDateTime(new Date(p.created_at), locale)}
                    </p>
                  </div>
                  {refusing === p.id ? (
                    <Confirm
                      className="w-full"
                      cta={t('junta.invites.rejectCta')}
                      cancel={t('actions.cancel')}
                      busy={deciding !== null}
                      onConfirm={() => {
                        setDeciding(p.id)
                        decide.mutate({ id: p.id, estat: 'baixa', nombre: p.nombre })
                      }}
                      onCancel={() => {
                        setRefusing(null)
                      }}
                    >
                      <p className="text-sm-lo text-fg-muted-lo [overflow-wrap:anywhere] [text-wrap:pretty]">
                        {t('junta.invites.rejectSure', { name: p.nombre })}
                      </p>
                    </Confirm>
                  ) : (
                    <>
                      <Button
                        variant="secondary"
                        size="sm"
                        className="flex-none"
                        disabled={deciding !== null}
                        onClick={() => {
                          setRefusing(p.id)
                        }}
                      >
                        {t('junta.invites.reject')}
                      </Button>
                      <Button
                        size="sm"
                        className="flex-none"
                        disabled={deciding !== null}
                        onClick={() => {
                          setDeciding(p.id)
                          decide.mutate({ id: p.id, estat: 'actiu', nombre: p.nombre })
                        }}
                      >
                        {t('junta.invites.letIn')}
                      </Button>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}

          <p className="mt-8 text-sm text-[var(--ds-text-muted-lo)] [text-wrap:pretty]">
            {t('junta.invites.askFirst')}
          </p>
        </section>
      </div>
    </main>
  )
}

/**
 * El plafó del codi viu: la caixa, el codi en gran, les dues línies de sota, el
 * text per enganxar i el botó de copiar.
 *
 * És la meitat de la pantalla que decideix l'alçada de tot. Amb un «Carregant…»
 * de vuit píxels, el botó de copiar apareixia de cop dos-cents més avall.
 */
function CodeSkeleton() {
  return (
    <Skeleton>
      <div className="mt-8 border border-border-strong bg-surface-1 px-9 py-8">
        <SkeletonBar w="w-[38%]" h="h-[10px]" />
        <SkeletonBar w="w-[62%]" h="h-[30px]" className="mt-4" />
        <SkeletonBar w="w-[70%]" h="h-[12px]" className="mt-4" />
        <SkeletonBar w="w-[45%]" h="h-[12px]" className="mt-2" />
      </div>
      <SkeletonBar w="w-[42%]" h="h-[10px]" className="mt-9" />
      <SkeletonBar w="w-full" h="h-[62px]" className="mt-4" />
      <SkeletonBar w="w-full" h="h-[56px]" className="mt-6" />
    </Skeleton>
  )
}

/** Qui espera a la porta: nom, escola i data, i els dos botons de decidir. */
function PendingSkeleton() {
  return (
    <Skeleton className="mt-2">
      {[0, 1, 2].map((i) => (
        <div key={i} className="flex items-center gap-4 border-b border-surface-4 py-[15px]">
          <div className="min-w-0 flex-1">
            <SkeletonBar w="w-[58%]" h="h-[15px]" />
            <SkeletonBar w="w-[80%]" h="h-[10px]" className="mt-[3px]" />
          </div>
          <SkeletonBar w="w-[72px]" h="h-[44px]" className="flex-none" />
          <SkeletonBar w="w-[78px]" h="h-[44px]" className="flex-none" />
        </div>
      ))}
    </Skeleton>
  )
}
