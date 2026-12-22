/**
 * «de» davant d'un nom, en català: «d'Oscar», «d'Hug», «de Lima». La i i la u
 * davant de vocal fan de consonant («de Iolanda»).
 */
export function deNom(nom: string): string {
  const apostrofa = /^h?[aàeèéiíïoòóuúü]/i.test(nom) && !/^h?[iu][aàeèéoòó]/i.test(nom)
  return apostrofa ? `d'${nom}` : `de ${nom}`
}
