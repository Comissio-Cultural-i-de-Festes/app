export interface Tros {
  readonly text: string
  readonly enllac: boolean
}

/** La puntuació que tanca la frase no és de l'adreça; un parèntesi, només si no s'ha obert. */
function retalla(url: string): string {
  let net = url.replace(/[.,;:!?…'"’”»]+$/, '')
  while (net.endsWith(')') && net.split(')').length > net.split('(').length) {
    net = net.slice(0, -1).replace(/[.,;:!?…'"’”»]+$/, '')
  }
  return net
}

// `URL.canParse` és massa nou per a alguns iPhones.
function valida(url: string): boolean {
  try {
    return new URL(url).protocol === 'https:'
  } catch {
    return false
  }
}

/** El text partit pels enllaços `https://`, que són els únics que es poden tocar. */
export function trossos(text: string): Tros[] {
  const out: Tros[] = []
  let des = 0
  for (const m of text.matchAll(/https:\/\/[^\s<>]+/g)) {
    const url = retalla(m[0])
    if (!valida(url)) continue
    if (m.index > des) out.push({ text: text.slice(des, m.index), enllac: false })
    out.push({ text: url, enllac: true })
    des = m.index + url.length
  }
  if (des < text.length) out.push({ text: text.slice(des), enllac: false })
  return out
}
