import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { errorKey } from '@/lib/errors'
import { Confirm } from '@/ui/Confirm/Confirm'

import { MAX_MESURA, llegeixMesura } from './avis'
import { avisosKeys, editaMesuraPresa } from './avisosApi'
import { INPUT } from './formBits'

/**
 * La mesura presa d'un avís. També s'edita en un de retirat (migració 86), i en blanc s'esborra.
 * Qui rep l'avís no la pot editar (migració 93).
 */
export function MesuraPresa({
  avisId,
  userId,
  mesura,
  editable = true,
}: {
  readonly avisId: string
  readonly userId: string
  readonly mesura: string | null
  readonly editable?: boolean
}) {
  const { t } = useTranslation()
  const client = useQueryClient()
  const [editant, setEditant] = useState(false)
  const [text, setText] = useState('')
  const errId = useId()

  const lectura = llegeixMesura(text)

  const desa = useMutation({
    mutationFn: () => editaMesuraPresa(avisId, lectura === 'massa' ? null : lectura.mesura),
    onSuccess: async () => {
      setEditant(false)
      // Les dues entrades de cache de la persona penjen d'aquesta arrel: la
      // fitxa sencera i la del curs que llegeix el seu perfil.
      await client.invalidateQueries({ queryKey: avisosKeys.ofMember(userId) })
    },
  })

  if (!editant) {
    return (
      <>
        {mesura === null ? null : (
          <p className="mt-[6px] text-sm text-fg-secondary [text-wrap:pretty]">
            <span className="font-bold">{t('junta.soci.avisos.mesura')}</span> {mesura}
          </p>
        )}
        {editable ? (
          <button
            type="button"
            onClick={() => {
              setText(mesura ?? '')
              setEditant(true)
            }}
            className="mt-3 -ml-4 min-h-[44px] px-4 text-md font-bold text-fg underline underline-offset-4 [text-wrap:balance]"
          >
            {mesura === null ? t('junta.soci.avisos.mesuraAdd') : t('junta.soci.avisos.mesuraEdit')}
          </button>
        ) : null}
      </>
    )
  }

  return (
    <Confirm
      className="mt-5"
      cta={t('actions.save')}
      cancel={t('actions.cancel')}
      busy={desa.isPending}
      disabled={lectura === 'massa'}
      onConfirm={() => {
        desa.mutate()
      }}
      onCancel={() => {
        setEditant(false)
      }}
    >
      <textarea
        value={text}
        onChange={(e) => {
          setText(e.target.value)
        }}
        rows={2}
        aria-label={t('junta.soci.avisos.mesuraEdit')}
        aria-invalid={lectura === 'massa'}
        aria-describedby={lectura === 'massa' ? errId : undefined}
        placeholder={t('junta.soci.avis.mesuraPlaceholder')}
        maxLength={MAX_MESURA + 20}
        className={`${INPUT} resize-y`}
      />
      <p className="mt-3 text-sm-lo text-[var(--ds-text-muted-lo)] [text-wrap:pretty]">
        {t('junta.soci.avisos.mesuraClear')}
      </p>
      {lectura === 'massa' ? (
        <p id={errId} aria-live="polite" className="mt-3 text-sm font-bold text-warning">
          {t('junta.soci.avis.mesuraBad', { max: MAX_MESURA })}
        </p>
      ) : null}
      {desa.isPaused ? (
        <p role="status" className="mt-3 text-sm font-bold text-warning [text-wrap:pretty]">
          {t('junta.soci.avisos.mesuraPaused')}
        </p>
      ) : null}
      {desa.isError ? (
        <p role="alert" className="mt-3 text-md font-bold text-error [text-wrap:pretty]">
          {t(errorKey(desa.error))}
        </p>
      ) : null}
    </Confirm>
  )
}
