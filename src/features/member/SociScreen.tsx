import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { useLocation, useParams } from 'react-router'

import { JuntaHeader } from '@/features/junta/JuntaHeader'
import { Penja } from '@/features/profile/Penja'
import { instagramUrl } from '@/features/profile/instagram'
import { fetchProfile, profileKeys } from '@/features/session/profile'
import { isJunta, useMyProfile } from '@/features/session/useMyProfile'
import { useUserId } from '@/features/session/useUserId'
import { errorKey } from '@/lib/errors'
import { PersonHead, PersonHeadSkeleton } from '@/ui/PersonHead/PersonHead'
import { NavRow } from '@/ui/Row/Row'

import { MemberBadgesBlock } from './MemberBadgesBlock'
import { MemberStandingBlock } from './MemberStandingBlock'
import { MemberStreakCard } from './MemberStreakCard'
import { readFrom } from './route'
import { escolaLabel } from './escolaLabel'
import { memberSubtitle } from './subtitle'

/**
 * `SociScreen` i no `MemberScreen`, que és la fitxa de junta. Sense barra de pestanyes;
 * la tornada surt de `location.state` (`route.ts`). Sense `estat = 'actiu'` no hi ha
 * perfil.
 */

const GUTTER = 'px-[var(--ds-gutter)]'

// `pb` amb l'àrea segura, perquè no hi ha barra de pestanyes.
const SHELL = 'min-h-dvh bg-app pb-[calc(var(--ds-safe-bottom)+32px)]'

export function SociScreen() {
  const { t } = useTranslation()
  const { id } = useParams()
  const userId = id ?? ''
  const meId = useUserId()
  // Qui mira, no qui es mira: decideix si la porta cap al registre de punts hi
  // surt. És la mateixa clau que tota la resta de l'app, o sigui cache i cap
  // consulta nova.
  const { data: jo } = useMyProfile()
  // `location.state` és `any` per a TypeScript, i `readFrom` és precisament qui
  // el converteix en una cosa de la qual es pot dir alguna cosa.
  const back = readFrom(useLocation().state as unknown)

  // La mateixa clau que `useMyProfile`, a posta: obrir el teu propi perfil des
  // d'una llista no ha de tornar a demanar una fila que ja hi és.
  const profile = useQuery({
    queryKey: profileKeys.of(userId),
    queryFn: () => fetchProfile(userId),
    enabled: userId !== '',
  })

  const header = (
    <JuntaHeader
      viaHistory
      to={back.from ?? '/ranquing'}
      label={back.fromLabel ?? t('nav.ranking')}
    />
  )

  if (profile.isPending) {
    return (
      <main className={SHELL}>
        {header}
        <PersonHeadSkeleton className={`pt-6 ${GUTTER}`} />
      </main>
    )
  }

  if (profile.isError) {
    return (
      <main className={SHELL}>
        {header}
        <p
          role="alert"
          className={`pt-8 text-md font-bold text-error [text-wrap:pretty] ${GUTTER}`}
        >
          {t(errorKey(profile.error))}
        </p>
      </main>
    )
  }

  const soci = profile.data

  // Sense fila o no actiu: es diu, en lloc de carregar per sempre.
  if (soci?.estat !== 'actiu') {
    return (
      <main className={SHELL}>
        {header}
        <div className={`pt-8 ${GUTTER}`}>
          <h1 className="display text-d-s [text-wrap:balance]">{t('member.gone.title')}</h1>
          <p className="mt-5 text-md text-fg-muted [text-wrap:pretty]">{t('member.gone.body')}</p>
        </div>
      </main>
    )
  }

  const subtitle = memberSubtitle({
    escola: escolaLabel(soci, t),
    curs: soci.curs === null ? null : t(`onboarding.year.${String(soci.curs)}`),
    grau: soci.grau,
    cua: t('profile.memberSince', { year: new Date(soci.created_at).getFullYear() }),
  })

  return (
    <main className={SHELL}>
      {header}

      <PersonHead
        src={soci.avatar_url}
        nombre={soci.nombre}
        subtitle={subtitle}
        /* Qui obre el seu propi perfil des d'una llista hi ha d'arribar i
           trobar-hi la porta de tornada al seu, que és on hi ha els botons.
           Sense això, la pantalla és una còpia muda i més pobra de la seva. */
        note={userId === meId ? t('member.isYou') : undefined}
        className={`pt-6 ${GUTTER}`}
      />

      {/* Sense fila si no en té: el camp és opcional. L'URL la fa `instagramUrl()`. */}
      {soci.instagram === null || soci.instagram === '' ? null : (
        <NavRow
          href={instagramUrl(soci.instagram)}
          title={t('member.instagram')}
          sub={`@${soci.instagram}`}
          truncate
          className={`mt-6 border-t border-surface-4 ${GUTTER}`}
        />
      )}

      {/* On ha estat i què hi ha guanyat, i després els números. És el que diu qui
          és algú aquí, i el que fa que li puguis dir alguna cosa. */}
      <Penja userId={userId} title={t('member.nights.title')} empty={t('member.nights.empty')} />
      <MemberBadgesBlock userId={userId} />
      <MemberStandingBlock userId={userId} />
      <MemberStreakCard userId={userId} />

      {/* Només per a la junta, al final, i el subtítol diu que és privada. */}
      {isJunta(jo) ? (
        <NavRow
          to={`/junta/socis/${userId}`}
          title={t('member.juntaSheet')}
          sub={t('member.juntaSheetSub')}
          className={`mt-12 border-t border-surface-4 ${GUTTER}`}
        />
      ) : null}

      {userId === meId ? (
        <p className={`pt-12 text-sm-lo text-fg-muted-lo [text-wrap:pretty] ${GUTTER}`}>
          {t('member.footer')}
        </p>
      ) : null}
    </main>
  )
}
