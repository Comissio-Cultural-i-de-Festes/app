import { Fact } from 'app-comi'

/**
 * Una línia de dades de l'esdeveniment: una etiqueta en majúscules d'amplada
 * fixa, i després el valor.
 */
export function Single() {
  return (
    <div className="w-[358px]">
      <Fact label="Quan" value="Divendres 12 de setembre · 23:00 fins a les 04:00" />
    </div>
  )
}

/**
 * La llista, que és com sempre s'usa. La columna de l'etiqueta és de 64px fixos
 * perquè els valors quedin alineats, per curta que sigui l'etiqueta.
 */
export function TheFactsBlock() {
  return (
    <div className="w-[358px]">
      <Fact label="Quan" value="Divendres 12 de setembre · 23:00 fins a les 04:00" />
      <Fact label="On" value="Nau 3, Polígon Alfa. Vila Beta" />
      <Fact label="Preu" value="Gratis" />
      <Fact label="Com es torna" value="Hi ha tres cotxes oferts i queden places a dos." />
    </div>
  )
}

/** Un valor prou llarg per fer salt de línia, que és el cas normal en català. */
export function AValueThatWraps() {
  return (
    <div className="w-[300px]">
      <Fact label="On" value="Nau 3, Polígon Alfa, entrada per la porta de darrere. Vila Beta." />
    </div>
  )
}
