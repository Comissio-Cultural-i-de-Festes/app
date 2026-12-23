/**
 * La silueta d'un bloc sense dades. Les mides van com a classes perquè Tailwind només veu el que hi
 * ha escrit al codi.
 */

export function Skeleton({
  className = '',
  children,
}: {
  readonly className?: string
  readonly children: React.ReactNode
}) {
  return (
    <div aria-busy="true" className={className}>
      {children}
    </div>
  )
}

export function SkeletonBar({
  w,
  h,
  className = '',
}: {
  /** L'amplada, com a classe: `w-[38px]`, `w-[70%]`, `w-full`. */
  readonly w: string
  /** L'alçada, com a classe: `h-[13px]`. */
  readonly h: string
  readonly className?: string
}) {
  return (
    <span
      aria-hidden="true"
      className={`block animate-pulse bg-surface-4 ${w} ${h} ${className}`}
    />
  )
}
