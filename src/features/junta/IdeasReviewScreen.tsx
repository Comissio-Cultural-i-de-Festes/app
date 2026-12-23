import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { type Proposal, decide, fetchProposals, proposalKeys } from '@/features/proposals/api'
import { eventTitle } from '@/features/event/title'
import { useUserId } from '@/features/session/useUserId'
import { errorKey } from '@/lib/errors'
import { Avatar } from '@/ui/Avatar/Avatar'

import { fetchJuntaEvents, juntaEventKeys, juntaHorizonIso } from './eventsApi'
import { INPUT } from './formBits'
import { Skeleton, SkeletonBar } from '@/ui/Skeleton/Skeleton'
import { JuntaHeader } from './JuntaHeader'
import { Button, ButtonLink } from '@/ui/Button/Button'

/**
 * Rebutjar demana motiu, que és l'única cosa que rep la persona; la RPC també ho
 * exigeix.
 */

const GUTTER = 'px-[var(--ds-gutter)]'

export function IdeasReviewScreen() {
  const { t } = useTranslation()
  const client = useQueryClient()
  const jo = useUserId()
  const [open, setOpen] = useState<{ id: string; accepta: boolean } | null>(null)
  const [nota, setNota] = useState('')
  const [event, setEvent] = useState('')
  const [note, setNote] = useState<string | null>(null)

  const list = useQuery({ queryKey: proposalKeys.list(), queryFn: fetchProposals })
  const events = useQuery({
    queryKey: juntaEventKeys.list(juntaHorizonIso()),
    queryFn: () => fetchJuntaEvents(juntaHorizonIso()),
  })

  const send = useMutation({
    mutationFn: (v: { readonly id: string; readonly accepta: boolean }) =>
      decide(v.id, v.accepta, nota, v.accepta ? event : null),
    onSuccess: async (result) => {
      setNote(result === 'ja_decidida' ? t('ideas.alreadyDecided') : null)
      setOpen(null)
      setNota('')
      setEvent('')
      await client.invalidateQueries({ queryKey: proposalKeys.list() })
    },
  })

  const rows = (list.data ?? []).filter((p) => p.estat === 'oberta')

  return (
    <main className="min-h-dvh bg-app pb-[calc(var(--ds-safe-bottom)+32px)] lg:mx-auto lg:max-w-[960px]">
      <JuntaHeader
        viaHistory
        to="/junta"
        label={t('junta.back')}
        title={t('ideas.juntaTitle')}
        senseTornar
      />

      <div className={`pt-8 ${GUTTER}`}>
        <p className="text-md text-fg-secondary [text-wrap:pretty]">{t('ideas.juntaLede')}</p>
        {/* Mentre carrega no es diu «0 obertes». */}
        {list.isPending ? null : (
          <p className="mt-3 text-sm text-[var(--ds-text-muted-lo)]">
            {t('ideas.juntaOpen', { count: rows.length })}
          </p>
        )}
        {note === null ? null : (
          <p role="status" className="pt-6 text-md font-bold text-warning">
            {note}
          </p>
        )}
        {send.isError ? (
          <p role="alert" className="pt-6 text-md font-bold text-error [text-wrap:pretty]">
            {t(errorKey(send.error))}
          </p>
        ) : null}
      </div>

      {list.isPending ? (
        <IdeasSkeleton />
      ) : list.isError ? (
        <p role="alert" className={`pt-10 text-md font-bold text-error ${GUTTER}`}>
          {t(errorKey(list.error))}
        </p>
      ) : (
        <ul className="mt-8">
          {rows.map((p) => (
            <li key={p.id} className="border-t border-surface-4">
              <Row proposal={p} />

              {open?.id === p.id ? (
                <Panel
                  ideaId={p.id}
                  accepta={open.accepta}
                  nota={nota}
                  event={event}
                  events={events.data ?? []}
                  busy={send.isPending}
                  onNota={setNota}
                  onEvent={setEvent}
                  onCancel={() => {
                    setOpen(null)
                    setNota('')
                  }}
                  onSend={() => {
                    send.mutate({ id: p.id, accepta: open.accepta })
                  }}
                />
              ) : (
                <div className={`flex flex-wrap gap-4 pb-7 ${GUTTER}`}>
                  {p.user_id === jo ? (
                    <p className="min-w-0 flex-1 self-center text-sm text-fg-secondary [text-wrap:pretty]">
                      {t('errors.ideaPropia')}
                    </p>
                  ) : (
                    <Button
                      size="sm"
                      className="flex-1"
                      onClick={() => {
                        setNote(null)
                        setNota('')
                        setOpen({ id: p.id, accepta: true })
                      }}
                    >
                      {t('ideas.accept')}
                    </Button>
                  )}
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setNote(null)
                      setNota('')
                      setOpen({ id: p.id, accepta: false })
                    }}
                  >
                    {t('ideas.discard')}
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </main>
  )
}

function Row({ proposal }: { readonly proposal: Proposal }) {
  return (
    <div className={`flex items-start gap-6 pt-6 pb-5 ${GUTTER}`}>
      <span className="display tabular w-[44px] flex-none text-center text-d-sm text-brand-label">
        {proposal.vots}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-base font-bold [text-wrap:pretty]">{proposal.titol}</span>
        <span className="mt-2 flex items-center gap-3">
          <Avatar src={proposal.autor?.avatar_url ?? null} size={26} />
          <span className="min-w-0 truncate text-sm-lo text-[var(--ds-text-muted-lo)]">
            {proposal.autor?.nombre ?? ''}
          </span>
        </span>
        {proposal.descripcio === null ? null : (
          <span className="mt-3 block text-sm-lo text-fg-muted [text-wrap:pretty]">
            {proposal.descripcio}
          </span>
        )}
      </span>
    </div>
  )
}

/** En rebutjar, nota obligatòria; en acceptar, un pla nou o un que ja hi és. */
function Panel({
  ideaId,
  accepta,
  nota,
  event,
  events,
  busy,
  onNota,
  onEvent,
  onCancel,
  onSend,
}: {
  readonly ideaId: string
  readonly accepta: boolean
  readonly nota: string
  readonly event: string
  // El títol pot venir null pel tipus de la vista (migració 44).
  readonly events: readonly { readonly id: string; readonly titulo: string | null }[]
  readonly busy: boolean
  readonly onNota: (v: string) => void
  readonly onEvent: (v: string) => void
  readonly onCancel: () => void
  readonly onSend: () => void
}) {
  const { t } = useTranslation()
  const ready = accepta ? event !== '' : nota.trim() !== ''

  return (
    <div className={`bg-surface-3 pt-6 pb-7 ${GUTTER}`}>
      {accepta ? (
        <ButtonLink size="sm" className="w-full" to={`/junta/esdeveniment/nou?idea=${ideaId}`}>
          {t('ideas.newEvent')}
        </ButtonLink>
      ) : (
        <p className="eyebrow text-fg">{t('ideas.whyNot')}</p>
      )}

      {accepta && events.length > 0 ? (
        <>
          <label className="eyebrow mt-8 block text-fg" htmlFor="idea-event">
            {t('ideas.pickEvent')}
          </label>
          <select
            id="idea-event"
            value={event}
            onChange={(e) => {
              onEvent(e.target.value)
            }}
            className={INPUT}
          >
            <option value="">—</option>
            {events.map((e) => (
              <option key={e.id} value={e.id}>
                {eventTitle(e.titulo)}
              </option>
            ))}
          </select>
        </>
      ) : null}

      {accepta && events.length === 0 ? null : (
        <textarea
          value={nota}
          onChange={(e) => {
            onNota(e.target.value)
          }}
          rows={3}
          maxLength={500}
          aria-label={accepta ? t('ideas.whyYes') : t('ideas.whyNot')}
          placeholder={accepta ? t('ideas.whyYes') : ''}
          className={`${INPUT} resize-y`}
        />
      )}

      {/* Es diu abans del botó, no després. Qui està a punt de rebutjar una idea
          ha de saber que la frase que escriu és tot el que rep l'altra
          persona. */}
      {accepta ? null : (
        <p className="mt-4 text-sm-lo text-[var(--ds-text-muted-lo)] [text-wrap:pretty]">
          {t('ideas.whyNotNote')}
        </p>
      )}

      <div className="mt-6 flex flex-wrap justify-end gap-4">
        {accepta && events.length === 0 ? null : (
          <Button
            variant="secondary"
            size="sm"
            className="flex-1"
            disabled={!ready || busy}
            onClick={onSend}
          >
            {busy ? t('state.updating') : accepta ? t('ideas.link') : t('ideas.discard')}
          </Button>
        )}
        <Button variant="ghost" size="sm" onClick={onCancel}>
          {t('actions.cancel')}
        </Button>
      </div>
    </div>
  )
}

/** Els vots a l'esquerra, el títol i qui la va dir, i la parella de botons. */
function IdeasSkeleton() {
  return (
    <Skeleton className="mt-8">
      {[0, 1, 2].map((i) => (
        <div key={i} className="border-t border-surface-4">
          <div className={`flex items-start gap-6 pt-6 pb-5 ${GUTTER}`}>
            <SkeletonBar w="w-[44px]" h="h-[28px]" className="flex-none" />
            <div className="min-w-0 flex-1">
              <SkeletonBar w="w-[80%]" h="h-[15px]" />
              <div className="mt-2 flex items-center gap-3">
                <SkeletonBar w="w-[20px]" h="h-[20px]" className="flex-none rounded-round" />
                <SkeletonBar w="w-[38%]" h="h-[10px]" />
              </div>
            </div>
          </div>
          <div className={`flex gap-4 pb-7 ${GUTTER}`}>
            <SkeletonBar w="w-full" h="h-[46px]" className="flex-1" />
            <SkeletonBar w="w-[92px]" h="h-[46px]" className="flex-none" />
          </div>
        </div>
      ))}
    </Skeleton>
  )
}
