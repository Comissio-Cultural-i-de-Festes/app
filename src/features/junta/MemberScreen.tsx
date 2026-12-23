import { useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router'

import { MemberLink } from '@/features/member/MemberLink'
import { escolaLabel } from '@/features/member/escolaLabel'
import { memberSubtitle } from '@/features/member/subtitle'
import { fetchProfile, profileKeys } from '@/features/session/profile'
import { Button } from '@/ui/Button/Button'
import { Chevron } from '@/ui/Chevron/Chevron'
import { PersonHead, PersonHeadSkeleton } from '@/ui/PersonHead/PersonHead'
import { ROW, RowBody } from '@/ui/Row/Row'

import { useUserId } from '@/features/session/useUserId'

import { AdjustPointsBlock } from './AdjustPointsBlock'
import { AvisosBlock } from './AvisosBlock'
import { EstatSociBlock } from './EstatSociBlock'
import { ExternBlock } from './ExternBlock'
import { JuntaHeader } from './JuntaHeader'
import { LecturaFallida } from './LecturaFallida'
import { noLlegida } from './noLlegida'
import { LlocAvis } from './llocAvis'
import { MemberLedgerBlock } from './MemberLedgerBlock'

/**
 * Llibre major, ajust i avisos, en aquest ordre; els dos formularis, un cada cop. La barrera és la RLS i `award_points`,
 * no la ruta. Les baixes també s'hi poden corregir.
 */

const GUTTER = 'px-[var(--ds-gutter)]'

export function MemberScreen() {
  const { t } = useTranslation()
  const { id } = useParams()
  const userId = id ?? ''
  const jo = useUserId()
  const [obert, setObert] = useState<'punts' | 'avis' | null>(null)
  const [llocAvis, setLlocAvis] = useState<HTMLDivElement | null>(null)

  const soci = useQuery({
    queryKey: profileKeys.of(userId),
    queryFn: () => fetchProfile(userId),
    enabled: userId !== '',
  })

  const dades = soci.data ?? null
  const subtitle =
    dades === null
      ? ''
      : memberSubtitle({
          escola: escolaLabel(dades, t),
          curs: dades.curs === null ? null : t(`onboarding.year.${String(dades.curs)}`),
          grau: dades.grau,
          cua: dades.estat === 'baixa' ? t('junta.members.gone') : null,
        })

  return (
    <main className="min-h-dvh bg-app pb-[calc(var(--ds-safe-bottom)+32px)] lg:mx-auto lg:max-w-[960px]">
      <JuntaHeader viaHistory to="/junta/socis" label={t('junta.members.title')} senseTornar />

      <div className={`pt-8 ${GUTTER}`}>
        {noLlegida(soci) ? (
          <LecturaFallida query={soci} className="" />
        ) : soci.data === undefined ? (
          <PersonHeadSkeleton />
        ) : dades === null ? (
          // `fetchProfile` fa `maybeSingle`, o sigui que un id que no existeix
          // arriba com a null i no com a error. Un admin llegeix tota la taula,
          // així que aquí null vol dir que la persona no hi és de debò.
          <p role="alert" className="text-md font-bold text-error [text-wrap:pretty]">
            {t('errors.notFound')}
          </p>
        ) : (
          <>
            <PersonHead
              src={dades.avatar_url}
              nombre={dades.nombre}
              subtitle={subtitle}
              aside={
                dades.role === 'member' ? null : (
                  <span className="retol flex-none text-brand-label">
                    {t(`junta.role.${dades.role}`)}
                  </span>
                )
              }
            />

            {/* Enllaç al perfil públic amb `MemberLink`, perquè la tornada sàpiga
                d'on ve. */}
            <MemberLink
              userId={userId}
              label={t('junta.soci.backLabel')}
              className={`${ROW} mt-9 border-t border-surface-4 no-underline`}
            >
              <RowBody title={t('junta.soci.publicProfile')} />
              <Chevron />
            </MemberLink>

            <MemberLedgerBlock userId={userId} />
            {userId === jo ? (
              <p className="mt-10 text-md text-fg-secondary [text-wrap:pretty]">
                {t('errors.puntsPropis')}
              </p>
            ) : (
              <>
                <div className="mt-10 grid grid-cols-2 items-stretch gap-4">
                  {(['punts', 'avis'] as const).map((quin) => (
                    <Button
                      key={quin}
                      size="sm"
                      variant={obert === quin ? 'primary' : 'secondary'}
                      aria-expanded={obert === quin}
                      onClick={() => setObert(obert === quin ? null : quin)}
                    >
                      {t(quin === 'punts' ? 'junta.soci.adjust.title' : 'junta.soci.avis.open')}
                    </Button>
                  ))}
                </div>
                {/* S'amaguen i no es desmunten: canviar de botó no esborra res. */}
                <div hidden={obert !== 'punts'}>
                  <AdjustPointsBlock userId={userId} nombre={dades.nombre} />
                </div>
                <div hidden={obert !== 'avis'} ref={setLlocAvis} />
              </>
            )}
            <LlocAvis value={llocAvis}>
              <AvisosBlock userId={userId} nombre={dades.nombre} />
            </LlocAvis>
            <ExternBlock userId={userId} extern={dades.extern} />
            {dades.role !== 'owner' && (dades.estat === 'actiu' || dades.estat === 'baixa') ? (
              <EstatSociBlock userId={userId} nombre={dades.nombre} estat={dades.estat} />
            ) : null}
          </>
        )}
      </div>
    </main>
  )
}
