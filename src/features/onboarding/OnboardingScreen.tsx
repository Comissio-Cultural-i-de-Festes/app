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
import { Button } from '@/ui/Button/Button'

/**
 * Les cinc preguntes que es fan un sol cop, en entrar.
 *
 * Només l'escola és obligatòria, perquè els punts van a una escola. «Vinc de
 * fora» no és una quarta escola: es desa `extern` amb l'escola buida, compta al
 * rànquing individual i no té grau ni curs. Les targetes porten els números de
 * cada escola.
 *
 * L'Instagram es demana aquí perquè és quan la gent vol que la trobin. És
 * opcional, però si està mal escrit el botó s'apaga com amb el telèfon: el
 * servidor el rebutjaria amb un error que no diu quin camp és.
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
  const phoneMsgId = useId()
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
                'mt-4 min-h-[50px] w-full border-[1.5px] border-[var(--ds-border-input)] bg-surface-1 px-[14px] ' +
                'py-[13px] text-lg font-semibold text-fg outline-none focus:border-brand-strong ' +
                'disabled:text-fg-faint'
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
                  'mt-4 min-h-[50px] w-full border-[1.5px] border-[var(--ds-border-input)] bg-surface-1 px-[14px] ' +
                  'py-[13px] text-lg font-semibold text-fg outline-none focus:border-brand-strong ' +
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
                        : 'border-[1.5px] border-[var(--ds-border-input)] bg-surface-1 text-fg-secondary')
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
            (phoneOk
              ? 'border-[var(--ds-border-input)] focus-within:border-brand-strong'
              : 'border-warning')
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
            aria-invalid={!phoneOk}
            aria-describedby={phoneMsgId}
            placeholder={t('onboarding.phone.placeholder')}
            className={
              'w-full flex-1 border-0 bg-transparent p-0 text-lg font-semibold tracking-[0.02em] ' +
              'text-fg outline-none caret-[var(--ds-brand-strong)] placeholder:font-medium ' +
              'placeholder:text-fg-faint'
            }
          />
        </div>
        <p
          id={phoneMsgId}
          aria-live="polite"
          className={
            'mt-4 text-sm-lo font-medium [text-wrap:pretty] ' +
            (phoneOk ? 'text-[var(--ds-text-muted-lo)]' : 'text-warning')
          }
        >
          {phoneOk ? t('onboarding.phone.why') : t('onboarding.phone.invalid')}
        </p>
      </section>

      {/* L'Instagram va just després del telèfon: aquest és públic i l'altre no,
          i les dues línies de sota ho diuen. */}
      <section className={`mt-9 ${GUTTER}`}>
        <label htmlFor={igId} className="block eyebrow text-fg">
          {t('onboarding.instagram.label')}
        </label>
        <div
          className={
            'mt-4 flex min-h-[50px] items-center gap-[10px] border-[1.5px] bg-surface-1 px-[14px] py-[13px] ' +
            (igOk
              ? 'border-[var(--ds-border-input)] focus-within:border-brand-strong'
              : 'border-warning')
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
        <Button
          disabled={!ready || save.isPending}
          onClick={() => {
            save.mutate()
          }}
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
        </Button>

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
