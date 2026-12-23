import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useContext, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { createPortal } from 'react-dom'

import { profileScreenKeys } from '@/features/profile/api'
import { formatDayMonth } from '@/i18n/format'
import { toLocale } from '@/i18n/locales'
import { errorKey } from '@/lib/errors'
import { Button } from '@/ui/Button/Button'
import { Confirm } from '@/ui/Confirm/Confirm'
import { DoneLine } from '@/ui/Notice/DoneLine'

import { MAX_MESURA, MAX_RESTA, avisValid, llegeixAvis, llegeixMesura } from './avis'
import { nomDelTipus } from './avisTipus'
import { avisa, avisosKeys, fetchAvisTipus } from './avisosApi'
import { clauEstat, clauQueFerEstat, escaloNou } from './estatAvisos'
import { Field, INPUT } from './formBits'
import { GravetatTria } from './GravetatTria'
import { LlocAvis } from './llocAvis'
import { SortirSenseDesar } from './SortirSenseDesar'
import { fetchAjustEvents, memberPointsKeys } from './memberPointsApi'
import { useNormativa } from './useNormativa'

/**
 * La confirmació diu les conseqüències (punts, escaló, el text que llegirà). Punts i
 * gravetat es precarreguen del tipus fins que es toquen. `text` perquè l'iPhone no té
 * signe menys. Sense cua: la pausa sense xarxa es diu.
 */

const BAD = 'border-warning focus:border-warning'

export function AvisForm({
  userId,
  nombre,
  pesAra,
}: {
  readonly userId: string
  readonly nombre: string
  /** El pes que porta aquest curs, per dir si l'avís el canvia d'escaló. */
  readonly pesAra: number
}) {
  const { t, i18n } = useTranslation()
  const locale = toLocale(i18n.resolvedLanguage)
  const client = useQueryClient()
  const lloc = useContext(LlocAvis)

  const [tipus, setTipus] = useState('')
  const [punts, setPunts] = useState('')
  const [tocat, setTocat] = useState(false)
  const [gravetat, setGravetat] = useState<number | null>(null)
  const [gravetatTocada, setGravetatTocada] = useState(false)
  const [nota, setNota] = useState('')
  const [mesura, setMesura] = useState('')
  const [eventId, setEventId] = useState('')
  const [confirmant, setConfirmant] = useState(false)
  const [fet, setFet] = useState<string | null>(null)
  const errPunts = useId()
  const errNota = useId()
  const errMesura = useId()

  const cataleg = useQuery({ queryKey: avisosKeys.tipus(), queryFn: fetchAvisTipus })
  const normativa = useNormativa()
  const events = useQuery({
    queryKey: memberPointsKeys.events(),
    queryFn: () => fetchAjustEvents(),
  })

  const traduccio = (clau: string): string =>
    i18n.exists(`avisos.tipus.${clau}`) ? t(`avisos.tipus.${clau}`) : ''

  const actius = (cataleg.data ?? []).filter((row) => row.actiu)
  const triat = actius.find((row) => row.clau === tipus)

  const lectura = llegeixAvis({ tipus, punts, nota })
  const mesuraLlegida = llegeixMesura(mesura)
  const valid = avisValid(lectura) && gravetat !== null && mesuraLlegida !== 'massa'
  const nou = gravetat === null ? null : escaloNou(pesAra, gravetat, normativa)

  const registra = useMutation({
    mutationFn: () => {
      if (!valid || !avisValid(lectura)) throw new Error('formulari incomplet')
      return avisa({
        userId,
        tipus: lectura.tipus,
        gravetat,
        nota: lectura.nota,
        mesuraPresa: mesuraLlegida.mesura,
        punts: lectura.punts,
        eventId: eventId === '' ? null : eventId,
      })
    },
    onSuccess: async () => {
      // Fotografiat abans de buidar: el missatge ha de sobreviure als camps que
      // l'han produït, com a `AdjustPointsBlock`.
      setFet(triat === undefined ? null : nomDelTipus(triat, traduccio(triat.clau)))
      setTipus('')
      setPunts('')
      setTocat(false)
      setGravetat(null)
      setGravetatTocada(false)
      setNota('')
      setMesura('')
      setEventId('')
      setConfirmant(false)
      // L'arrel sencera: la fitxa, el comptador i la llista «Avisos per validar»
      // del rebedor, on el proposat ha d'aparèixer.
      await client.invalidateQueries({ queryKey: ['junta', 'avisos'] })
      await client.invalidateQueries({ queryKey: profileScreenKeys.points(userId) })
      await client.invalidateQueries({ queryKey: ['ranking'] })
    },
  })

  const canviaTipus = (clau: string) => {
    setTipus(clau)
    setFet(null)
    setConfirmant(false)
    // Mentre ningú no hagi tocat el camp, el catàleg mana. Un cop tocat, no:
    // esborrar el que algú acaba d'escriure en triar un altre tipus és pitjor
    // que deixar-li un número que ell mateix ha posat.
    const row = actius.find((r) => r.clau === clau)
    if (!tocat) {
      setPunts(row === undefined ? '' : String(row.punts_suggerits))
    }
    if (!gravetatTocada) setGravetat(row?.gravetat ?? null)
  }

  const form = (
    <div className="mt-10 border border-surface-8 bg-surface-2 p-9">
      {/* Punts i gravetat es precarreguen del tipus: només compten si es toquen. */}
      <SortirSenseDesar
        dirty={
          tipus !== '' || tocat || gravetatTocada || [nota, mesura, eventId].some((v) => v !== '')
        }
      />
      <h3 className="eyebrow text-fg">{t('junta.soci.avis.title')}</h3>
      <p className="mt-4 pb-9 text-sm text-fg-secondary [text-wrap:pretty]">
        {t('junta.soci.avis.lede')}
      </p>

      <Field label={t('junta.soci.avis.tipus')}>
        <select
          value={tipus}
          onChange={(e) => {
            canviaTipus(e.target.value)
          }}
          aria-label={t('junta.soci.avis.tipus')}
          className={INPUT}
        >
          <option value="">{t('junta.soci.avis.tipusNone')}</option>
          {actius.map((row) => (
            <option key={row.clau} value={row.clau}>
              {nomDelTipus(row, traduccio(row.clau))}
            </option>
          ))}
        </select>
      </Field>

      {triat === undefined ? null : (
        <GravetatTria
          suggerida={triat.gravetat}
          triada={gravetat}
          onTria={(n) => {
            setGravetat(n)
            setGravetatTocada(true)
            setFet(null)
            setConfirmant(false)
          }}
        />
      )}

      <Field label={t('junta.soci.avis.punts')} hint={t('junta.soci.avis.puntsHint')}>
        <input
          value={punts}
          onChange={(e) => {
            setPunts(e.target.value)
            setTocat(true)
            setFet(null)
            setConfirmant(false)
          }}
          inputMode="numeric"
          type="text"
          autoComplete="off"
          placeholder="0"
          aria-label={t('junta.soci.avis.punts')}
          aria-invalid={lectura === 'punts'}
          aria-describedby={lectura === 'punts' ? errPunts : undefined}
          maxLength={5}
          className={`${INPUT} tabular ${lectura === 'punts' ? BAD : ''}`}
        />
      </Field>

      {lectura === 'punts' ? (
        <p id={errPunts} aria-live="polite" className="-mt-6 pb-9 text-sm font-bold text-warning">
          {t('junta.soci.avis.puntsBad', { max: MAX_RESTA })}
        </p>
      ) : null}

      <Field label={t('junta.soci.avis.note')} hint={t('junta.soci.avis.noteHint', { nombre })}>
        <textarea
          value={nota}
          onChange={(e) => {
            setNota(e.target.value)
            setFet(null)
            setConfirmant(false)
          }}
          rows={3}
          placeholder={t('junta.soci.avis.notePlaceholder')}
          aria-label={t('junta.soci.avis.note')}
          aria-invalid={lectura === 'nota'}
          aria-describedby={lectura === 'nota' ? errNota : undefined}
          maxLength={500}
          className={`${INPUT} resize-y ${lectura === 'nota' ? BAD : ''}`}
        />
      </Field>

      {lectura === 'nota' ? (
        <p id={errNota} aria-live="polite" className="-mt-6 pb-9 text-sm font-bold text-warning">
          {t('junta.soci.avis.noteBad')}
        </p>
      ) : null}

      {/* LA MESURA PRESA, OPCIONAL I AQUÍ MATEIX. Sovint arriba després —la
          reunió es fa la setmana següent— i per això també s'edita des de la
          fila de l'avís; però quan la junta ja l'ha presa, escriure-la en dues
          passes seria una manera d'assegurar que no s'escriu. */}
      <Field label={t('junta.soci.avis.mesura')} hint={t('junta.soci.avis.mesuraHint', { nombre })}>
        <textarea
          value={mesura}
          onChange={(e) => {
            setMesura(e.target.value)
            setFet(null)
            setConfirmant(false)
          }}
          rows={2}
          placeholder={t('junta.soci.avis.mesuraPlaceholder')}
          aria-label={t('junta.soci.avis.mesura')}
          aria-invalid={mesuraLlegida === 'massa'}
          aria-describedby={mesuraLlegida === 'massa' ? errMesura : undefined}
          maxLength={MAX_MESURA + 20}
          className={`${INPUT} resize-y ${mesuraLlegida === 'massa' ? BAD : ''}`}
        />
      </Field>

      {mesuraLlegida === 'massa' ? (
        <p id={errMesura} aria-live="polite" className="-mt-6 pb-9 text-sm font-bold text-warning">
          {t('junta.soci.avis.mesuraBad', { max: MAX_MESURA })}
        </p>
      ) : null}

      <Field label={t('junta.soci.avis.event')}>
        <select
          value={eventId}
          onChange={(e) => {
            setEventId(e.target.value)
            setConfirmant(false)
          }}
          aria-label={t('junta.soci.avis.event')}
          className={INPUT}
        >
          <option value="">{t('junta.soci.avis.eventNone')}</option>
          {(events.data ?? []).map((e) => (
            <option key={e.id} value={e.id}>
              {e.titulo ?? formatDayMonth(new Date(e.starts_at), locale)}
            </option>
          ))}
        </select>
      </Field>

      {confirmant && valid && avisValid(lectura) ? (
        // El mateix panell de confirmació de la resta; la vora separa'l dels camps.
        <Confirm
          className="border border-warning p-7"
          cta={t('junta.soci.avis.sureCta')}
          cancel={t('actions.cancel')}
          busy={registra.isPending}
          onConfirm={() => {
            registra.mutate()
          }}
          onCancel={() => {
            setConfirmant(false)
          }}
        >
          {/* Les tres conseqüències, amb nom i número. La dels punts canvia de
              frase quan són zero: «es restaran 0 punts» és una manera de dir
              «cap» que fa dubtar justament quan no cal. */}
          <p className="text-md font-bold [text-wrap:pretty]">{t('junta.soci.avis.sureTitle')}</p>
          <p className="mt-4 text-sm text-fg-secondary [text-wrap:pretty]">
            {lectura.punts === 0
              ? t('junta.soci.avis.sureNoPoints', { nombre })
              : // EN VALOR ABSOLUT. La frase ja porta el «es restaran», i amb el
                // signe deia «es restaran -25 punts», que és un doble negatiu i
                // es llegeix com si en sumés vint-i-cinc. Es va veure obrint la
                // pantalla, no llegint-la.
                t('junta.soci.avis.surePoints', {
                  nombre,
                  punts: String(Math.abs(lectura.punts)),
                })}
          </p>
          {nou === null ? null : (
            <p className="mt-3 text-sm font-bold text-fg [text-wrap:pretty]">
              {t('junta.soci.avis.sureEscalo', {
                nombre,
                estat: t(clauEstat(nou)),
                queFer: t(clauQueFerEstat(nou) ?? clauEstat(nou)),
              })}
            </p>
          )}
          <p className="mt-3 text-sm text-fg-secondary [text-wrap:pretty]">
            {t('junta.soci.avis.sureSeen', { nombre })}
          </p>
        </Confirm>
      ) : (
        <Button
          disabled={!valid}
          onClick={() => {
            setConfirmant(true)
          }}
        >
          {t('junta.soci.avis.save')}
        </Button>
      )}

      {/* En pausa i no fallada: `role="status"` i no `alert`, i en ambre i no
          en vermell. No ha anat res malament —quan torni la cobertura es desa
          sola— i interrompre un lector de pantalla per dir-ho seria dir-ho
          malament. */}
      {registra.isPaused ? (
        <p role="status" className="pt-6 text-sm font-bold text-warning [text-wrap:pretty]">
          {t('junta.soci.avis.paused')}
        </p>
      ) : null}

      <DoneLine
        className="pt-6"
        message={fet === null ? null : t('junta.soci.avis.done', { tipus: fet, nombre })}
      />

      {registra.isError ? (
        <p role="alert" className="pt-6 text-md font-bold text-error [text-wrap:pretty]">
          {t(errorKey(registra.error))}
        </p>
      ) : null}
    </div>
  )

  if (lloc === undefined) return form
  return lloc === null ? null : createPortal(form, lloc)
}
