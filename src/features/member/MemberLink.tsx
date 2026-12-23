import type { ReactNode } from 'react'
import { Link, useLocation } from 'react-router'

import { type MemberFrom, memberPath } from './route'

/**
 * Enllaç al perfil d'un soci, deixant dit d'on ve per a la fletxa de tornar. `label` arriba ja
 * traduït.
 */
export function MemberLink({
  userId,
  label,
  className = '',
  children,
}: {
  readonly userId: string
  readonly label: string
  readonly className?: string
  readonly children: ReactNode
}) {
  const { pathname, search } = useLocation()

  return (
    <Link
      to={memberPath(userId)}
      state={{ from: `${pathname}${search}`, fromLabel: label } satisfies MemberFrom}
      className={className}
    >
      {children}
    </Link>
  )
}
