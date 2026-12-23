import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { useMyProfile } from '@/features/session/useMyProfile'
import { formatDayMonth } from '@/i18n/format'
import { toLocale } from '@/i18n/locales'
import { errorKey } from '@/lib/errors'
import { matchesName } from '@/lib/nom'
import type { MemberRole } from '@/lib/model'
import { Avatar } from '@/ui/Avatar/Avatar'
import { Confirm } from '@/ui/Confirm/Confirm'
import { Skeleton, SkeletonBar } from '@/ui/Skeleton/Skeleton'

import { JuntaHeader } from './JuntaHeader'
import { LecturaFallida } from './LecturaFallida'
import { noLlegida } from './noLlegida'
import { memberKeys } from './membersApi'
import {
  type RoleChange,
  type RoleRow,
  fetchAdmins,
  fetchMembers,
  fetchRoleChanges,
  roleKeys,
  setRole,
} from './rolesApi'
import { TransferBlock } from './TransferBlock'
import { Button } from '@/ui/Button/Button'

/**
 * Rols en pantalla pròpia. Cada opció diu què es perd. Un admin només pot nomenar; la
 * base ho comprova igualment.
 */

const GUTTER = 'px-[var(--ds-gutter)]'
const ROLES: readonly MemberRole[] = ['member', 'admin', 'owner']

type Translate = ReturnType<typeof useTranslation>['t']

export function RolesScreen() {
  const { t, i18n } = useTranslation()
  const locale = toLocale(i18n.resolvedLanguage)
  const client = useQueryClient()
  const { data: me } = useMyProfile()
  const owner = me?.role === 'owner'

  const [open, setOpen] = useState<string | null>(null)
  const [confirming, setConfirming] = useState<RoleRow | null>(null)
  const [done, setDone] = useState<{ readonly nombre: string; readonly role: MemberRole } | null>(
    null,
  )
  const [picking, setPicking] = useState(false)

  const admins = useQuery({ queryKey: roleKeys.admins(), queryFn: fetchAdmins })
  const changes = useQuery({ queryKey: roleKeys.changes(), queryFn: fetchRoleChanges })
  const members = useQuery({
    queryKey: roleKeys.members(),
    queryFn: fetchMembers,
    enabled: picking,
  })

  // El nom ve amb la crida: en baixar algú, la seva fila desapareix de la llista.
  const change = useMutation({
    mutationFn: ({ id, role }: { id: string; role: MemberRole; nombre: string }) =>
      setRole(id, role),
    onMutate: () => {
      setDone(null)
    },
    onSuccess: async (_data, { nombre, role }) => {
      setDone({ nombre, role })
      setOpen(null)
      setConfirming(null)
      setPicking(false)
      await refresh(client)
    },
  })

  const rows = admins.data ?? []

  return (
    <main className="min-h-dvh bg-app pb-14 lg:mx-auto lg:max-w-[960px]">
      <JuntaHeader
        viaHistory
        to="/junta"
        label={t('junta.back')}
        title={t('junta.roles.title')}
        senseTornar
      />

      <div className={`pt-8 ${GUTTER}`}>
        <p className="text-md text-fg-secondary [text-wrap:pretty]">{t('junta.roles.what')}</p>
        <p className="mt-6 text-sm-lo text-fg-muted-lo [text-wrap:pretty]">
          {t('junta.roles.audited')}
        </p>
      </div>

      {noLlegida(admins) ? (
        <LecturaFallida query={admins} />
      ) : admins.isPending ? (
        <RolesSkeleton />
      ) : (
        <ul className="mt-10">
          {rows.map((row) => {
            const isMe = row.id === me?.id
            // Qui es pot tocar: un owner pot tocar qualsevol altre; un admin,
            // ningú. I ningú no es toca a si mateix, que és el que fa que el
            // traspàs hagi de ser una funció a part.
            const editable = owner && !isMe
            const opened = open === row.id
            const confirmingThis = confirming?.id === row.id

            return (
              <li
                key={row.id}
                className={
                  'border-b border-surface-4 ' +
                  (opened || confirmingThis ? 'bg-brand-tint-soft' : '')
                }
              >
                <div className={`flex min-h-[64px] items-center gap-5 py-6 ${GUTTER}`}>
                  <Avatar src={row.avatar_url} size={36} ring={isMe} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-lg font-bold">{row.nombre}</span>
                    <span className="mt-[2px] block text-sm-lo text-fg-muted">
                      {isMe ? `${t('junta.roles.you')} · ` : ''}
                      {row.escola === null
                        ? t('junta.invites.noSchool')
                        : t(`escola.${row.escola}`)}
                    </span>
                  </span>

                  {row.role === 'owner' ? (
                    <RoleTag role="owner" />
                  ) : editable ? (
                    <button
                      type="button"
                      onClick={() => {
                        setConfirming(null)
                        setOpen(opened ? null : row.id)
                      }}
                      className="flex min-h-[44px] flex-none items-center px-3 text-md font-bold text-fg underline underline-offset-4"
                    >
                      {opened ? t('junta.roles.leaveIt') : t('junta.roles.change')}
                    </button>
                  ) : (
                    <RoleTag role={row.role} />
                  )}
                </div>

                {/* S'obre a la fila, com la confirmació de baixa a Socis: cap
                    modal. La fila es tenyeix per dir quina està oberta. */}
                {opened ? (
                  <div className={`pb-9 ${GUTTER}`}>
                    <p className="eyebrow-sm text-fg-muted">
                      {t('junta.roles.whatIs', { name: row.nombre })}
                    </p>
                    <div className="mt-5 flex flex-col gap-3">
                      {ROLES.map((role) => (
                        <RoleOption
                          key={role}
                          role={role}
                          current={row.role === role}
                          onPick={() => {
                            if (role === 'member') {
                              setConfirming(row)
                              setOpen(null)
                            } else {
                              change.mutate({ id: row.id, role, nombre: row.nombre })
                            }
                          }}
                        />
                      ))}
                    </div>
                  </div>
                ) : null}

                {confirmingThis ? (
                  <div className={`pb-9 ${GUTTER}`}>
                    <p className="text-md font-bold leading-[1.4] [text-wrap:pretty]">
                      {t('junta.roles.demoteTitle', { name: row.nombre })}
                    </p>
                    <p className="mt-4 text-sm-lo leading-[1.4] text-fg-muted-lo [text-wrap:pretty]">
                      {t('junta.roles.demoteBody')}
                    </p>
                    <div className="mt-7 flex gap-4">
                      <Button
                        variant="secondary"
                        size="sm"
                        className="flex-1"
                        disabled={change.isPending}
                        onClick={() => {
                          change.mutate({ id: row.id, role: 'member', nombre: row.nombre })
                        }}
                      >
                        {t('junta.roles.demote')}
                      </Button>
                      <button
                        type="button"
                        onClick={() => setConfirming(null)}
                        className="flex min-h-[46px] flex-none items-center justify-center px-5 font-body text-md font-bold text-fg underline underline-offset-4"
                      >
                        {t('junta.roles.leaveIt')}
                      </button>
                    </div>
                  </div>
                ) : null}
              </li>
            )
          })}
        </ul>
      )}

      {/* Una línia verda que sobreviu que la fila canviï de lloc, com a Socis i
          a Invitacions: en baixar algú desapareix de la llista, i una
          confirmació dins de la fila se n'aniria amb ella. */}
      {done ? (
        <p role="status" className={`pt-8 text-md font-bold text-success ${GUTTER}`}>
          {t('junta.roles.now', { name: done.nombre, role: t(`junta.roles.role.${done.role}`) })}
        </p>
      ) : null}

      {change.isError ? (
        <p role="alert" className={`pt-6 text-md font-bold text-error ${GUTTER}`}>
          {t(errorKey(change.error))}
        </p>
      ) : null}

      <div className={`pt-8 ${GUTTER}`}>
        {admins.data === undefined ? null : picking && noLlegida(members) ? (
          <LecturaFallida query={members} className="" />
        ) : picking ? (
          <MemberPicker
            rows={members.data ?? []}
            loading={members.isPending}
            busy={change.isPending}
            onPick={(row) => {
              change.mutate({ id: row.id, role: 'admin', nombre: row.nombre })
            }}
            onCancel={() => setPicking(false)}
          />
        ) : (
          <Button variant="secondary" onClick={() => setPicking(true)}>
            {t('junta.roles.nameAdmin')}
          </Button>
        )}
      </div>

      {noLlegida(changes) ? (
        <LecturaFallida query={changes} />
      ) : (
        <RecentChanges rows={changes.data ?? []} pending={changes.isPending} locale={locale} />
      )}

      {/* Només l'owner. La base ho refusaria igualment, i un bloc que sempre
          falla és pitjor que cap. */}
      {owner && admins.data !== undefined ? (
        <TransferBlock admins={rows.filter((r) => r.role === 'admin')} />
      ) : null}
    </main>
  )
}

async function refresh(client: ReturnType<typeof useQueryClient>): Promise<void> {
  await client.invalidateQueries({ queryKey: roleKeys.admins() })
  await client.invalidateQueries({ queryKey: roleKeys.members() })
  await client.invalidateQueries({ queryKey: roleKeys.changes() })
  // I la llista de Socis, que ensenya el rol de cadascú i tenia la seva pròpia
  // clau: sense això el rètol d'allà es queda dient el rol d'abans.
  await client.invalidateQueries({ queryKey: memberKeys.list() })
}

function RoleOption({
  role,
  current,
  onPick,
}: {
  readonly role: MemberRole
  readonly current: boolean
  readonly onPick: () => void
}) {
  const { t } = useTranslation()
  // L'owner surt desactivat amb el motiu escrit i no amagat: la pregunta «com
  // es dóna la propietat?» s'ha de contestar allà on es fa.
  const locked = role === 'owner'

  return (
    <button
      type="button"
      disabled={locked || current}
      onClick={onPick}
      className={
        'flex min-h-[56px] w-full items-start gap-6 border-[1.5px] px-7 py-6 text-left ' +
        (locked
          ? 'border-surface-5 bg-transparent opacity-45'
          : current
            ? 'border-brand-cta bg-brand-cta text-on-brand'
            : 'border-[var(--ds-border-input)] bg-surface-1')
      }
    >
      <span
        aria-hidden="true"
        className={
          'mt-[1px] grid size-[22px] flex-none place-items-center rounded-full border-[1.5px] ' +
          (current ? 'border-on-brand' : 'border-[var(--ds-border-input)]')
        }
      >
        {current ? <span className="block size-3 rounded-full bg-on-brand" /> : null}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-body text-base font-bold">{t(`junta.roles.role.${role}`)}</span>
        <span
          className={
            'mt-[3px] block font-body text-sm-lo leading-[1.35] [text-wrap:pretty] ' +
            (current ? '' : 'text-fg-muted-lo')
          }
        >
          {current ? t('junta.roles.currently') : t(`junta.roles.means.${role}`)}
        </span>
      </span>
    </button>
  )
}

function RoleTag({ role }: { readonly role: MemberRole }) {
  const { t } = useTranslation()
  return (
    <span className="flex-none text-sm-lo font-bold text-brand-label">
      {t(`junta.roles.role.${role}`)}
    </span>
  )
}

function RecentChanges({
  rows,
  pending,
  locale,
}: {
  readonly rows: readonly RoleChange[]
  readonly pending: boolean
  readonly locale: ReturnType<typeof toLocale>
}) {
  const { t } = useTranslation()

  return (
    <section className={`mt-14 border-t border-surface-5 pt-9 ${GUTTER}`}>
      <h2 className="eyebrow text-fg">{t('junta.roles.recent')}</h2>

      {pending ? (
        <Skeleton className="mt-1">
          {[0, 1].map((i) => (
            <div key={i} className="flex items-start gap-5 border-b border-surface-4 py-[13px]">
              <SkeletonBar w="w-[52px]" h="h-[12px]" className="flex-none" />
              <SkeletonBar w="w-[70%]" h="h-[14px]" />
            </div>
          ))}
        </Skeleton>
      ) : rows.length === 0 ? (
        <p className="py-7 text-md text-fg-muted [text-wrap:pretty]">
          {t('junta.roles.recentEmpty')}
        </p>
      ) : (
        <ul className="mt-1">
          {rows.map((row) => (
            <li key={row.id} className="flex items-start gap-5 border-b border-surface-4 py-[13px]">
              <p className="w-[52px] flex-none text-sm-lo font-semibold text-fg-dim">
                {formatDayMonth(new Date(row.created_at), locale)}
              </p>
              <p className="flex-1 text-md leading-[1.35] text-fg-secondary [text-wrap:pretty]">
                {sentence(row, t)}
              </p>
            </li>
          ))}
        </ul>
      )}

      <Link
        to="/junta/registre"
        className="flex min-h-[48px] items-center text-lg font-bold text-fg underline underline-offset-4"
      >
        {t('junta.roles.wholeLog')} ›
      </Link>
    </section>
  )
}

/** Quatre frases senceres perquè no es componen igual en els tres idiomes. */
function sentence(row: RoleChange, t: Translate) {
  const actor = row.actor ?? t('junta.roles.someone')
  const target = row.target ?? t('junta.roles.someoneElse')

  if (row.accio === 'transfer_owner') return t('junta.roles.log.transfer', { actor, target })
  if (row.to === 'member') return t('junta.roles.log.demoted', { actor, target })
  if (row.to === 'owner') return t('junta.roles.log.promotedOwner', { actor, target })
  return t('junta.roles.log.named', { actor, target })
}

function MemberPicker({
  rows,
  loading,
  busy,
  onPick,
  onCancel,
}: {
  readonly rows: readonly RoleRow[]
  readonly loading: boolean
  readonly busy: boolean
  readonly onPick: (row: RoleRow) => void
  readonly onCancel: () => void
}) {
  const { t } = useTranslation()
  const [query, setQuery] = useState('')

  const [asking, setAsking] = useState<string | null>(null)
  const needle = query.trim()
  const shown = needle === '' ? rows : rows.filter((r) => matchesName(r.nombre, needle))

  return (
    <div className="border-[1.5px] border-[var(--ds-border-input)] bg-surface-1 focus-within:border-brand-strong">
      <div className="flex items-center gap-4 border-b border-surface-5 p-6">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          type="search"
          enterKeyHint="search"
          aria-label={t('junta.roles.searchMember')}
          placeholder={t('junta.roles.searchMember')}
          className="min-h-[44px] min-w-0 flex-1 bg-transparent text-lg font-semibold text-fg outline-none placeholder:font-medium placeholder:text-fg-faint"
        />
        <button
          type="button"
          onClick={onCancel}
          className="min-h-[44px] flex-none px-2 text-md font-bold text-fg underline underline-offset-4"
        >
          {t('actions.cancel')}
        </button>
      </div>

      {loading ? (
        <Skeleton>
          {[0, 1, 2].map((i) => (
            <div
              key={i}
              className="flex min-h-[52px] items-center gap-4 border-b border-surface-4 px-6 py-5"
            >
              <SkeletonBar w="w-[32px]" h="h-[32px]" className="flex-none rounded-round" />
              <SkeletonBar w="w-[46%]" h="h-[15px]" />
            </div>
          ))}
        </Skeleton>
      ) : shown.length === 0 ? (
        <p className="p-7 text-md text-fg-muted [text-wrap:pretty]">{t('junta.roles.noMembers')}</p>
      ) : (
        <ul className="max-h-[320px] overflow-y-auto">
          {shown.map((r) => (
            <li key={r.id}>
              {asking === r.id ? (
                <Confirm
                  className="border-b border-surface-4 px-6 py-6"
                  cta={t('junta.roles.makeAdmin')}
                  cancel={t('actions.cancel')}
                  busy={busy}
                  onConfirm={() => onPick(r)}
                  onCancel={() => setAsking(null)}
                >
                  <p className="text-md font-bold [overflow-wrap:anywhere] [text-wrap:pretty]">
                    {t('junta.roles.promoteSure', { name: r.nombre })}
                  </p>
                </Confirm>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => setAsking(r.id)}
                  className="flex min-h-[52px] w-full items-center gap-4 border-b border-surface-4 px-6 py-5 text-left"
                >
                  <Avatar src={r.avatar_url} size={36} />
                  <span className="min-w-0 flex-1 truncate text-base font-semibold">
                    {r.nombre}
                  </span>
                  <span className="flex-none text-md font-bold text-fg underline underline-offset-4">
                    {t('junta.roles.makeAdmin')}
                  </span>
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function RolesSkeleton() {
  return (
    <Skeleton className="mt-10">
      {[0, 1, 2].map((i) => (
        <div
          key={i}
          className="flex min-h-[64px] items-center gap-5 border-b border-surface-4 px-[var(--ds-gutter)] py-6"
        >
          <SkeletonBar w="w-[36px]" h="h-[36px]" className="flex-none rounded-round" />
          <div className="min-w-0 flex-1">
            <SkeletonBar w="w-[48%]" h="h-[16px]" />
            <SkeletonBar w="w-[64%]" h="h-[11px]" className="mt-[2px]" />
          </div>
          <SkeletonBar w="w-[58px]" h="h-[16px]" className="flex-none" />
        </div>
      ))}
    </Skeleton>
  )
}
