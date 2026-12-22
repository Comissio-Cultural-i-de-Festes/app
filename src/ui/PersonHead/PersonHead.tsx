import type { ReactNode } from 'react'
import { Link } from 'react-router'

import { Retrat } from '@/ui/Avatar/Retrat'
import { Titol } from '@/ui/Cartell/Titol'
import { Skeleton, SkeletonBar } from '@/ui/Skeleton/Skeleton'

/**
 * El nom, la cara i la línia de sota: com es presenta una persona.
 *
 * COM EL CARTELL D'ALGÚ. El nom omple l'amplada que té, en vermell, i la cara va
 * al costat, retallada recta. Era un cercle de 72 píxels i un nom de llista, que
 * és com es presenta un compte.
 *
 * ES DIU `PersonHead` I NO PEL NOM DE CAP DE LES PANTALLES QUE L'USEN. N'hi ha
 * tres i cap no mana sobre les altres: el teu propi perfil (`/perfil`), el perfil
 * públic d'un altre soci (`/soci/:id`) i la fitxa de la junta d'una persona
 * (`/junta/socis/:id`). Que la cara i el nom facin el mateix a totes tres és el
 * que diu que és la mateixa persona.
 *
 * EL FINAL DE LA LÍNIA ARRIBA FET. La línia la compon `memberSubtitle`
 * —escola · curs · grau · cua— i el quart tros no és el mateix a totes tres: al
 * perfil públic és «soci des de 2024» i a la fitxa de la junta és «De baixa».
 * Aquesta capçalera rep la cadena ja muntada i no decideix res sobre ella.
 */
export function PersonHead({
  src,
  edit,
  nombre,
  subtitle,
  note,
  aside,
  className = '',
}: {
  readonly src: string | null
  /** Al teu, la cara porta on es canvia. */
  readonly edit?: { readonly to: string; readonly label: string }
  readonly nombre: string
  /** Ja composta, i amb el final que aquesta pantalla hi vulgui. */
  readonly subtitle?: string
  /** La línia de marca de sota el nom, si n'hi ha. */
  readonly note?: ReactNode
  /** El rètol del càrrec, si n'hi ha. */
  readonly aside?: ReactNode
  readonly className?: string
}) {
  const cara = <Retrat src={src} className="h-[140px] w-[118px]" />
  return (
    <header className={`max-w-[430px] ${className}`}>
      <div className="grid grid-cols-[minmax(0,1fr)_118px] items-end gap-7">
        <Titol
          as="h1"
          text={nombre}
          alt={0.62}
          linies={3}
          className="text-brand-icon [:root[data-tema=nit]_&]:text-fg"
        />
        {edit === undefined ? (
          cara
        ) : (
          <Link to={edit.to} aria-label={edit.label} className="block no-underline">
            {cara}
          </Link>
        )}
      </div>
      {subtitle === undefined || subtitle === '' ? null : (
        <p className="mt-7 text-lg leading-[1.35] font-semibold [text-wrap:pretty]">{subtitle}</p>
      )}
      {note === undefined || note === null ? null : (
        <p className="mt-2 text-base font-bold text-brand-label">{note}</p>
      )}
      {aside}
    </header>
  )
}

/**
 * La silueta de la capçalera, amb la mida exacta del que ve.
 *
 * Les mides d'aquí són les de dalt, i per això viuen al mateix fitxer: separades,
 * la que es quedés enrere faria saltar la pantalla i ningú no ho notaria fins a
 * veure-ho.
 */
export function PersonHeadSkeleton({ className = '' }: { readonly className?: string }) {
  return (
    <Skeleton className={className}>
      <div className="grid grid-cols-[minmax(0,1fr)_118px] items-end gap-7">
        <SkeletonBar w="w-[80%]" h="h-[74px]" />
        <SkeletonBar w="w-[118px]" h="h-[140px]" />
      </div>
      <SkeletonBar w="w-[62%]" h="h-[22px]" className="mt-7" />
    </Skeleton>
  )
}
