import { ExitPhotoCard, PreviewQuery } from 'app-comi'

/**
 * La targeta llegeix una consulta (`['photos','nights']`) i no renderitza res tret
 * que torni una nit coincident sense fotografia de sortida. Omplir aquesta clau és
 * el que la fa visible; mai no fa cap càrrega en una previsualització.
 */
const HOURS = 3_600_000

/**
 * `ends_at` és relatiu a l'ara a propòsit: la norma de la targeta és que només
 * apareix durant les 36 hores després que acabi l'esdeveniment. Una data fixa
 * deixaria la previsualització fora de la seva pròpia finestra l'endemà
 * d'escriure-la.
 */
function lastNight() {
  return {
    id: 'ev-1',
    titulo: 'Sopar de tardor',
    starts_at: new Date(Date.now() - 12 * HOURS).toISOString(),
    ends_at: new Date(Date.now() - 6 * HOURS).toISOString(),
  } as never
}

const NIGHT = {
  event_id: 'ev-1',
  titulo: 'Sopar de tardor',
  starts_at: new Date(Date.now() - 12 * HOURS).toISOString(),
  entry_photo_url: 'door/ev-1/me.jpg',
  exit_photo_url: null,
  // Una hora fixa, perquè la targeta renderitzada no es mogui entre captures.
  checked_in_at: '2026-08-23T21:14:00.000Z',
  exit_photo_at: null,
}

/** L'endemà al matí: vas ser a la porta ahir a la nit, i et ho deus. */
export function TheMorningAfter() {
  return (
    <PreviewQuery seed={[[['photos', 'nights'], [NIGHT]]]}>
      <div className="w-[358px]">
        <ExitPhotoCard event={lastNight()} />
      </div>
    </PreviewQuery>
  )
}

/**
 * Sense hora de fitxada registrada el text canvia: esmenta l'esdeveniment en
 * lloc de l'hora. Mateixa targeta, l'altra meitat del seu únic condicional.
 */
export function WithoutACheckInTime() {
  return (
    <PreviewQuery seed={[[['photos', 'nights'], [{ ...NIGHT, checked_in_at: null }]]]}>
      <div className="w-[358px]">
        <ExitPhotoCard event={lastNight()} />
      </div>
    </PreviewQuery>
  )
}
