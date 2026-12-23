import { matchPath } from 'react-router'

/**
 * Les pantalles de junta que s'han d'obrir sense xarxa. Han de coincidir amb les rutes d'`App.tsx`
 * i amb `build/precache.ts`; ho comprova `build/doorRoutes.test.ts`.
 */
export const DOOR_ROUTES = [
  '/junta',
  '/junta/escaner/:eventId',
  '/junta/alta/:eventId',
  '/junta/punts/:eventId',
  '/junta/gimcana/:eventId',
] as const

export function isDoorPath(pathname: string): boolean {
  return DOOR_ROUTES.some((path) => matchPath(path, pathname) !== null)
}
