import { createContext } from 'react'

/**
 * L'id del soci que ha iniciat sessió.
 *
 * Només és null per sobre de la barrera d'inici de sessió. Tot el que hi ha
 * sota la comprovació de sessió de l'App en té un, i useUserId() converteix
 * «cap sessió» en un error en lloc de deixar que una pantalla mostri en silenci
 * la fila de rànquing d'algú altre com si fos la teva.
 */
export const UserIdContext = createContext<string | null>(null)
