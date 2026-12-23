// El tema abans de pintar res: amb el mòbil en fosc, esperar l'app deixaria un llampec
// clar a cada obertura. Va a part i no dins de l'HTML perquè la CSP només accepta
// fitxers. Les regles són les de `src/ui/nit.ts`.
;(() => {
  let triat = null
  try {
    triat = localStorage.getItem('comi.tema')
  } catch {
    // Sense magatzem mana el mòbil.
  }
  const mobilFosc = window.matchMedia('(prefers-color-scheme: dark)').matches
  if (triat === 'nit' || (triat !== 'dia' && mobilFosc)) {
    document.documentElement.dataset.tema = 'nit'
    document.querySelector('meta[name="color-scheme"]').content = 'dark'
    document.querySelector('meta[name="theme-color"]').content = 'oklch(0.15 0.012 25)'
  }
})()
