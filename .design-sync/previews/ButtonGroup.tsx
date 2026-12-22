import { Button, ButtonGroup } from 'app-comi'

/** Les tres respostes a «hi véns?», per a les quals es va dibuixar aquesta fila. */
export function YesMaybeNo() {
  return (
    <div className="w-[358px]">
      <ButtonGroup>
        <Button>Sí</Button>
        <Button variant="secondary">Potser</Button>
        <Button variant="secondary">No</Button>
      </ButtonGroup>
    </div>
  )
}

/**
 * La raó de ser del grup: `items-stretch` fa que cada botó sigui tan alt com el
 * més alt, de manera que una etiqueta que fa salt a dues línies no deixa la fila
 * desigual. Si treus la graella, això és el primer que es trenca.
 */
export function OneLabelWrapsAllMatch() {
  return (
    <div className="w-[358px]">
      <ButtonGroup>
        <Button>Sí</Button>
        <Button variant="secondary">Potser hi vaig</Button>
        <Button variant="secondary">No</Button>
      </ButtonGroup>
    </div>
  )
}

/** Dues columnes, per als motius de per què entrar a la porta. */
export function TwoUp() {
  return (
    <div className="w-[358px]">
      <ButtonGroup>
        <Button variant="secondary">Hi ha ajudat</Button>
        <Button variant="secondary">Ha portat cotxe</Button>
      </ButtonGroup>
    </div>
  )
}
