import { CarDrawing } from 'app-comi'

/**
 * Una llista de noms diu qui hi va; això diu qui hi va amb qui, que és el que la
 * gent vol saber abans d'un viatge de dues hores.
 *
 * La geometria és fixa en cinc places (conductor més quatre seients), així que el
 * bloc fa sempre 390 d'ample i 244 d'alt. Per això les cel·les són d'amplada de
 * mòbil.
 */
const FACE = (hue: number) =>
  `data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='96' height='96'%3E%3Crect width='96' height='96' fill='hsl(${String(hue)} 45%25 42%25)'/%3E%3Ccircle cx='48' cy='37' r='17' fill='%23f2ded0'/%3E%3Cpath d='M14 96c0-20 15-32 34-32s34 12 34 32z' fill='%23f2ded0'/%3E%3C/svg%3E`

function seat(
  id: string,
  nombre: string,
  hue: number,
  estat: 'a_dins' | 'convidat',
  minute: string,
) {
  return {
    user_id: id,
    created_at: `2026-09-12T20:${minute}:00.000Z`,
    estat,
    profiles: { nombre, avatar_url: FACE(hue) },
  }
}

function ride(seats: readonly unknown[], places = 4) {
  return {
    id: 'r-1',
    event_id: 'ev-1',
    driver_id: 'u-driver',
    sentit: 'anada',
    origen: 'Vila Beta Nord',
    hora_sortida: '20:30',
    places,
    notes: null,
    created_at: '2026-09-12T19:00:00.000Z',
    driver: { nombre: 'Marta', avatar_url: FACE(18) },
    seats,
  } as never
}

function Screen({ children }: { readonly children: React.ReactNode }) {
  return <div className="w-[390px] px-[var(--ds-gutter)]">{children}</div>
}

/** Dues a bord, dos seients lliures: els cercles discontinus són els lliures. */
export function TwoAboard() {
  return (
    <Screen>
      <CarDrawing
        ride={ride([
          seat('u-1', 'Jordi', 145, 'a_dins', '10'),
          seat('u-2', 'Nil', 250, 'a_dins', '25'),
        ])}
        meId="u-me"
        from="Cotxes"
      />
    </Screen>
  )
}

/** Ningú encara: només el conductor, i quatre llocs per omplir. */
export function EmptyCar() {
  return (
    <Screen>
      <CarDrawing ride={ride([])} meId="u-me" from="Cotxes" />
    </Screen>
  )
}

/**
 * Ple. Cap cercle discontinu: quatre d'ells llegirien com quatre persones que
 * falten.
 */
export function Full() {
  return (
    <Screen>
      <CarDrawing
        ride={ride([
          seat('u-1', 'Jordi', 145, 'a_dins', '10'),
          seat('u-2', 'Nil', 250, 'a_dins', '25'),
          seat('u-3', 'Aina', 320, 'a_dins', '31'),
          seat('u-4', 'Pau', 90, 'a_dins', '42'),
        ])}
        meId="u-me"
        from="Cotxes"
      />
    </Screen>
  )
}

/**
 * Un seient reservat es veu atenuat i etiquetat: algú el guarda, i ningú no ha
 * dit que aquesta persona vingui.
 */
export function WithAHeldSeat() {
  return (
    <Screen>
      <CarDrawing
        ride={ride([
          seat('u-1', 'Jordi', 145, 'a_dins', '10'),
          seat('u-2', 'Aina', 320, 'convidat', '25'),
        ])}
        meId="u-me"
        from="Cotxes"
      />
    </Screen>
  )
}

/**
 * La teva pròpia bombolla va marcada amb un anell, i el seu nom agafa el color
 * de marca.
 */
export function YouAreInIt() {
  return (
    <Screen>
      <CarDrawing
        ride={ride([
          seat('u-1', 'Jordi', 145, 'a_dins', '10'),
          seat('u-me', 'Tu', 200, 'a_dins', '25'),
        ])}
        meId="u-me"
        from="Cotxes"
      />
    </Screen>
  )
}
