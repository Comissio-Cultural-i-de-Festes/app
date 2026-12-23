import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { errorKey } from '@/lib/errors'
import { Button } from '@/ui/Button/Button'
import { DoneLine } from '@/ui/Notice/DoneLine'
import { Skeleton, SkeletonBar } from '@/ui/Skeleton/Skeleton'

import { nomDelTipus } from './avisTipus'
import {
  GRAVETAT_MAX,
  GRAVETAT_MIN,
  MAX_RESTA,
  llegeixTipus,
  problemaDeLaClau,
  tipusValid,
} from './avisTipusForm'
import { avisosKeys, fetchAvisTipus, saveAvisTipus } from './avisosApi'
import { Field, INPUT } from './formBits'

/**
 * Viu al barem. Aquí sí que es poden afegir files (`tipus` és clau forana); els punts
 * suggerits només precarreguen. `text` perquè l'iPhone no té signe menys.
 */

interface Draft {
  readonly gravetat: string
  readonly punts: string
  readonly actiu: boolean
}

export function AvisTipusBlock() {
  const { t, i18n } = useTranslation()
  const client = useQueryClient()

  /**
   * Amb `i18n.exists`: amb `returnEmptyString: false`, `defaultValue: ''` torna la
   * clau.
   */
  const traduccio = (clau: string): string =>
    i18n.exists(`avisos.tipus.${clau}`) ? t(`avisos.tipus.${clau}`) : ''
  const [edits, setEdits] = useState<Record<string, Draft>>({})
  const [saved, setSaved] = useState<string | null>(null)
  const [afegit, setAfegit] = useState<string | null>(null)
  const [nou, setNou] = useState({ clau: '', etiqueta: '', gravetat: '1', punts: '0' })
  // Un identificador per fila i un per al formulari de sota: el text que diu
  // per què no es pot desar penja del camp per `aria-describedby`, no crida.
  const errFila = useId()
  const nomFila = useId()
  const errClau = useId()
  const errNou = useId()

  const tipus = useQuery({ queryKey: avisosKeys.tipus(), queryFn: fetchAvisTipus })

  const save = useMutation({
    mutationFn: saveAvisTipus,
    onSuccess: async (_data, v) => {
      setEdits((previous) => {
        const next = { ...previous }
        delete next[v.clau]
        return next
      })
      setSaved(v.clau)
      await client.invalidateQueries({ queryKey: avisosKeys.tipus() })
    },
  })

  const create = useMutation({
    mutationFn: saveAvisTipus,
    onSuccess: async (_data, v) => {
      // Fotografiat abans de buidar, com fa la pantalla de socis: el missatge ha
      // de sobreviure al formulari que l'ha produït.
      setAfegit(v.clau)
      setNou({ clau: '', etiqueta: '', gravetat: '1', punts: '0' })
      await client.invalidateQueries({ queryKey: avisosKeys.tipus() })
    },
  })

  if (tipus.isPending) return <AvisTipusSkeleton />
  if (tipus.isError) {
    return (
      <p role="alert" className="text-md font-bold text-error [text-wrap:pretty]">
        {t(errorKey(tipus.error))}
      </p>
    )
  }

  const rows = tipus.data
  const clauNova = nou.clau.trim()
  const malaClau = problemaDeLaClau(
    clauNova,
    rows.map((r) => r.clau),
  )
  const lecturaNova = llegeixTipus({ gravetat: nou.gravetat, punts: nou.punts })
  const potCrear = clauNova !== '' && malaClau === null && tipusValid(lecturaNova)

  return (
    <section className="mt-9 border-t border-surface-4 pt-9 pb-9">
      <h2 className="eyebrow text-fg">{t('junta.config.avisos.heading')}</h2>
      <p className="pt-4 text-md text-fg-secondary [text-wrap:pretty]">
        {t('junta.config.avisos.lede')}
      </p>

      <ul className="mt-6">
        {rows.map((row) => {
          const draft = edits[row.clau]
          const gravetat = draft?.gravetat ?? String(row.gravetat)
          const punts = draft?.punts ?? String(row.punts_suggerits)
          const actiu = draft?.actiu ?? row.actiu
          const lectura = llegeixTipus({ gravetat, punts })
          const valid = tipusValid(lectura)
          const busy = save.isPending && save.variables?.clau === row.clau

          const change = (patch: Partial<Draft>) => {
            setSaved(null)
            setEdits((previous) => ({
              ...previous,
              [row.clau]: {
                gravetat: previous[row.clau]?.gravetat ?? String(row.gravetat),
                punts: previous[row.clau]?.punts ?? String(row.punts_suggerits),
                actiu: previous[row.clau]?.actiu ?? row.actiu,
                ...patch,
              },
            }))
          }

          return (
            <li key={row.clau} className="border-b border-surface-4 py-6">
              <div className="flex min-h-[46px] items-center gap-5">
                <span
                  id={`${nomFila}-${row.clau}`}
                  className={
                    'min-w-0 flex-1 text-lg font-semibold [text-wrap:pretty] ' +
                    (actiu ? '' : 'text-fg-muted line-through')
                  }
                >
                  {nomDelTipus(row, traduccio(row.clau))}
                </span>
                <button
                  type="button"
                  aria-pressed={actiu}
                  aria-describedby={`${nomFila}-${row.clau}`}
                  onClick={() => {
                    change({ actiu: !actiu })
                  }}
                  className={
                    'min-h-[46px] flex-none px-5 text-sm font-bold [text-wrap:balance] ' +
                    (actiu
                      ? 'border-[1.5px] border-surface-7 bg-surface-1 text-fg-secondary'
                      : 'border-[1.5px] border-surface-7 bg-surface-1 text-fg-muted')
                  }
                >
                  {actiu ? t('junta.config.avisos.inUse') : t('junta.config.avisos.retired')}
                </button>
              </div>

              <div className="mt-5 flex items-end gap-5">
                <label className="min-w-0 flex-1">
                  <span className="block eyebrow text-fg">{t('junta.config.avisos.gravetat')}</span>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={3}
                    value={gravetat}
                    aria-invalid={lectura === 'gravetat'}
                    aria-describedby={`${nomFila}-${row.clau}${lectura === 'gravetat' ? ` ${errFila}-${row.clau}` : ''}`}
                    onChange={(e) => {
                      change({ gravetat: e.target.value })
                    }}
                    className="mt-2 min-h-[46px] w-full border-[1.5px] border-[var(--ds-border-input)] bg-surface-1 px-4 text-center text-lg font-bold text-fg outline-none focus:border-brand-strong"
                  />
                </label>

                <label className="min-w-0 flex-1">
                  <span className="block eyebrow text-fg">{t('junta.config.avisos.punts')}</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    autoComplete="off"
                    maxLength={5}
                    value={punts}
                    aria-invalid={lectura === 'punts'}
                    aria-describedby={`${nomFila}-${row.clau}${lectura === 'punts' ? ` ${errFila}-${row.clau}` : ''}`}
                    onChange={(e) => {
                      change({ punts: e.target.value })
                    }}
                    className={
                      'tabular mt-2 min-h-[46px] w-full border-[1.5px] bg-surface-1 px-4 text-center text-lg font-bold text-fg outline-none ' +
                      (lectura === 'punts'
                        ? 'border-warning'
                        : 'border-surface-7 focus:border-brand-strong')
                    }
                  />
                </label>

                {draft === undefined ? (
                  // `min-w` perquè la fila no balli en aparèixer «Desat».
                  <div className="min-w-[90px] flex-none pt-7 text-right">
                    <DoneLine
                      size="sm"
                      message={saved === row.clau ? t('junta.config.saved') : null}
                    />
                  </div>
                ) : (
                  // `<Button>` porta `w-full`: per això la ranura.
                  <div className="min-w-[90px] flex-none">
                    <Button
                      disabled={!valid || busy}
                      onClick={() => {
                        if (!tipusValid(lectura)) return
                        save.mutate({
                          clau: row.clau,
                          gravetat: lectura.gravetat,
                          punts_suggerits: lectura.punts_suggerits,
                          ordre: row.ordre,
                          etiqueta: row.etiqueta,
                          actiu,
                        })
                      }}
                    >
                      {busy ? '…' : t('actions.save')}
                    </Button>
                  </div>
                )}
              </div>

              {/* Per què no es pot desar, i no només un botó apagat. */}
              {typeof lectura === 'string' ? (
                <p
                  id={`${errFila}-${row.clau}`}
                  aria-live="polite"
                  className="mt-4 text-sm font-bold text-warning"
                >
                  {lectura === 'gravetat'
                    ? t('junta.config.avisos.gravetatBad', {
                        min: GRAVETAT_MIN,
                        max: GRAVETAT_MAX,
                      })
                    : t('junta.config.avisos.puntsBad', { max: MAX_RESTA })}
                </p>
              ) : null}
            </li>
          )
        })}
      </ul>

      {save.isError ? (
        <p role="alert" className="pt-6 text-md font-bold text-error [text-wrap:pretty]">
          {t(errorKey(save.error))}
        </p>
      ) : null}

      {/* ── un de nou ── */}
      <div className="pt-9">
        <Field label={t('junta.config.avisos.newHeading')} hint={t('junta.config.avisos.newHint')}>
          <input
            value={nou.clau}
            onChange={(e) => {
              setNou((p) => ({ ...p, clau: e.target.value }))
              setAfegit(null)
            }}
            type="text"
            autoComplete="off"
            autoCapitalize="off"
            spellCheck={false}
            aria-label={t('junta.config.avisos.newClau')}
            placeholder={t('junta.config.avisos.newClau')}
            aria-invalid={malaClau !== null}
            aria-describedby={malaClau === null ? undefined : errClau}
            className={malaClau === null ? INPUT : `${INPUT} border-warning focus:border-warning`}
          />
          {malaClau === null ? null : (
            <p id={errClau} aria-live="polite" className="mt-4 text-sm font-bold text-warning">
              {malaClau === 'forma'
                ? t('junta.config.avisos.clauBad')
                : t('junta.config.avisos.clauTaken')}
            </p>
          )}
          <input
            value={nou.etiqueta}
            onChange={(e) => {
              setNou((p) => ({ ...p, etiqueta: e.target.value }))
            }}
            type="text"
            maxLength={40}
            aria-label={t('junta.config.avisos.newEtiqueta')}
            placeholder={t('junta.config.avisos.newEtiqueta')}
            className={INPUT}
          />
          <div className="mt-4 flex items-end gap-5">
            <label className="min-w-0 flex-1">
              <span className="block eyebrow text-fg">{t('junta.config.avisos.gravetat')}</span>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={3}
                value={nou.gravetat}
                aria-invalid={lecturaNova === 'gravetat'}
                aria-describedby={lecturaNova === 'gravetat' ? errNou : undefined}
                onChange={(e) => {
                  setNou((p) => ({ ...p, gravetat: e.target.value }))
                  setAfegit(null)
                }}
                className="mt-2 min-h-[46px] w-full border-[1.5px] border-[var(--ds-border-input)] bg-surface-1 px-4 text-center text-lg font-bold text-fg outline-none focus:border-brand-strong"
              />
            </label>
            <label className="min-w-0 flex-1">
              <span className="block eyebrow text-fg">{t('junta.config.avisos.punts')}</span>
              <input
                type="text"
                inputMode="numeric"
                autoComplete="off"
                maxLength={5}
                value={nou.punts}
                aria-invalid={lecturaNova === 'punts'}
                aria-describedby={lecturaNova === 'punts' ? errNou : undefined}
                onChange={(e) => {
                  setNou((p) => ({ ...p, punts: e.target.value }))
                  setAfegit(null)
                }}
                className={
                  'tabular mt-2 min-h-[46px] w-full border-[1.5px] bg-surface-1 px-4 text-center text-lg font-bold text-fg outline-none ' +
                  (lecturaNova === 'punts'
                    ? 'border-warning'
                    : 'border-surface-7 focus:border-brand-strong')
                }
              />
            </label>
          </div>

          {/* Diu per què no es pot crear, no només apaga el botó. */}
          {typeof lecturaNova === 'string' ? (
            <p id={errNou} aria-live="polite" className="mt-4 text-sm font-bold text-warning">
              {lecturaNova === 'gravetat'
                ? t('junta.config.avisos.gravetatBad', { min: GRAVETAT_MIN, max: GRAVETAT_MAX })
                : t('junta.config.avisos.puntsBad', { max: MAX_RESTA })}
            </p>
          ) : null}

          <Button
            className="mt-6"
            disabled={!potCrear || create.isPending}
            onClick={() => {
              if (!tipusValid(lecturaNova)) return
              create.mutate({
                clau: clauNova,
                gravetat: lecturaNova.gravetat,
                punts_suggerits: lecturaNova.punts_suggerits,
                ordre: rows.length + 1,
                etiqueta: nou.etiqueta.trim() === '' ? null : nou.etiqueta.trim(),
                actiu: true,
              })
            }}
          >
            {create.isPending ? '…' : t('junta.config.avisos.newCta')}
          </Button>

          <DoneLine
            className="pt-5"
            message={afegit === null ? null : t('junta.config.avisos.added', { clau: afegit })}
          />
        </Field>

        {create.isError ? (
          <p role="alert" className="pb-6 text-md font-bold text-error [text-wrap:pretty]">
            {t(errorKey(create.error))}
          </p>
        ) : null}
      </div>
    </section>
  )
}

function AvisTipusSkeleton() {
  return (
    <Skeleton>
      <SkeletonBar w="w-[40%]" h="h-[10px]" />
      <SkeletonBar w="w-[80%]" h="h-[14px]" className="mt-4" />
      <div className="mt-6">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="border-b border-surface-4 py-6">
            <SkeletonBar w="w-[55%]" h="h-[18px]" />
            <div className="mt-5 flex gap-5">
              <SkeletonBar w="w-full" h="h-[44px]" className="flex-1" />
              <SkeletonBar w="w-full" h="h-[44px]" className="flex-1" />
              <SkeletonBar w="w-[90px]" h="h-[44px]" className="flex-none" />
            </div>
          </div>
        ))}
      </div>
    </Skeleton>
  )
}
