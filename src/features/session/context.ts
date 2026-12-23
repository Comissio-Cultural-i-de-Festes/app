import { createContext } from 'react'

/**
 * L'id del soci amb sessió. Només és null per sobre de la barrera d'inici de sessió; `useUserId()`
 * hi llança un error.
 */
export const UserIdContext = createContext<string | null>(null)
