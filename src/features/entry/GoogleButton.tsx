import type { ButtonHTMLAttributes } from 'react'

/**
 * L'única decisió de la pantalla.
 *
 * Blanc amb text fosc, que és el requisit de Google i no una opció d'estil:
 * les seves guies només permeten la seva marca sobre un botó blanc o fosc, i en
 * cap altre lloc, i un logotip de quatre colors sobre vermell de marca es
 * llegeix com a soroll de totes maneres. Així és l'únic botó de l'app que no
 * és ple de color de marca, i el que no fa servir la lletra de display: és el
 * control de Google, dins de la nostra pantalla.
 *
 * Quadrat i amb min-height com tot el que pren una decisió aquí, perquè una
 * etiqueta més llarga en castellà la faci créixer en lloc de tallar-la.
 */

function GoogleMark() {
  return (
    <span aria-hidden className="flex flex-none items-center justify-center">
      <svg width="22" height="22" viewBox="0 0 18 18">
        <path
          fill="#4285F4"
          d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62Z"
        />
        <path
          fill="#34A853"
          d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18Z"
        />
        <path
          fill="#FBBC05"
          d="M3.97 10.72a5.4 5.4 0 0 1 0-3.44V4.95H.96a9 9 0 0 0 0 8.1l3.01-2.33Z"
        />
        <path
          fill="#EA4335"
          d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.59C13.46.9 11.43 0 9 0A9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58Z"
        />
      </svg>
    </span>
  )
}

export function GoogleButton({ children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...rest}
      className={
        'inline-flex min-h-[60px] w-full items-center justify-center gap-[13px] rounded-cta ' +
        'border-0 bg-google-bg px-[18px] shadow-[inset_0_0_0_2px_var(--ds-google-fg)] py-4 text-google-fg ' +
        'text-lg font-bold tracking-[-0.01em] ' +
        'leading-[var(--ds-btn-leading)] text-center [text-wrap:balance] whitespace-normal ' +
        'cursor-pointer [touch-action:manipulation] [-webkit-tap-highlight-color:transparent] ' +
        'transition-[filter,transform] duration-[var(--ds-dur-micro)] ease-[var(--ds-ease)] ' +
        'hover:brightness-95 motion-safe:active:scale-[0.96] ' +
        'disabled:cursor-default disabled:opacity-45 disabled:active:scale-100'
      }
    >
      <GoogleMark />
      {children}
    </button>
  )
}
