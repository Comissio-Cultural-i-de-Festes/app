/**
 * La línia de sota el nom: escola, curs, grau i `cua`. El grau pot ser una cadena buida. Rep les
 * etiquetes ja traduïdes.
 */
export interface SubtitleParts {
  readonly escola: string | null
  readonly curs: string | null
  readonly grau: string | null
  /** L'últim: «soci des de 2024» al perfil públic, «Baixa» a la fitxa de la junta. */
  readonly cua: string | null
}

export function memberSubtitle(parts: SubtitleParts): string {
  return [parts.escola, parts.curs, parts.grau, parts.cua]
    .map((part) => part?.trim() ?? '')
    .filter((part) => part !== '')
    .join(' · ')
}
