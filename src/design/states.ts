/**
 * Com es presenta a la porta el resultat d'un fitxatge.
 *
 * Hi ha exactament un d'aquests mapes i tot el que pinta un resultat d'escaneig
 * el llegeix, així que les regles de sota es compleixen per construcció i no
 * per disciplina.
 *
 * L'ICONA I L'HÀPTIC PORTEN EL SENYAL. El color el reforça.
 * De nit, amb la pantalla al mínim i una cua darrere teu, dos tons càlids
 * poden semblar el mateix color: una creu i una doble vibració no. Per això
 * `icon` va primer a cada entrada, i el test comprova que les icones són
 * úniques abans de comprovar res sobre el color.
 *
 * EL VERMELL DE MARCA MAI NO ÉS UN ESTAT. El color de l'associació és el
 * vermell, i el vermell és el color de fallada per defecte a totes les
 * interfícies; si fossin les dues coses, l'escàner seria ambigu en el mig
 * segon que tens per llegir-lo. Aquí la fallada és ambre, taronja o violeta.
 * Ho fa complir states.test.ts.
 */

/** Què retorna `public.check_in()`. Reflecteix exactament el discriminant SQL. */
export type CheckInStatus =
  /** Registered, first scan. Points awarded. */
  | 'ok'
  /** No és a la llista, però l'esdeveniment és gratuït i sense límit, així que
   *  simplement entra. */
  | 'ok_walkin'
  /** No és a la llista en un esdeveniment amb places limitades o amb preu.
   *  Hi entra (bloquejar una porta és pitjor que una fila per quadrar el
   *  dilluns), però la junta ha de veure que aquesta persona no s'ha apuntat
   *  ni ha pagat. */
  | 'ok_walkin_review'
  /** Aquest QR ja ha passat per a aquest esdeveniment. No es torna a sumar res. */
  | 'already_checked_in'
  /** El token no correspon a ningú. */
  | 'not_a_member'
  /** Un soci real amb el compte pendent d'aprovació o desactivat. */
  | 'member_inactive'
  /** Esdeveniment no publicat, o l'escàner apunta a un altre. */
  | 'event_not_open'
  /** Fallada de xarxa o de servidor. No és un veredicte sobre la persona. */
  | 'error'

/** Noms dels tokens de disseny, sense el prefix `--ds-`. */
export type StateTone = 'success' | 'warning' | 'unknown' | 'error'

export type ScanIcon =
  'check' | 'check-plus' | 'check-alert' | 'cross' | 'question' | 'pause' | 'lock' | 'alert'

/** Mil·lisegons per a `navigator.vibrate`: encès, apagat, encès… */
export type HapticPattern = readonly number[]

export const HAPTIC = {
  short: [40],
  double: [40, 60, 40],
  long: [180],
} as const satisfies Record<string, HapticPattern>

export interface ScanPresentation {
  /** Senyal principal. Única entre tots els estats. */
  readonly icon: ScanIcon
  /** Senyal secundari, per quan la pantalla no s'està mirant. */
  readonly haptic: HapticPattern
  /** Només reforç. Mai la marca. */
  readonly tone: StateTone
  /** Si la persona ha passat per la porta. */
  readonly admitted: boolean
  /** Clau i18n del títol que es mostra a la targeta de resultat. */
  readonly messageKey: string
  /**
   * Clau i18n de la línia que hi ha sota: què ha de fer ara mateix la persona
   * que té el mòbil, o null quan no hi ha res a fer. És el cas del sí normal,
   * la línia de detall del qual ja diu l'escola i els punts.
   *
   * Un veredicte sense aquesta línia és una afirmació dita a algú que és dempeus
   * a la porta amb una cua darrere, cosa que el disseny de la porta prohibeix.
   */
  readonly actionKey: string | null
}

export const SCAN_PRESENTATION = {
  ok: {
    icon: 'check',
    haptic: HAPTIC.short,
    tone: 'success',
    admitted: true,
    messageKey: 'scanner.ok',
    actionKey: null,
  },
  ok_walkin: {
    icon: 'check-plus',
    haptic: HAPTIC.short,
    tone: 'success',
    admitted: true,
    messageKey: 'scanner.okWalkin',
    actionKey: 'scanner.action.okWalkin',
  },
  ok_walkin_review: {
    icon: 'check-alert',
    haptic: HAPTIC.double,
    tone: 'warning',
    admitted: true,
    messageKey: 'scanner.okWalkinReview',
    actionKey: 'scanner.action.okWalkinReview',
  },
  already_checked_in: {
    icon: 'cross',
    // Llarg, no doble. `ok_walkin_review` també és de to d'avís i també era una
    // doble vibració, així que el senyal pensat per funcionar sense mirar deia
    // el mateix per a «són dins» i per a «no ho són».
    haptic: HAPTIC.long,
    tone: 'warning',
    admitted: false,
    messageKey: 'scanner.alreadyCheckedIn',
    actionKey: 'scanner.action.alreadyCheckedIn',
  },
  not_a_member: {
    icon: 'question',
    haptic: HAPTIC.long,
    tone: 'unknown',
    admitted: false,
    messageKey: 'scanner.notAMember',
    actionKey: 'scanner.action.notAMember',
  },
  member_inactive: {
    icon: 'pause',
    haptic: HAPTIC.long,
    tone: 'unknown',
    admitted: false,
    messageKey: 'scanner.memberInactive',
    actionKey: 'scanner.action.memberInactive',
  },
  event_not_open: {
    icon: 'lock',
    haptic: HAPTIC.long,
    tone: 'error',
    admitted: false,
    messageKey: 'scanner.eventNotOpen',
    actionKey: 'scanner.action.eventNotOpen',
  },
  error: {
    icon: 'alert',
    haptic: HAPTIC.double,
    tone: 'error',
    admitted: false,
    messageKey: 'scanner.error',
    actionKey: 'scanner.action.error',
  },
} as const satisfies Record<CheckInStatus, ScanPresentation>

/** Els fons que pot omplir un veredicte. Tokens `--ds-fill-*`. */
export type Fill = StateTone | 'quiet' | 'saved'

/**
 * Amb què es pinta tot el panell, que no és només el to.
 *
 * «Ja és dins» i «dins, però no apuntat» són tots dos ambre com a línia de
 * text, i una línia de text té paraules al costat. Omplir mig pantalla amb el
 * mateix ambre per a «deixa passar i demana els diners» i per a «res a fer»
 * faria el color inútil. Ningú no ha canviat per a la persona que ja era dins,
 * així que és el més discret.
 */
export function fillOf(shown: Pick<ScanPresentation, 'tone' | 'admitted'>): Fill {
  return shown.tone === 'warning' && !shown.admitted ? 'quiet' : shown.tone
}

/** La variable CSS a què es resol un to. */
export const toneVar = (tone: StateTone): string => `var(--ds-${tone})`

/**
 * Com es dibuixa el pas d'avisos d'un soci: la xip a la llista de socis, a la
 * seva fitxa i a la porta de la junta.
 *
 * ELS MATEIXOS QUATRE TONS QUE LA PORTA, i per la mateixa raó: el vermell de
 * marca és l'associació, no un veredicte, i una llista on una xip vermella pot
 * voler dir «en risc» o «un dels nostres» és una llista que ningú no pot llegir
 * d'un cop d'ull. `risc` és el `error` taronja, `expulsio` el `unknown` violeta.
 * El violeta per a l'últim pas és deliberat: «expulsió a votació» és una
 * decisió que ningú no ha pres encara, i això és exactament el que vol dir
 * aquest to a la porta.
 *
 * `filled` ÉS EL QUE FA QUE L'ÚLTIM PAS SIGUI EL PITJOR, no el to. L'ordre dels
 * tons no vol dir res per a qui no separa els colors càlids; una xip sòlida al
 * costat de tres amb contorn es veu més pesant també en escala de grisos. Només
 * un pas va ple, i states.test.ts ho comprova.
 *
 * `ok` és verd amb contorn, i només es dibuixa al costat d'algú que té avisos
 * vius: una xip verda al costat de cada nom convertiria la llista de socis en
 * un registre de tothom.
 */
export const ESTAT_AVIS_PRESENTATION = {
  ok: { tone: 'success', filled: false },
  avis: { tone: 'warning', filled: false },
  risc: { tone: 'error', filled: false },
  expulsio: { tone: 'unknown', filled: true },
} as const satisfies Record<
  'ok' | 'avis' | 'risc' | 'expulsio',
  { readonly tone: StateTone; readonly filled: boolean }
>
