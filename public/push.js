/*
 * Els avisos que arriben al mòbil. L'enganxa `workbox.importScripts`, i per això és a
 * `public/`. Sempre n'ensenya un: si no, el navegador acaba retirant el permís.
 */

/* global self, clients */

const AVIS = {
  ca: {
    nou: ['Tens un avís nou de la junta', 'Toca per veure-ho al teu perfil.'],
    retirat: ["La junta t'ha retirat un avís", 'Toca per veure-ho al teu perfil.'],
  },
  es: {
    nou: ['Tienes un aviso nuevo de la junta', 'Toca para verlo en tu perfil.'],
    retirat: ['La junta te ha retirado un aviso', 'Toca para verlo en tu perfil.'],
  },
  en: {
    nou: ['You have a new warning from the board', 'Tap to see it on your profile.'],
    retirat: ['The board has withdrawn a warning', 'Tap to see it on your profile.'],
  },
}

const REVELACIO = {
  ca: ["Ja s'ha destapat.", 'Toca per veure-ho.'],
  es: ['Ya se ha destapado.', 'Toca para verlo.'],
  en: ['It has been revealed.', 'Tap to see it.'],
}

function llengua() {
  const lang = (self.navigator && self.navigator.language) || 'ca'
  const curt = lang.slice(0, 2).toLowerCase()
  return curt === 'es' || curt === 'en' ? curt : 'ca'
}

self.addEventListener('push', (event) => {
  event.waitUntil(
    (async () => {
      let data = {}
      try {
        data = event.data ? (event.data.json() ?? {}) : {}
      } catch {
        // Sense JSON, l'avís genèric.
      }

      if (data.tipus === 'avis') {
        const que = data.que === 'retirat' ? 'retirat' : 'nou'
        const [titol, cos] = AVIS[llengua()][que]
        await self.registration.showNotification(titol, {
          body: cos,
          icon: '/pwa-192x192.png',
          badge: '/push-badge.png',
          tag: 'avis',
          renotify: true,
          data: { url: typeof data.url === 'string' && data.url !== '' ? data.url : '/perfil' },
        })
        return
      }

      const titol = typeof data.titol === 'string' && data.titol !== '' ? data.titol : null
      const url = typeof data.url === 'string' && data.url !== '' ? data.url : '/'

      const [titolGeneric, accio] = REVELACIO[llengua()]
      await self.registration.showNotification(titol ?? titolGeneric, {
        body: titol === null ? accio : `${titolGeneric} ${accio}`,
        icon: '/pwa-192x192.png',
        badge: '/push-badge.png',
        // Un per esdeveniment: el segon substitueix el primer.
        tag: typeof data.event_id === 'string' ? `reveal-${data.event_id}` : 'reveal',
        renotify: false,
        data: { url },
      })
    })(),
  )
})

self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const target = event.notification.data && event.notification.data.url

  event.waitUntil(
    (async () => {
      // Si l'app ja és oberta, s'hi va en lloc d'obrir-ne una altra.
      const open = await clients.matchAll({ type: 'window', includeUncontrolled: true })
      for (const client of open) {
        if ('focus' in client) {
          if (target && 'navigate' in client) {
            try {
              await client.navigate(target)
            } catch {
              // Encara que no hi pugui anar, es posa al davant.
            }
          }
          return client.focus()
        }
      }
      if (target) await clients.openWindow(target)
    })(),
  )
})
