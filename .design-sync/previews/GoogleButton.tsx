import { GoogleButton } from 'app-comi'

/**
 * L'únic botó de l'app que no va ple de color de marca. Blanc amb text fosc és un
 * requisit de Google, no una opció d'estil: la seva marca només es permet sobre un
 * botó blanc o fosc, i enlloc més.
 */
export function Default() {
  return (
    <div className="w-[358px]">
      <GoogleButton>Entra amb Google</GoogleButton>
    </div>
  )
}

/** Desactivat, mentre el viatge d'anada i tornada és en curs. */
export function Disabled() {
  return (
    <div className="w-[358px]">
      <GoogleButton disabled>Un segon…</GoogleButton>
    </div>
  )
}

/** A la pantalla d'invitació, que és l'únic lloc on apareix. */
export function OnTheEntryScreen() {
  return (
    <div className="w-[358px]">
      <p className="eyebrow text-brand-accent">T&apos;han convidat</p>
      <h1 className="display mt-5 text-d-sm leading-[0.92] tracking-[-0.045em]">
        Algú del grup t&apos;ha passat l&apos;enllaç
      </h1>
      <p className="mt-6 mb-8 text-base text-fg-secondary [text-wrap:pretty]">
        Entra amb el teu compte de Google i ja ets dels nostres. Cap contrasenya nova.
      </p>
      <GoogleButton>Entra amb Google</GoogleButton>
      <p className="mt-5 text-[12.5px] text-fg-muted [text-wrap:pretty]">
        Del compte només agafem el nom, el correu i la foto.
      </p>
    </div>
  )
}
