import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { onboardingKeys } from '@/features/onboarding/api'
import { errorKey } from '@/lib/errors'
import { ESCOLES, type Escola } from '@/lib/model'
import { Skeleton, SkeletonBar } from '@/ui/Skeleton/Skeleton'

import { type Grau, configKeys, deleteGrau, fetchAllGraus, saveGrau } from './configApi'
import { INPUT } from './formBits'
import { JuntaHeader } from './JuntaHeader'

/**
 * La llista de graus que ofereix la pantalla de primera vegada.
 *
 * Canviar el nom és l'única operació aquí que no és comptabilitat: `profiles.grau`
 * guarda el nom com a text lliure, així que una errada corregida s'ha de
 * traslladar a tothom que ja l'havia escollit, o la llista i la gent es
 * desfasen per sempre, sense res que ho avisi. `admin_save_grau` fa aquesta
 * feina; aquesta pantalla només ha de deixar escriure.
 */

interface Draft {
  readonly id: string | null
  readonly escola: Escola
  readonly nom: string
  readonly ordre: string
}

function GrausBlock() {
  const { t } = useTranslation()
  const client = useQueryClient()
  const [draft, setDraft] = useState<Draft | null>(null)
  const [confirming, setConfirming] = useState<string | null>(null)

  const graus = useQuery({ queryKey: configKeys.graus(), queryFn: fetchAllGraus })

  const refresh = async () => {
    setDraft(null)
    setConfirming(null)
    await client.invalidateQueries({ queryKey: configKeys.graus() })
    // El selector demana per escola i guarda en memòria per escola, així que
    // invalidar la llista que llegeix aquesta pantalla deixaria la de primera
    // vegada amb l'antiga.
    await client.invalidateQueries({ queryKey: onboardingKeys.allDegrees() })
  }

  const save = useMutation({
    mutationFn: (d: Draft) =>
      saveGrau({ id: d.id, escola: d.escola, nom: d.nom.trim(), ordre: Number(d.ordre) || 0 }),
    onSuccess: refresh,
  })

  const remove = useMutation({ mutationFn: deleteGrau, onSuccess: refresh })

  if (graus.isPending) return <GrausSkeleton />
  if (graus.isError) {
    return (
      <p role="alert" className="text-md font-bold text-error [text-wrap:pretty]">
        {t(errorKey(graus.error))}
      </p>
    )
  }

  const rows = graus.data
  const busy = save.isPending || remove.isPending

  return (
    <>
      <p className="pb-8 text-md text-fg-secondary [text-wrap:pretty]">
        {t('junta.config.graus.lede')}
      </p>

      {save.isError || remove.isError ? (
        <p role="alert" className="pb-6 text-md font-bold text-error [text-wrap:pretty]">
          {t(errorKey(save.error ?? remove.error))}
        </p>
      ) : null}

      {ESCOLES.map((escola) => {
        const mine = rows.filter((g) => g.escola === escola)
        return (
          <section key={escola} className="pb-9">
            <h2 className="eyebrow text-fg-muted">{t(`escola.${escola}`)}</h2>

            {mine.length === 0 ? (
              <p className="mt-4 text-md text-fg-muted">{t('junta.config.graus.empty')}</p>
            ) : (
              <ul className="mt-2">
                {mine.map((grau) =>
                  draft?.id === grau.id ? (
                    <li key={grau.id} className="border-b border-surface-4 py-6">
                      <DraftForm
                        draft={draft}
                        busy={busy}
                        onChange={setDraft}
                        onCancel={() => {
                          setDraft(null)
                        }}
                        onSave={() => {
                          save.mutate(draft)
                        }}
                      />
                    </li>
                  ) : (
                    <li
                      key={grau.id}
                      className="flex min-h-[60px] items-center gap-4 border-b border-surface-4 py-4"
                    >
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => {
                          setConfirming(null)
                          setDraft(draftOf(grau))
                        }}
                        className="min-h-[44px] min-w-0 flex-1 py-2 text-left text-lg font-semibold [text-wrap:pretty]"
                      >
                        {grau.nom}
                      </button>

                      {confirming === grau.id ? (
                        <span className="flex flex-none items-center gap-3">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              remove.mutate(grau.id)
                            }}
                            className="min-h-[44px] border-[1.5px] border-[var(--ds-warning)] px-4 text-sm font-bold text-[var(--ds-warning)] disabled:opacity-60"
                          >
                            {t('actions.confirm')}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setConfirming(null)
                            }}
                            className="min-h-[44px] px-3 text-sm font-bold text-fg-muted"
                          >
                            {t('actions.cancel')}
                          </button>
                        </span>
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            setConfirming(grau.id)
                          }}
                          className="min-h-[44px] flex-none px-3 text-sm font-bold text-fg-muted"
                        >
                          {t('junta.config.graus.remove')}
                        </button>
                      )}
                    </li>
                  ),
                )}
              </ul>
            )}

            {/* Diu què fa abans de prémer-lo, i a què afectarà: la confirmació de més
                amunt és sobre una llista, no sobre una persona. */}
            {confirming !== null && mine.some((g) => g.id === confirming) ? (
              <p className="mt-4 text-sm-lo text-[var(--ds-text-muted-lo)] [text-wrap:pretty]">
                {t('junta.config.graus.removeSure')}
              </p>
            ) : null}

            {draft !== null && draft.id === null && draft.escola === escola ? (
              <div className="mt-6">
                <DraftForm
                  draft={draft}
                  busy={busy}
                  onChange={setDraft}
                  onCancel={() => {
                    setDraft(null)
                  }}
                  onSave={() => {
                    save.mutate(draft)
                  }}
                />
              </div>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  setConfirming(null)
                  setDraft({ id: null, escola, nom: '', ordre: String(mine.length + 1) })
                }}
                className="mt-5 min-h-[46px] w-full border-[1.5px] border-surface-7 px-6 text-md font-bold text-fg-secondary disabled:opacity-60"
              >
                {t('junta.config.graus.add')}
              </button>
            )}
          </section>
        )
      })}
    </>
  )
}

function DraftForm({
  draft,
  busy,
  onChange,
  onCancel,
  onSave,
}: {
  readonly draft: Draft
  readonly busy: boolean
  readonly onChange: (next: Draft) => void
  readonly onCancel: () => void
  readonly onSave: () => void
}) {
  const { t } = useTranslation()
  const nom = draft.nom.trim()
  const valid = nom.length >= 2 && nom.length <= 120

  return (
    <div>
      <input
        value={draft.nom}
        aria-label={t('junta.config.graus.name')}
        placeholder={t('junta.config.graus.name')}
        onChange={(e) => {
          onChange({ ...draft, nom: e.target.value })
        }}
        className={INPUT}
      />
      <div className="mt-4 flex items-center gap-4">
        <input
          type="number"
          inputMode="numeric"
          value={draft.ordre}
          aria-label={t('junta.config.graus.order')}
          onChange={(e) => {
            onChange({ ...draft, ordre: e.target.value })
          }}
          className="min-h-[46px] w-[86px] flex-none border-[1.5px] border-surface-7 bg-surface-1 px-4 text-center text-lg font-bold text-fg outline-none focus:border-brand-strong"
        />
        <button
          type="button"
          disabled={!valid || busy}
          onClick={onSave}
          className="min-h-[46px] flex-1 bg-brand-cta px-6 text-md font-bold text-on-brand disabled:opacity-50"
        >
          {busy ? t('state.updating') : t('actions.save')}
        </button>
        <button
          type="button"
          onClick={onCancel}
          className="min-h-[46px] flex-none px-4 text-md font-bold text-fg-muted"
        >
          {t('actions.cancel')}
        </button>
      </div>
    </div>
  )
}

const draftOf = (grau: Grau): Draft => ({
  id: grau.id,
  escola: grau.escola,
  nom: grau.nom,
  ordre: String(grau.ordre),
})

const GUTTER = 'px-[var(--ds-gutter)]'

export function GrausScreen() {
  const { t } = useTranslation()
  return (
    <main className="min-h-dvh bg-app pb-[calc(var(--ds-safe-bottom)+32px)]">
      <JuntaHeader
        viaHistory
        to="/junta"
        label={t('junta.back')}
        title={t('junta.config.graus.title')}
        className="lg:hidden"
      />
      <div className={`pt-8 ${GUTTER}`}>
        <GrausBlock />
      </div>
    </main>
  )
}

/** Les tres escoles amb els seus graus a sota, que és com arriba la llista. */
function GrausSkeleton() {
  return (
    <Skeleton>
      <SkeletonBar w="w-[85%]" h="h-[14px]" className="mb-8" />
      {[0, 1, 2].map((section) => (
        <div key={section} className="pb-9">
          <SkeletonBar w="w-[40%]" h="h-[10px]" />
          <div className="mt-2">
            {[0, 1, 2].map((i) => (
              <div
                key={i}
                className="flex min-h-[60px] items-center gap-4 border-b border-surface-4 py-4"
              >
                <SkeletonBar w="w-[62%]" h="h-[18px]" className="flex-1" />
              </div>
            ))}
          </div>
        </div>
      ))}
    </Skeleton>
  )
}
