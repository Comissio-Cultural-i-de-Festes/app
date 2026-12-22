import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { ESTATS, clauEstat } from './estatAvisos'
import { useEstatsAvisos } from './useEstatsAvisos'
import { Chevron } from '@/ui/Chevron/Chevron'
import { ROW } from '@/ui/Row/Row'

/**
 * Quanta gent hi ha a cada escaló d'avisos, al rebedor de `/junta`.
 *
 * QUATRE NÚMEROS I NO UNA LLISTA DE NOMS. El rebedor és on la junta mira si hi
 * ha feina, no on s'hi fa: els noms, el pes i el botó de debò són a
 * `/junta/socis`, i tot el bloc hi porta. Una llista de «qui és a risc» aquí
 * seria un expedient a la pantalla que s'obre a la porta d'una festa.
 *
 * ELS «OK» TAMBÉ HI SÓN, i són els actius que no han arribat a cap escaló. Sense
 * ells, «1 a risc» no es pot llegir: no és el mateix un d'entre quaranta que un
 * d'entre cinc.
 *
 * MENTRE NO HO SAP, NO HO DIU. Els quatre números surten junts o no surt cap:
 * «0 a risc» mentre encara arriben les dades és una afirmació falsa.

 */
export function AvisosEstatsBlock() {
  const { t } = useTranslation()
  const { perEstat, llest } = useEstatsAvisos()
  if (!llest) return null

  const amb = ESTATS.filter((estat) => perEstat[estat] > 0)
  if (amb.length === 0) {
    return (
      <p className="mt-4 px-[var(--ds-gutter)] text-md text-fg-muted">
        {t('junta.home.estats.cap')}
      </p>
    )
  }

  return (
    <Link
      to="/junta/socis"
      aria-label={t('junta.home.estats.aria')}
      className={`${ROW} mx-[var(--ds-gutter)] mt-3 no-underline`}
    >
      <span className="flex min-w-0 flex-1 flex-wrap gap-x-6 gap-y-2">
        {amb.map((estat) => (
          <span key={estat} className="text-base font-semibold text-fg">
            <span className="tabular display text-d-xs">{perEstat[estat]}</span>{' '}
            {t(clauEstat(estat))}
          </span>
        ))}
      </span>
      <Chevron />
    </Link>
  )
}
