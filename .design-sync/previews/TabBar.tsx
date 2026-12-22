import { TabBar } from 'app-comi'

const LABELS = {
  home: 'Inici',
  ranking: 'Rànquing',
  qr: 'El meu QR',
  proposals: 'Idees',
  profile: 'Perfil',
} as const

const HREFS = {
  home: '/',
  ranking: '/ranquing',
  qr: '/qr',
  proposals: '/idees',
  profile: '/perfil',
} as const

/**
 * La barra és `position: fixed`, així que s'escaparia de qualsevol targeta on es
 * deixés. Una transformació al contenidor fa que sigui el bloc contenidor, la qual
 * cosa fixa la barra a la part inferior del marc en lloc del viewport: la mateixa
 * forma que li dona l'app, a amplada de mòbil.
 */
function Phone({ children }: { readonly children: React.ReactNode }) {
  return (
    <div
      className="relative w-[390px] overflow-hidden border border-border bg-app"
      style={{ height: 132, transform: 'translateZ(0)' }}
    >
      {children}
    </div>
  )
}

/**
 * Cinc ranures, amb Les meves QR al centre com a acció de marca en lloc d'una
 * pestanya.
 */
export function Default() {
  return (
    <Phone>
      <TabBar
        current="home"
        hrefs={HREFS}
        labels={LABELS}
        navLabel="Navegació principal"
        comingSoonLabel="encara no"
      />
    </Phone>
  )
}

/** La pestanya actual: icona de marca, etiqueta de marca, en negreta. */
export function OnRanking() {
  return (
    <Phone>
      <TabBar
        current="ranking"
        hrefs={HREFS}
        labels={LABELS}
        navLabel="Navegació principal"
        comingSoonLabel="encara no"
      />
    </Phone>
  )
}

/**
 * Una pestanya sense `href` es renderitza com un botó desactivat al 45%: atenuada
 * però encara enfocable, i encara anunciada, amb el sufix de «properament» a la
 * seva etiqueta.
 */
export function TabNotShippedYet() {
  return (
    <Phone>
      <TabBar
        current="home"
        hrefs={{ home: '/', qr: '/qr', profile: '/perfil' }}
        labels={LABELS}
        navLabel="Navegació principal"
        comingSoonLabel="encara no"
      />
    </Phone>
  )
}
