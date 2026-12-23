import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { doorKeys } from '@/features/door/api'
import { errorKey } from '@/lib/errors'
import { Button } from '@/ui/Button/Button'
import { DoneLine } from '@/ui/Notice/DoneLine'
import { Skeleton, SkeletonBar } from '@/ui/Skeleton/Skeleton'

import { clauQueFer } from './avisTipus'
import { setPointValue } from './configApi'
import { clauQueFerEstat } from './estatAvisos'
import { type PointValue, fetchPointValues } from './eventFormApi'
import { SortirSenseDesar } from './SortirSenseDesar'

/**
 * No s'hi poden crear files: un `clau` nou necessita també una CHECK i l'allowlist
 * d'`award_points`.
 */

const LIMIT = 500
const FILA = 'flex min-h-[60px] items-center gap-5 border-b border-surface-4 py-4'

/**
 * Cada número porta la seva conseqüència a sota. Les claus surten senceres de
 * `clauQueFer` perquè `i18n-unused` les trobi.
 */
const AJUDA: Readonly<Record<string, string | null>> = {
  pes_lleu: clauQueFer(1),
  pes_greu: clauQueFer(2),
  pes_molt_greu: clauQueFer(3),
  llindar_avis: clauQueFerEstat('avis'),
  llindar_risc: clauQueFerEstat('risc'),
  llindar_expulsio: clauQueFerEstat('expulsio'),
}

export function ScaleBlock() {
  const { t } = useTranslation()
  const client = useQueryClient()
  const [edits, setEdits] = useState<Record<string, string>>({})
  const [saved, setSaved] = useState<string | null>(null)

  const values = useQuery({ queryKey: doorKeys.pointValues(), queryFn: fetchPointValues })

  const save = useMutation({
    mutationFn: (value: PointValue) =>
      setPointValue({ mena: value.mena, clau: value.clau, punts: value.punts }),
    onSuccess: async (_data, value) => {
      const id = keyOf(value)
      setEdits((previous) => {
        const next = { ...previous }
        delete next[id]
        return next
      })
      setSaved(id)
      await client.invalidateQueries({ queryKey: doorKeys.pointValues() })
    },
  })

  if (values.isPending) return <ScaleSkeleton />
  if (values.isError) {
    return (
      <p role="alert" className="text-md font-bold text-error [text-wrap:pretty]">
        {t(errorKey(values.error))}
      </p>
    )
  }

  const rows = values.data
  // Els tres últims grups són la normativa d'avisos i el sostre (migració 84), a
  // `point_values`. Es parteixen per prefix i no per `ordre`; el prefix va sencer al
  // `t()` per a `i18n-unused`.
  const nomAvisos = (clau: string) => t(`junta.config.avisos.num.${clau}`, { defaultValue: clau })

  const groups: readonly GroupSpec[] = [
    {
      mena: 'motiu',
      heading: t('junta.config.scale.motius'),
      name: (clau: string) => t(`motive.${clau}`, { defaultValue: clau }),
    },
    {
      mena: 'tipus_esdeveniment',
      heading: t('junta.config.scale.tipus'),
      name: (clau: string) => t(`eventType.${clau}`, { defaultValue: clau }),
    },
    {
      mena: 'avisos',
      key: 'pesos',
      heading: t('junta.config.avisos.pesos'),
      name: nomAvisos,
      only: (clau: string) => clau.startsWith('pes_'),
    },
    {
      mena: 'avisos',
      key: 'escalons',
      heading: t('junta.config.avisos.escalons'),
      lede: t('junta.config.avisos.escalonsLede'),
      name: nomAvisos,
      only: (clau: string) => clau.startsWith('llindar_'),
    },
    {
      mena: 'avisos',
      key: 'sostre',
      heading: t('junta.config.avisos.nums'),
      name: nomAvisos,
      only: (clau: string) => !clau.startsWith('pes_') && !clau.startsWith('llindar_'),
    },
  ]

  const group = (which: GroupSpec) => (
    <Group
      key={which.key ?? which.mena}
      heading={which.heading}
      lede={which.lede}
      name={which.name}
      hint={(clau) => {
        const clauAjuda = which.mena === 'avisos' ? AJUDA[clau] : undefined
        return clauAjuda === undefined || clauAjuda === null ? null : t(clauAjuda)
      }}
      rows={rows.filter((r) => r.mena === which.mena && (which.only?.(r.clau) ?? true))}
      edits={edits}
      saved={saved}
      pending={save.isPending ? (save.variables ?? null) : null}
      onType={(id, value) => {
        setSaved(null)
        setEdits((previous) => ({ ...previous, [id]: value }))
      }}
      onSave={(value) => {
        save.mutate(value)
      }}
    />
  )

  const dirty = rows.some((r) => {
    const typed = edits[keyOf(r)]
    return typed !== undefined && typed !== String(r.punts)
  })

  return (
    <>
      <SortirSenseDesar dirty={dirty} />
      <p className="pb-8 text-md text-fg-secondary [text-wrap:pretty]">
        {t('junta.config.scale.lede')}
      </p>

      {/* La frase va entre grups: a baix de tot semblaria parlar dels avisos, on sí
          que se'n poden afegir. */}
      {groups.slice(0, 2).map(group)}

      <p className="pb-9 text-sm-lo text-[var(--ds-text-muted-lo)] [text-wrap:pretty]">
        {t('junta.config.scale.cantAdd')}
      </p>

      {groups.slice(2).map(group)}

      {save.isError ? (
        <p role="alert" className="pb-6 text-md font-bold text-error [text-wrap:pretty]">
          {t(errorKey(save.error))}
        </p>
      ) : null}
    </>
  )
}

function Group({
  heading,
  lede,
  name,
  hint,
  rows,
  edits,
  saved,
  pending,
  onType,
  onSave,
}: {
  readonly heading: string
  readonly lede?: string | undefined
  readonly name: (clau: string) => string
  /** Una línia sota el nom que diu què vol dir el número, si en té. */
  readonly hint: (clau: string) => string | null
  readonly rows: readonly PointValue[]
  readonly edits: Readonly<Record<string, string>>
  readonly saved: string | null
  /** La fila que s'està desant ara mateix, si n'hi ha cap. */
  readonly pending: PointValue | null
  readonly onType: (id: string, value: string) => void
  readonly onSave: (value: PointValue) => void
}) {
  const { t } = useTranslation()

  return (
    <section className="pb-9">
      <h2 className="eyebrow text-fg">{heading}</h2>
      {lede === undefined ? null : (
        <p className="mt-3 text-sm-lo text-[var(--ds-text-muted-lo)] [text-wrap:pretty]">{lede}</p>
      )}
      <ul className="mt-2">
        {rows.map((row) => {
          const id = keyOf(row)
          const typed = edits[id]
          const shown = typed ?? String(row.punts)
          const parsed = Number(shown)
          const valid = shown !== '' && Number.isInteger(parsed) && parsed >= 0 && parsed <= LIMIT
          const busy = pending !== null && keyOf(pending) === id

          return (
            <li key={id} className={FILA}>
              <span className="min-w-0 flex-1">
                <span className="block text-lg font-semibold [text-wrap:pretty]">
                  {name(row.clau)}
                </span>
                {hint(row.clau) === null ? null : (
                  <span className="mt-[2px] block text-sm-lo text-[var(--ds-text-muted-lo)] [text-wrap:pretty]">
                    {hint(row.clau)}
                  </span>
                )}
              </span>

              <input
                type="number"
                inputMode="numeric"
                min={0}
                max={LIMIT}
                value={shown}
                aria-label={name(row.clau)}
                onChange={(e) => {
                  onType(id, e.target.value)
                }}
                className="order-1 min-h-[46px] w-[86px] flex-none border-[1.5px] border-[var(--ds-border-input)] bg-surface-1 px-4 text-center text-lg font-bold text-fg outline-none focus:border-brand-strong"
              />

              {typed === undefined ? (
                // Amb `role="status"` i amplada reservada perquè la fila no salti.
                <div className="min-w-[76px] flex-none text-right">
                  <DoneLine size="sm" message={saved === id ? t('junta.config.saved') : null} />
                </div>
              ) : (
                // Dins d'una ranura perquè `<Button>` porta `w-full`.
                <div className="min-w-[76px] flex-none">
                  <Button
                    disabled={!valid || busy}
                    onClick={() => {
                      onSave({ ...row, punts: parsed })
                    }}
                  >
                    {busy ? '…' : t('actions.save')}
                  </Button>
                </div>
              )}
            </li>
          )
        })}
      </ul>
    </section>
  )
}

interface GroupSpec {
  readonly mena: string
  readonly key?: string
  readonly heading: string
  readonly lede?: string
  readonly name: (clau: string) => string
  /** Quines files del grup hi van, quan una mateixa `mena` es parteix en dos. */
  readonly only?: (clau: string) => boolean
}

const keyOf = (v: { readonly mena: string; readonly clau: string }) => `${v.mena}:${v.clau}`

/** Els cinc grups del barem: el nom de la fila i la caixeta del número. */
function ScaleSkeleton() {
  return (
    <Skeleton>
      <SkeletonBar w="w-[85%]" h="h-[14px]" className="mb-8" />
      {[0, 1, 2, 3, 4].map((group) => (
        <div key={group} className="pb-9">
          <SkeletonBar w="w-[36%]" h="h-[10px]" />
          <div className="mt-2">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className={FILA}>
                <SkeletonBar w="w-[55%]" h="h-[18px]" className="flex-1" />
                <SkeletonBar w="w-[74px]" h="h-[44px]" className="flex-none" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </Skeleton>
  )
}
