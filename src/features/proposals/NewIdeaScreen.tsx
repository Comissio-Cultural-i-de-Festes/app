import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useSearchParams } from 'react-router'

import { doorKeys } from '@/features/door/api'
import { fetchPointValues } from '@/features/junta/eventFormApi'
import { Field, INPUT } from '@/features/junta/formBits'
import { JuntaHeader } from '@/features/junta/JuntaHeader'
import { useUserId } from '@/features/session/useUserId'
import { errorKey } from '@/lib/errors'
import { NotSaved } from '@/lib/queue'
import { useBack } from '@/lib/useBack'
import { useQuery } from '@tanstack/react-query'

import { propose, proposalKeys } from './api'

/**
 * Dos camps, i dues frases sobre què passa després.
 *
 * El títol pot arribar ja omplert des dels suggeriments de l'estat buit, i
 * continua sent editable — el suggeriment és una manera de superar un camp en
 * blanc, no una elecció.
 *
 * Les dues notes són aquí i no després de publicar, perquè totes dues canvien
 * si algú prem el botó: es publica amb el teu nom, i si tira endavant, en
 * pagues el cost.
 */

const GUTTER = 'px-[var(--ds-gutter)]'

export function NewIdeaScreen() {
  const { t } = useTranslation()
  const { back } = useBack('/idees')
  const userId = useUserId()
  const client = useQueryClient()
  const [params] = useSearchParams()

  const [titol, setTitol] = useState(() => params.get('titol') ?? '')
  const [descripcio, setDescripcio] = useState('')

  // Qui obre «Proposa» ve a escriure, i aquesta pantalla competeix amb obrir
  // el grup de WhatsApp, que són zero tocs. Si el títol ja arriba posat des
  // d'una llavor, el cursor va on falta text.
  const [seeded] = useState(() => params.get('titol') !== null)

  const values = useQuery({ queryKey: doorKeys.pointValues(), queryFn: fetchPointValues })
  const reward = values.data?.find((v) => v.mena === 'motiu' && v.clau === 'propuso')?.punts ?? null

  const save = useMutation({
    // Sense això no s'executa gens sense cobertura, i és justament el cas
    // per al qual existeix. React Query, per defecte, posa les mutacions en
    // pausa quan `navigator.onLine` diu que no: no falla, no llança, no
    // crida `mutationFn` — no fa res. La cua d'IndexedDB viu a dins, o sigui
    // que la pausa se l'empassa sencera.
    networkMode: 'always',
    mutationFn: () => propose(titol, descripcio, userId),
    onSuccess: async () => {
      await client.invalidateQueries({ queryKey: proposalKeys.list() })
      back()
    },
    // Sense xarxa no és un rebuig. `propose` escriu la idea a la cua abans
    // d'intentar enviar-la, així que és segura al mòbil de totes maneres, i la
    // llista és on viu el compte d'espera. Qualsevol altra cosa — una política
    // que diu que no, un títol que el CHECK rebutja — es queda en aquesta
    // pantalla amb el seu motiu.
    //
    // Així també passa amb una idea que el mòbil no ha pogut apuntar. Sortir-ne
    // esborraria el text sense res a la cua que el recuperi; quedar-s'hi el
    // manté als camps, amb el motiu, per quan hi hagi senyal.
    onError: (cause) => {
      if (navigator.onLine || cause instanceof NotSaved) return
      back()
    },
  })

  // La columna CHECK admet de 3 a 120. Ho dupliquem aquí perquè el botó quedi
  // desactivat, i no perquè el servidor digui que no a una cosa que ja es podia
  // haver dit abans.
  const clean = titol.trim()
  const valid = clean.length >= 3 && clean.length <= 120

  return (
    <main className="with-tabbar min-h-dvh bg-app">
      <JuntaHeader viaHistory to="/idees" label={t('ideas.title')} title={t('ideas.newTitle')} />

      <div className={`pt-8 ${GUTTER}`}>
        <h2 className="text-lg font-bold [text-wrap:balance]">{t('ideas.newHeading')}</h2>
        <p className="mt-4 pb-8 text-md text-fg-secondary [text-wrap:pretty]">
          {t('ideas.newLede')}
        </p>

        <Field label={t('ideas.newName')}>
          <input
            value={titol}
            onChange={(e) => {
              setTitol(e.target.value)
            }}
            // És el camp pel qual s'ha obert la pantalla, i no n'hi ha cap
            // altre abans.
            autoFocus={!seeded}
            enterKeyHint="next"
            maxLength={120}
            placeholder={t('ideas.newNamePlaceholder')}
            className={INPUT}
          />
        </Field>

        <Field label={t('ideas.newBody')}>
          <textarea
            value={descripcio}
            onChange={(e) => {
              setDescripcio(e.target.value)
            }}
            // Amb el títol ja posat, el que falta d'escriure és això.
            autoFocus={seeded}
            rows={4}
            maxLength={2000}
            placeholder={t('ideas.newBodyPlaceholder')}
            className={`${INPUT} resize-y`}
          />
        </Field>

        <p className="text-sm text-fg-muted [text-wrap:pretty]">{t('ideas.newPublic')}</p>
        {reward === null ? null : (
          <p className="mt-3 text-sm text-success [text-wrap:pretty]">
            {t('ideas.newPaid', { points: t('units.points', { count: reward }) })}
          </p>
        )}

        {save.isError ? (
          <p role="alert" className="pt-6 text-md font-bold text-error [text-wrap:pretty]">
            {t(errorKey(save.error))}
          </p>
        ) : null}

        <button
          type="button"
          disabled={!valid || save.isPending}
          onClick={() => {
            save.mutate()
          }}
          className="mt-8 min-h-[56px] w-full bg-brand-cta px-8 text-lg font-bold text-on-brand [text-wrap:balance] disabled:opacity-50"
        >
          {save.isPending ? t('state.updating') : t('ideas.publish')}
        </button>

        <p className="mt-5 text-sm-lo text-[var(--ds-text-muted-lo)] [text-wrap:pretty]">
          {t('ideas.withdrawNote')}
        </p>
      </div>
    </main>
  )
}
