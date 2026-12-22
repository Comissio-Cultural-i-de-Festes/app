import { existsSync, readFileSync } from 'node:fs'

import { describe, expect, it } from 'vitest'

/**
 * Els correus d'inici de sessió també són microcopy.
 *
 * És fàcil oblidar-los perquè gairebé ningú de l'equip els veu mai: en local
 * `enable_confirmations` està desactivat, així que la plantilla de confirmació
 * no s'activa mai, i la primera vegada que ho fa és al projecte allotjat, davant
 * d'algú que acaba de registrar-se a l'esdeveniment de benvinguda. Si no es toca,
 * és el text en anglès per defecte de Supabase.
 *
 * Aquests tests cobreixen les dues coses que de debò es trenquen: que el text
 * torni a un valor per defecte, i que desaparegui el codi de sis dígits — cosa
 * que deixaria encallats en silenci tots els socis d'iOS que haguessin obert
 * l'app des de la pantalla d'inici.
 */

const config = readFileSync('supabase/config.toml', 'utf8')

interface Template {
  key: string
  subject: string
  path: string
  /**
   * El que realment s'envia per correu: el fitxer sense els comentaris HTML.
   *
   * Totes les comprovacions de contingut s'executen sobre això i no sobre el
   * fitxer en brut. Aquestes plantilles expliquen les seves regles en comentaris,
   * així que una comprovació que llegeix el fitxer sencer queda satisfeta per la
   * documentació en lloc de per la cosa que documenta — esborrar {{ .Token }} del
   * cos va deixar la suite en verd, perquè el comentari de sobre encara
   * esmentava la variable.
   */
  body: string
}

function readTemplates(): Template[] {
  const found: Template[] = []
  const block =
    /\[auth\.email\.template\.(\w+)\]\s*\nsubject\s*=\s*"([^"]*)"\s*\ncontent_path\s*=\s*"([^"]*)"/g

  for (const match of config.matchAll(block)) {
    const [, key = '', subject = '', rawPath = ''] = match
    const path = rawPath.replace(/^\.\//, '')
    const html = existsSync(path) ? readFileSync(path, 'utf8') : ''
    found.push({
      key,
      subject,
      path,
      body: html.replace(/<!--[\s\S]*?-->/g, '').trim(),
    })
  }
  return found
}

const templates = readTemplates()

describe('sign-in emails', () => {
  it('customises both of the templates that can reach a member', () => {
    // magic_link és tots els inicis de sessió després del primer. confirmation és
    // el primer correu que rep un soci nou quan les confirmacions estan activades,
    // que és el valor per defecte en un projecte allotjat tot i que en local
    // està desactivat.
    expect(templates.map((t) => t.key).sort()).toEqual(['confirmation', 'magic_link'])
  })

  for (const t of templates) {
    describe(t.key, () => {
      it('points at a file that exists and has a body', () => {
        expect(existsSync(t.path), `${t.path} is referenced from config.toml but missing`).toBe(
          true,
        )
        expect(t.body).not.toBe('')
      })

      it('keeps the six-digit code, the only way in from the iOS icon', () => {
        // Una app a la pantalla d'inici té el seu propi emmagatzematge. Un enllaç
        // demanat allà s'obre a Safari i es completa al lloc equivocat, i el
        // verificador PKCE tampoc és a Safari — així que sense el codi no hi ha
        // manera de passar.
        expect(t.body).toContain('{{ .Token }}')
      })

      it('keeps the link, the fast path everywhere else', () => {
        expect(t.body).toContain('{{ .ConfirmationURL }}')
      })

      it('has no Supabase default left in it', () => {
        // `<h2>{{ .SiteURL }}</h2>` és el títol de la plantilla per defecte, i
        // mostra una URL pelada com la primera cosa que veu tothom.
        expect(t.body).not.toMatch(/<h2>\s*\{\{\s*\.SiteURL\s*\}\}\s*<\/h2>/)
        expect(t.body).not.toMatch(/Follow this link|Confirm your signup|Reset password/i)
      })

      it('does not name the association, in the body or the subject', () => {
        // El nom del remitent diu qui l'envia. Una altra associació del campus fa un
        // fork d'aquest repo, i el cos d'un correu és un lloc incòmode per
        // assabentar-se que se n'ha passat per alt.
        const forbidden = /comissi[oó] cultural|tecnocampus|la comi\b/i
        expect(forbidden.test(t.body), `${t.path} names the association`).toBe(false)
        expect(forbidden.test(t.subject), `the ${t.key} subject names the association`).toBe(false)
      })

      it('is written in Catalan, like the default locale', () => {
        expect(t.subject.trim()).not.toBe('')
        // Poc però real: cap d'aquestes paraules no sobreviu a una traducció als
        // valors per defecte en anglès.
        expect(t.body).toMatch(/correu|codi|entra|confirma/i)
      })
    })
  }
})
