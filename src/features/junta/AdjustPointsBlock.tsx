import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { profileScreenKeys } from '@/features/profile/api'
import { formatDayMonth } from '@/i18n/format'
import { toLocale } from '@/i18n/locales'
import { errorKey } from '@/lib/errors'
import { Button } from '@/ui/Button/Button'
import { DoneLine } from '@/ui/Notice/DoneLine'

import { MAX_AJUST, esValid, llegeixAjust } from './adjust'
import { Field, INPUT } from './formBits'
import { adjustPoints, fetchAjustEvents, memberPointsKeys } from './memberPointsApi'

/**
 * La nota és obligatòria (migració 72) i la llegirà el soci al seu perfil. Sense cua:
 * sense xarxa la mutació es pausa, s'ha de dir i no tancar la pestanya.
 */

const BOX = 'mt-10 border border-surface-8 bg-surface-2 p-9'
const BAD = 'border-warning focus:border-warning'
// El `<p>` queda sempre muntat; buit no ocupa espai.
const ERR = '-mt-6 pb-9 text-sm font-bold text-warning'

export function AdjustPointsBlock({
  userId,
  nombre,
}: {
  readonly userId: string
  readonly nombre: string
}) {
  const { t, i18n } = useTranslation()
  const locale = toLocale(i18n.resolvedLanguage)
  const client = useQueryClient()

  const [punts, setPunts] = useState('')
  const [nota, setNota] = useState('')
  const [eventId, setEventId] = useState('')
  const [fet, setFet] = useState<number | null>(null)
  const errPunts = useId()
  const errNota = useId()
  const pistaPunts = useId()
  const pistaNota = useId()
  const pistaEvent = useId()
  // El botó desactivat perdria el focus: torna al primer camp.
  const primerCamp = useRef<HTMLInputElement>(null)

  /** Val per a uns punts i un esdeveniment; si canvien, és un altre ajust. */
  const peticio = useRef<{ clau: string; id: string } | null>(null)

  const events = useQuery({
    queryKey: memberPointsKeys.events(),
    queryFn: () => fetchAjustEvents(),
  })

  const lectura = llegeixAjust({ punts, nota })
  const valid = esValid(lectura)

  const desa = useMutation({
    mutationFn: () => {
      if (!valid) throw new Error('formulari incomplet')
      const clau = `${String(lectura.punts)}|${eventId}`
      if (peticio.current?.clau !== clau) peticio.current = { clau, id: crypto.randomUUID() }
      return adjustPoints({
        userId,
        punts: lectura.punts,
        nota: lectura.nota,
        eventId: eventId === '' ? null : eventId,
        requestId: peticio.current.id,
      })
    },
    onSuccess: async () => {
      peticio.current = null
      // Es copia abans de buidar el formulari.
      setFet(valid ? lectura.punts : null)
      setPunts('')
      setNota('')
      setEventId('')
      primerCamp.current?.focus()
      await client.invalidateQueries({ queryKey: profileScreenKeys.points(userId) })
      await client.invalidateQueries({ queryKey: ['ranking'] })
    },
  })

  return (
    <section className={BOX}>
      <h2 className="eyebrow text-fg">{t('junta.soci.adjust.title')}</h2>
      <p className="mt-4 pb-9 text-sm text-fg-secondary [text-wrap:pretty]">
        {t('junta.soci.adjust.lede')}
      </p>

      <Field
        label={t('junta.soci.adjust.points')}
        hint={t('junta.soci.adjust.pointsHint')}
        hintId={pistaPunts}
      >
        <input
          ref={primerCamp}
          value={punts}
          onChange={(e) => {
            setPunts(e.target.value)
            setFet(null)
          }}
          // `text` i no `number`: el teclat numèric de l'iPhone no té el signe menys.
          inputMode="numeric"
          type="text"
          autoComplete="off"
          placeholder={t('junta.soci.adjust.pointsPlaceholder')}
          aria-label={t('junta.soci.adjust.points')}
          aria-invalid={lectura === 'punts'}
          aria-describedby={`${pistaPunts} ${errPunts}`}
          maxLength={5}
          className={`${INPUT} tabular ${lectura === 'punts' ? BAD : ''}`}
        />
      </Field>

      <p id={errPunts} aria-live="polite" className={lectura === 'punts' ? ERR : undefined}>
        {lectura === 'punts' ? t('junta.soci.adjust.pointsBad', { max: MAX_AJUST }) : null}
      </p>

      <Field
        label={t('junta.soci.adjust.note')}
        hint={t('junta.soci.adjust.noteHint', { nombre })}
        hintId={pistaNota}
      >
        <textarea
          value={nota}
          onChange={(e) => {
            setNota(e.target.value)
            setFet(null)
          }}
          rows={3}
          placeholder={t('junta.soci.adjust.notePlaceholder')}
          aria-label={t('junta.soci.adjust.note')}
          aria-invalid={lectura === 'nota'}
          aria-describedby={`${pistaNota} ${errNota}`}
          maxLength={500}
          className={`${INPUT} resize-y ${lectura === 'nota' ? BAD : ''}`}
        />
      </Field>

      <p id={errNota} aria-live="polite" className={lectura === 'nota' ? ERR : undefined}>
        {lectura === 'nota' ? t('junta.soci.adjust.noteBad') : null}
      </p>

      <Field
        label={t('junta.soci.adjust.event')}
        hint={t('junta.soci.adjust.eventHint')}
        hintId={pistaEvent}
      >
        <select
          value={eventId}
          onChange={(e) => {
            setEventId(e.target.value)
          }}
          aria-label={t('junta.soci.adjust.event')}
          aria-describedby={pistaEvent}
          className={INPUT}
        >
          <option value="">{t('junta.soci.adjust.eventNone')}</option>
          {(events.data ?? []).map((e) => (
            <option key={e.id} value={e.id}>
              {/* Sense títol quan encara no s'ha revelat: la data el
                  identifica igual i amagar-lo seria amagar-li a la junta un
                  esdeveniment que ella mateixa ha creat. */}
              {e.titulo ?? formatDayMonth(new Date(e.starts_at), locale)}
            </option>
          ))}
        </select>
      </Field>

      <Button
        disabled={!valid || desa.isPending}
        onClick={() => {
          desa.mutate()
        }}
      >
        {t('junta.soci.adjust.save')}
      </Button>

      <DoneLine
        className="pt-6"
        message={
          fet === null
            ? null
            : t('junta.soci.adjust.done', {
                punts: fet > 0 ? `+${String(fet)}` : String(fet),
                nombre,
              })
        }
      />

      {desa.isPaused ? (
        <p role="status" className="pt-6 text-md font-bold text-fg-secondary [text-wrap:pretty]">
          {t('junta.soci.adjust.paused')}
        </p>
      ) : null}

      {desa.isError ? (
        <p role="alert" className="pt-6 text-md font-bold text-error [text-wrap:pretty]">
          {t(errorKey(desa.error))}
        </p>
      ) : null}
    </section>
  )
}
