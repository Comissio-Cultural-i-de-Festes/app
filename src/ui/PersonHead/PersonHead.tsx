import type { ReactNode } from 'react'
import { Link } from 'react-router'

import { Retrat } from '@/ui/Avatar/Retrat'
import { Titol } from '@/ui/Cartell/Titol'
import { Skeleton, SkeletonBar } from '@/ui/Skeleton/Skeleton'

/**
 * Capçalera compartida per `/perfil`, `/soci/:id` i la fitxa de junta. La línia arriba
 * muntada.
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

/** Les mateixes mides que la capçalera, per això al mateix fitxer. */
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
