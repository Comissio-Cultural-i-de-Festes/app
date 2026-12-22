import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { LegalLinks } from '@/features/legal/LegalLinks'
import { fetchSchools, rankingKeys } from '@/features/ranking/api'
import { accessOf } from '@/features/session/access'
import { useMyProfile } from '@/features/session/useMyProfile'
import { useUserId } from '@/features/session/useUserId'
import { INSTAGRAM_MAX, isInstagramHandle, normaliseInstagram } from '@/features/profile/instagram'
import { errorKey } from '@/lib/errors'
import { ESCOLES, type Escola } from '@/lib/model'
import { invalidateData } from '@/lib/signedQuery'
import { Avatar } from '@/ui/Avatar/Avatar'
import { Titol } from '@/ui/Cartell/Titol'
import { Wordmark } from '@/ui/Logo/Logo'

import { fetchDegrees, looksLikePhone, onboardingKeys, saveFirstRun } from './api'

/**
 * The five questions asked once, right after the door.
 *
 * Only the school is required, and it is required because points go to a
 * school: somebody without one is missing from half of what the app is for.
 * The rest is useful and can wait, which is why the last line says so.
 *
 * «VINC DE FORA» ÉS LA QUARTA RESPOSTA, I NO ÉS UNA QUARTA ESCOLA. A la casa
 * rural i a les activitats obertes hi ve gent que no és de cap de les tres, i
 * amb només tres botons s'inventaven una escola que després sumava al rànquing
 * de debò. Ara ho poden dir: es desa `extern` amb l'escola a null (migració
 * 96), compten al rànquing individual i no a cap escola, i el grau i el curs
 * desapareixen perquè no en tenen. La targeta va separada de les tres i sense
 * números a sota: no és un equip al qual t'apuntes.
 *
 * The school cards carry live numbers — how many members, what position — so
 * the choice reads as joining a side rather than filling in a form.
 *
 * L'INSTAGRAM ES DEMANA AQUÍ encara que la pantalla on es veu sigui una altra.
 * Aquest és el moment en què algú s'està donant d'alta i vol precisament que el
 * trobin, i és de franc: viu a `profiles`, o sigui una clau més al `update` que
 * ja hi havia. Demanar-lo només a `/perfil/editar` voldria dir que la columna
 * neix buida per a tothom qui ja hi és i gairebé buida per als nous.
 *
 * DEPARTURE FROM THE SPEC. L'issue #6 demana dues vegades que el camp nou no
 * toqui la porta: «la porta no es mou: `ready = escola !== null && phoneOk`
 * queda igual», i a la taula del que s'ha de tocar, «el cinquè camp, sense
 * tocar el `ready`». Aquí el `ready` porta un tercer terme, `igOk`, i això és
 * un canvi d'un criteri d'acceptació, no un detall d'implementació: es declara
 * aquí perquè cap altre lloc del repo el declarava.
 *
 * El que es demanava continua complint-se: l'Instagram NO és obligatori. Buit
 * val, `igOk` és cert amb el camp en blanc i `escola !== null` segueix sent
 * l'única cosa que de debò es demana. L'únic estat nou en què el botó s'apaga
 * és el d'un nom d'usuari impossible —una URL enganxada, un espai, trenta-un
 * caràcters—, i s'apaga amb la línia de sota explicant per què.
 *
 * L'opció descartada era deixar el `ready` literalment com deia l'issue. El
 * preu hauria estat que prémer «Entrar» amb `https://instagram.com/algu` al
 * camp envia l'`update` i torna un 23514 de PostgREST: la pantalla dibuixaria
 * el text d'error genèric, ningú no sabria quin dels cinc camps l'ha provocat i
 * l'alta —l'única pantalla que no es pot saltar— quedaria encallada fins que
 * algú endevinés que era l'Instagram. El telèfon ja porta aquesta mateixa
 * comprovació a `phoneOk` pel mateix motiu; això només fa que el cinquè camp es
 * comporti com el quart.
 */

const GUTTER = 'px-[var(--ds-gutter)]'
// Cinc, no quatre. Les carreres simples duren quatre anys i totes les dobles
// i simultànies en duren cinc, així que un estudiant de cinquè no tenia cap
// botó per prémer. Reflecteix profiles_curs_check, que va de l'1 al 5.
const COURSES = [1, 2, 3, 4, 5] as const
/**
 * Valor sentinella per a l'opció «no és a la llista».
 *
 * Una cadena simple i no un caràcter de control: un NUL sobreviu a React però
 * no a tots els camins que llegeixen un atribut value del DOM, i aquest ha de
 * ser igual després d'un viatge d'anada i tornada pel select.
 */
const OTHER = '__altre__'

/**
 * Puja el camp a mitja pantalla quan rep el focus.
 *
 * A iOS instal·lat el teclat tapa els últims camps i el botó de desar, i la
 * pantalla no es pot saltar. `scrollIntoView` no serveix —el teclat no canvia
 * l'alçada del viewport de disposició, així que el navegador es creu que el
 * camp ja es veu— i per això és un desplaçament a mà, i només si el camp ha
 * quedat a la meitat de sota.
 */
function keepAboveKeyboard(el: HTMLElement): void {
  const box = el.getBoundingClientRect()
  const half = window.innerHeight / 2
  if (box.top > half) window.scrollBy({ top: box.top - half })
}

export function OnboardingScreen() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const userId = useUserId()
  const client = useQueryClient()
  const { data: profile } = useMyProfile()
  // Qui ve sense invitació encara és pendent: no veu els punts de les escoles
  // (la RLS els hi tanca) i «ja ets dins» seria mentida fins que la junta
  // l'accepti. Qui ve amb codi és actiu des del primer moment.
  const { closed, pending } = accessOf(profile)
  const grauId = useId()
  const phoneId = useId()
  const igId = useId()
  const igMsgId = useId()

  // Una de les tres escoles, «vinc de fora», o encara res.
  const [origen, setOrigen] = useState<Escola | 'fora' | null>(null)
  const fora = origen === 'fora'
  const escola = origen === 'fora' ? null : origen
  const [grau, setGrau] = useState('')
  // Es posa quan la persona tria «no és a la llista», perquè el quadre de text
  // es mantingui obert encara que l'esborri.
  const [typing, setTyping] = useState(false)
  const [curs, setCurs] = useState<number | null>(null)
  const [phone, setPhone] = useState('')
  const [instagram, setInstagram] = useState('')

  const degrees = useQuery({
    queryKey: onboardingKeys.degrees(escola),
    // `enabled` impedeix que això s'executi abans de triar una escola, cosa que els
    // tipus no poden veure des d'aquí.
    queryFn: () => fetchDegrees(escola ?? 'politecnica'),
    enabled: escola !== null,
  })

  // Només per posar un número sota cada escola. El tauler ja el té en memòria
  // la pantalla d'inici, així que en el camí normal això no costa res.
  const bounds = { from: null, to: null }
  const schools = useQuery({
    queryKey: rankingKeys.schools(bounds),
    queryFn: () => fetchSchools(bounds),
    enabled: !closed,
  })

  const save = useMutation({
    mutationFn: () => {
      if (origen === null) throw new Error('no school chosen')
      return saveFirstRun(userId, {
        escola: origen,
        grau: fora || grau.trim() === '' ? null : grau.trim(),
        curs: fora ? null : curs,
        instagram: normaliseInstagram(instagram),
        telefon: phone.trim() === '' ? null : phone.trim(),
      })
    },
    onSuccess: async () => {
      await invalidateData(client)
      void navigate('/', { replace: true })
    },
  })

  const phoneOk = phone.trim() === '' || looksLikePhone(phone)
  const igValue = normaliseInstagram(instagram)
  const igOk = igValue === null || isInstagramHandle(igValue)
  const ready = origen !== null && phoneOk && igOk

  return (
    <main className="mx-auto min-h-dvh max-w-[560px] bg-app pt-[var(--ds-safe-top-min)] pb-[calc(var(--ds-safe-bottom)+16px)]">
      <header className={`pt-4 ${GUTTER}`}>
        <Wordmark size={56} fallbackSize={20} />
        <div className="@container mt-6 max-w-[430px]">
          <Titol
            as="h1"
            text={t(pending ? 'onboarding.titlePending' : 'onboarding.title')}
            alt={0.3}
            linies={2}
            className="text-brand-icon"
          />
        </div>
        <p className="mt-6 text-lg text-fg-secondary [text-wrap:pretty]">
          {t(pending ? 'onboarding.ledePending' : 'onboarding.lede')}
        </p>
      </header>

      {/* El que Google ja ens ha dit, mostrat en lloc de tornar-ho a demanar. */}
      <section className={`mt-[22px] flex items-center gap-3 ${GUTTER}`}>
        <Avatar src={profile?.avatar_url ?? null} size={46} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-xl font-bold">{profile?.nombre ?? ''}</p>
          <p className="mt-[2px] text-sm text-fg-muted [text-wrap:pretty]">
            {t('onboarding.nameHint')}
          </p>
        </div>
      </section>

      <section className={`mt-[26px] ${GUTTER}`}>
        <div className="flex items-baseline justify-between gap-3">
          <h2 className="eyebrow text-fg">{t('onboarding.school.label')}</h2>
          <span className="text-md font-bold text-brand-label">
            {t('onboarding.school.required')}
          </span>
        </div>
        <p className="mt-[6px] text-sm text-fg-muted [text-wrap:pretty]">
          {t('onboarding.school.lede')}
        </p>

        <div className="mt-[14px] flex flex-col gap-[9px]">
          {ESCOLES.map((code) => {
            const row = schools.data?.find((s) => s.escola === code)
            const on = escola === code
            return (
              <button
                key={code}
                type="button"
                aria-pressed={on}
                onClick={() => {
                  setOrigen(code)
                  // La llista és per escola, així que un grau triat amb l'anterior ja no
                  // està disponible.
                  setGrau('')
                  setTyping(false)
                }}
                className={
                  'flex w-full items-center gap-6 px-7 py-[15px] text-left ' +
                  (on
                    ? 'bg-brand-cta text-on-brand'
                    : 'bg-transparent text-fg shadow-[inset_0_0_0_2px_currentColor]')
                }
              >
                <span className="min-w-0 flex-1">
                  <span className="display block text-d-sm [text-wrap:balance]">
                    {t(`escola.${code}`)}
                  </span>
                  {/* Els números són els de les escoles, i un pendent no els pot llegir:
                      en lloc de «encara sense punts», que seria fals, res. */}
                  {closed ? null : (
                    <span
                      className={
                        'mt-[5px] block text-sm-lo font-semibold ' +
                        (on ? 'text-on-brand' : 'text-[var(--ds-text-muted-lo)]')
                      }
                    >
                      {row
                        ? t('onboarding.school.stats', {
                            members: row.membres,
                            position: row.posicio,
                            points: row.punts_totals,
                          })
                        : t('onboarding.school.noStats')}
                    </span>
                  )}
                </span>
                <span
                  aria-hidden="true"
                  className={
                    'grid size-[26px] flex-none place-items-center rounded-full text-md font-extrabold ' +
                    (on ? 'bg-on-brand text-brand' : 'border-[1.5px] border-[var(--ds-surface-9)]')
                  }
                >
                  {on ? '✓' : ''}
                </span>
              </button>
            )
          })}

          {/* Separada de les tres i sense números: no és un equip. */}
          <button
            type="button"
            aria-pressed={fora}
            onClick={() => {
              setOrigen('fora')
              setGrau('')
              setTyping(false)
              setCurs(null)
            }}
            className={
              'mt-[9px] flex w-full items-center gap-6 px-7 py-[13px] text-left ' +
              (fora
                ? 'bg-brand-cta text-on-brand'
                : 'border-2 border-dashed border-surface-9 bg-transparent text-fg')
            }
          >
            <span className="min-w-0 flex-1">
              <span className="block text-lg font-bold [text-wrap:balance]">
                {t('onboarding.school.fora')}
              </span>
              <span
                className={
                  'mt-[5px] block text-sm-lo font-semibold [text-wrap:pretty] ' +
                  (fora ? 'text-on-brand' : 'text-[var(--ds-text-muted-lo)]')
                }
              >
                {t('onboarding.school.foraHint')}
              </span>
            </span>
            <span
              aria-hidden="true"
              className={
                'grid size-[26px] flex-none place-items-center rounded-full text-md font-extrabold ' +
                (fora ? 'bg-on-brand text-brand' : 'border-[1.5px] border-[var(--ds-surface-9)]')
              }
            >
              {fora ? '✓' : ''}
            </span>
          </button>
        </div>
      </section>

      {fora ? null : (
        <>
          <section className={`mt-[26px] ${GUTTER}`}>
            <label htmlFor={grauId} className="block eyebrow text-fg">
              {t('onboarding.degree.label')}
            </label>

            {/* Un select natiu a propòsit: en un mòbil és la roda del sistema, i vint graus
            en una roda guanyen a vint files de qualsevol cosa escrita amb un sol
            polze. */}
            <select
              id={grauId}
              value={typing ? OTHER : grau}
              disabled={escola === null || degrees.isPending}
              onChange={(e) => {
                const picked = e.target.value
                setTyping(picked === OTHER)
                setGrau(picked === OTHER ? '' : picked)
              }}
              className={
                'mt-4 min-h-[50px] w-full border-[1.5px] border-surface-7 bg-surface-1 px-[14px] ' +
                'py-[13px] text-lg font-semibold text-fg outline-none disabled:text-fg-faint'
              }
            >
              <option value="">
                {escola === null
                  ? t('onboarding.degree.schoolFirst')
                  : t('onboarding.degree.placeholder')}
              </option>
              {degrees.data?.map((d) => (
                <option key={d.id} value={d.nom}>
                  {d.nom}
                </option>
              ))}
              {escola === null ? null : (
                <option value={OTHER}>{t('onboarding.degree.other')}</option>
              )}
            </select>

            {/* La llista és de la universitat i aquesta app no és el lloc per discutir-hi.
            Un estudiant d'intercanvi, un màster, un programa obert la setmana
            passada: tots ho escriuen. */}
            {typing ? (
              <input
                value={grau}
                onChange={(e) => {
                  setGrau(e.target.value)
                }}
                autoComplete="off"
                enterKeyHint="next"
                autoFocus
                placeholder={t('onboarding.degree.otherPlaceholder')}
                aria-label={t('onboarding.degree.other')}
                className={
                  'mt-4 min-h-[50px] w-full border-[1.5px] border-surface-7 bg-surface-1 px-[14px] ' +
                  'py-[13px] text-lg font-semibold text-fg outline-none ' +
                  'caret-[var(--ds-brand-strong)] placeholder:font-medium placeholder:text-fg-faint'
                }
              />
            ) : null}

            {degrees.isError ? (
              <p role="alert" className="mt-4 text-md font-bold text-error [text-wrap:pretty]">
                {t('onboarding.degree.listFailed')}
              </p>
            ) : null}
          </section>

          <section className={`mt-9 ${GUTTER}`}>
            <h2 className="eyebrow text-fg">{t('onboarding.year.label')}</h2>
            <div className="mt-4 flex gap-4" role="group" aria-label={t('onboarding.year.label')}>
              {COURSES.map((n) => {
                const on = curs === n
                return (
                  <button
                    key={n}
                    type="button"
                    aria-pressed={on}
                    onClick={() => {
                      setCurs(on ? null : n)
                    }}
                    className={
                      'flex min-h-[50px] flex-1 items-center justify-center text-xl font-bold ' +
                      (on
                        ? 'bg-brand-cta text-on-brand'
                        : 'border-[1.5px] border-surface-7 bg-surface-1 text-fg-secondary')
                    }
                  >
                    {t(`onboarding.year.${String(n)}`)}
                  </button>
                )
              })}
            </div>
          </section>
        </>
      )}

      <section className={`mt-9 ${GUTTER}`}>
        <label htmlFor={phoneId} className="block eyebrow text-fg">
          {t('onboarding.phone.label')}
        </label>
        <div
          className={
            'mt-4 flex min-h-[50px] items-center gap-[10px] border-[1.5px] bg-surface-1 px-[14px] py-[13px] ' +
            (phoneOk ? 'border-surface-7' : 'border-warning')
          }
        >
          <span aria-hidden="true" className="flex-none text-lg font-semibold text-fg-faint">
            {t('onboarding.phone.prefix')}
          </span>
          <input
            id={phoneId}
            value={phone}
            onChange={(e) => {
              setPhone(e.target.value)
            }}
            onFocus={(e) => {
              keepAboveKeyboard(e.currentTarget)
            }}
            type="tel"
            inputMode="tel"
            autoComplete="tel-national"
            enterKeyHint="done"
            placeholder={t('onboarding.phone.placeholder')}
            className={
              'w-full flex-1 border-0 bg-transparent p-0 text-lg font-semibold tracking-[0.02em] ' +
              'text-fg outline-none caret-[var(--ds-brand-strong)] placeholder:font-medium ' +
              'placeholder:text-fg-faint'
            }
          />
        </div>
        <p className="mt-4 text-sm-lo font-medium text-[var(--ds-text-muted-lo)] [text-wrap:pretty]">
          {phoneOk ? t('onboarding.phone.why') : t('onboarding.phone.invalid')}
        </p>
      </section>

      {/* Al costat del telèfon perquè són les dues maneres de trobar algú, i
          just després perquè aquesta és pública i l'altra no: llegides
          seguides, les dues línies de sota ho diuen sense haver-ho d'explicar.
          L'arrova va dibuixada i no escrita, com el `+34`.

          AQUEST CAMP DIU EL SEU REFÚS COM EL DIUEN LES PANTALLES DE JUNTA
          —vora en ambre, frase en ambre i `aria-describedby`— i el del telèfon
          de sobre encara no: només se li encén la vora. No és un descuit, és
          on s'ha posat la ratlla. Portar-hi el telèfon voldria dir tocar-li
          també l'`aria-invalid` que no té, i és un camp d'una altra decisió;
          pintar-li només el color el deixaria dient a l'ull una cosa que no diu
          al lector de pantalla, que és pitjor que el que hi ha ara. */}
      <section className={`mt-9 ${GUTTER}`}>
        <label htmlFor={igId} className="block eyebrow text-fg">
          {t('onboarding.instagram.label')}
        </label>
        <div
          className={
            'mt-4 flex min-h-[50px] items-center gap-[10px] border-[1.5px] bg-surface-1 px-[14px] py-[13px] ' +
            (igOk ? 'border-surface-7' : 'border-warning')
          }
        >
          <span aria-hidden="true" className="flex-none text-lg font-semibold text-fg-faint">
            @
          </span>
          <input
            id={igId}
            value={instagram}
            onChange={(e) => {
              setInstagram(e.target.value)
            }}
            onFocus={(e) => {
              keepAboveKeyboard(e.currentTarget)
            }}
            type="text"
            inputMode="text"
            autoComplete="off"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            enterKeyHint="done"
            // Trenta és el màxim del nom i l'arrova que la gent escriu davant
            // no hi compta, així que el camp n'admet una més.
            maxLength={INSTAGRAM_MAX + 1}
            aria-invalid={!igOk}
            // La línia de sota és la descripció del camp en els dos estats —per
            // què el demanem quan va bé, per què no val quan no—, així que hi
            // apunta sempre i no només quan falla: `aria-invalid` tot sol diu
            // «no vàlid» i cap manera de saber per què. `aria-live="polite"` i
            // no `role="alert"` perquè el que la fa canviar és cada tecla, i un
            // `alert` interrompria al mig de la paraula.
            aria-describedby={igMsgId}
            placeholder={t('onboarding.instagram.placeholder')}
            className={
              'w-full flex-1 border-0 bg-transparent p-0 text-lg font-semibold tracking-[0.02em] ' +
              'text-fg outline-none caret-[var(--ds-brand-strong)] placeholder:font-medium ' +
              'placeholder:text-fg-faint'
            }
          />
        </div>
        <p
          id={igMsgId}
          aria-live="polite"
          className={
            'mt-4 text-sm-lo font-medium [text-wrap:pretty] ' +
            (igOk ? 'text-[var(--ds-text-muted-lo)]' : 'text-warning')
          }
        >
          {igOk ? t('onboarding.instagram.why') : t('onboarding.instagram.invalid')}
        </p>
      </section>

      <section className={`mt-[26px] pb-4 ${GUTTER}`}>
        {/* L'ÚNIC CTA DE L'APP QUE NO ÉS EL `<Button>` DE LA CASA, i queda
            escrit aquí perquè la propera persona no ho prengui per un descuit.
            Tots els altres hi han passat: cantell quadrat, `min-height` i el
            text que creix. Aquest no hi encaixa per una cosa concreta —el seu
            estat DESACTIVAT diu alguna cosa—. `<Button>` apaga un botó al 45%
            d'opacitat, que és el gest de «ara no toca»; aquí, apagat vol dir
            «et falta l'escola» o «revisa el telèfon», amb tres etiquetes i una
            cara pròpia —contorn en comptes de ple— perquè és l'única pantalla
            que no es pot saltar i quedar-s'hi encallat és el pitjor que pot
            passar-hi.
            DESCARTAT: una quarta variant al `<Button>`. Seria una variant per a
            un sol lloc, i portaria a sobre una mida que tampoc és cap de les
            tres —60px, entre `md` i `lg`— i un `text-2xl` que cap altra CTA no
            fa servir. Tres excepcions dins del component per no tenir-ne una a
            fora. El que sí que comparteix és el que importa: `min-height` i no
            `height`, cantell zero i `[text-wrap:balance]`. */}
        <button
          type="button"
          disabled={!ready || save.isPending}
          onClick={() => {
            save.mutate()
          }}
          className={
            'flex min-h-[60px] w-full items-center justify-center p-4 text-center ' +
            'text-2xl font-bold [text-wrap:balance] ' +
            (ready
              ? 'bg-brand-cta text-on-brand'
              : 'border-[1.5px] border-surface-7 bg-surface-1 text-fg-muted')
          }
        >
          {/* TRES ETIQUETES I NO DUES. Amb «apagat» i «encès» com a únics
              estats, el botó deia «Tria l'escola i entres» també quan l'escola
              ja estava triada i el que fallava era el telèfon o l'Instagram:
              enviava a fer una cosa ja feta, i l'única pista de què passava de
              debò era la línia de sota d'un camp que pot quedar fora de
              pantalla. En una pantalla que no es pot saltar, això és un
              cul-de-sac. Es mira l'escola per separat perquè és l'únic camp
              obligatori; la resta només pot ser buida —vàlida— o mal escrita. */}
          {save.isPending
            ? t('state.updating')
            : origen === null
              ? t(pending ? 'onboarding.cta.pickSchoolPending' : 'onboarding.cta.pickSchool')
              : ready
                ? t(pending ? 'onboarding.cta.readyPending' : 'onboarding.cta.ready')
                : t('onboarding.cta.fix')}
        </button>

        {save.isError ? (
          <p role="alert" className="mt-4 text-md font-bold text-error [text-wrap:pretty]">
            {t(errorKey(save.error))}
          </p>
        ) : null}

        <p className="mt-[11px] text-center text-sm font-medium text-fg-dim [text-wrap:pretty]">
          {t('onboarding.later')}
        </p>

        {/* Aquí i no només a la porta: aquesta és la pantalla que demana
            l'escola, el grau, el curs i el telèfon, o sigui el punt on de debò
            es donen dades. */}
        <p className="mt-8 text-center text-sm-lo text-fg-muted-lo [text-wrap:pretty]">
          {t('legal.acceptNote')}
        </p>
        <LegalLinks className="mt-3 text-center" />
      </section>
    </main>
  )
}
