import type { TFunction } from 'i18next'
import { type FormEvent, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { LegalLinks } from '@/features/legal/LegalLinks'
import { brand } from '@/config/brand'
import { env } from '@/config/env'
import { inAppBrowser, isStandalone } from '@/lib/platform'
import { supabase } from '@/lib/supabase'
import { Button } from '@/ui/Button/Button'
import { Titol } from '@/ui/Cartell/Titol'
import { TextField } from '@/ui/Field/Field'
import { Wordmark } from '@/ui/Logo/Logo'
import { Notice } from '@/ui/Notice/Notice'

import { GoogleButton } from './GoogleButton'
import { hadSession } from './hadSession'
import { InAppBrowserNotice } from './InAppBrowserNotice'
import { isReturnPath, rememberReturn } from './returnTo'
import { looksStranded, signInWithGoogle } from './useGoogleSignIn'
import { INVITE_PARAM, readInviteCode, useInvite } from './useInvite'

/**
 * Amb codi vàlid, porta d'invitació; sense, «demana accés»; des de la icona sense codi,
 * les dues coses. El codi va a Google encara que la comprovació no hagi contestat:
 * decideix `redeem_invite`.
 */

type Phase =
  | { step: 'idle' }
  | { step: 'sending' }
  | { step: 'sent'; email: string }
  | { step: 'error'; messageKey: string }

function expiryLabel(expiresAt: Date | null, t: TFunction): string | null {
  if (!expiresAt) return null
  const ms = expiresAt.getTime() - Date.now()
  if (ms <= 0) return null

  const hours = Math.floor(ms / 3_600_000)
  if (hours < 1) return t('entry.invite.expiresSoon')
  if (hours < 48) return t('entry.invite.expiresHours', { count: hours })
  return t('entry.invite.expiresDays', { count: Math.floor(hours / 24) })
}

export function EntryScreen() {
  const { t } = useTranslation()
  const invite = useInvite()
  const [phase, setPhase] = useState<Phase>({ step: 'idle' })
  const [email, setEmail] = useState('')
  const emailId = useId()
  const [stranded] = useState(() => looksStranded())
  const [inApp] = useState(() => inAppBrowser() !== null)

  const [code] = useState(() => readInviteCode())
  // Sense codi, qui pot ser que ja sigui soci: ve de la icona, ja havia entrat en
  // aquest mòbil o segueix l'enllaç d'un pla.
  const [returning] = useState(() => code === null && hadSession())
  const [toPlan] = useState(() => code === null && isReturnPath(window.location.pathname))
  const [fromIcon] = useState(() => code === null && isStandalone())
  const known = returning || toPlan || fromIcon

  // Mentre es comprova, o si la comprovació no ha arribat, la porta és la de
  // la invitació: el codi hi és, i res no diu que no valgui.
  const invited = code !== null && invite.status !== 'invalid'
  const busy = phase.step === 'sending'

  async function google() {
    if (busy) return
    setPhase({ step: 'sending' })
    const { error } = await signInWithGoogle(code)
    // En cas d'èxit el navegador ja està navegant cap a un altre lloc, i no
    // queda res per pintar. Només un error torna aquí.
    if (error) setPhase({ step: 'error', messageKey: 'entry.errors.googleFailed' })
  }

  async function sendEmail(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setPhase({ step: 'sending' })
    rememberReturn(window.location.pathname)

    const redirect = new URL(window.location.origin)
    if (code !== null) redirect.searchParams.set(INVITE_PARAM, code)

    const { error } = await supabase.auth.signInWithOtp({
      email: email.trim(),
      options: { emailRedirectTo: redirect.toString(), shouldCreateUser: true },
    })

    if (error) {
      setPhase({ step: 'error', messageKey: 'entry.errors.sendFailed' })
      return
    }
    setPhase({ step: 'sent', email: email.trim() })
  }

  if (phase.step === 'sent') {
    return <SentPanel email={phase.email} onBack={() => setPhase({ step: 'idle' })} />
  }

  const expiry = invite.status === 'valid' ? expiryLabel(invite.expiresAt, t) : null

  return (
    <main className="flex min-h-dvh flex-col bg-app">
      {/* La primera pantalla és un cartell, no un formulari. */}
      <div
        data-tinta="vermell"
        className="flex flex-1 flex-col bg-[var(--paper)] px-[var(--ds-gutter)] pt-[calc(var(--ds-safe-top-min)+10px)] pb-9 text-[var(--lletra)] [@media(max-height:620px)]:pb-4"
      >
        <header className="flex items-center gap-7">
          <Wordmark size={96} onBrand />
          {brand.tagline && (
            <p className="min-w-0 text-md leading-[1.3] font-semibold [overflow-wrap:anywhere]">
              {brand.tagline}
            </p>
          )}
        </header>
        <div className="@container mt-auto max-w-[430px] pt-10 [@media(max-height:620px)]:pt-2">
          <Titol
            as="h1"
            text={
              invited
                ? t('entry.invited.title')
                : toPlan
                  ? t('entry.app.planTitle')
                  : returning
                    ? t('entry.app.againTitle')
                    : fromIcon
                      ? t('entry.app.title')
                      : t('entry.open.title')
            }
            alt={0.66}
            linies={2}
          />
        </div>
        <p className="mt-6 max-w-[380px] text-lg font-semibold [text-wrap:pretty] [@media(max-height:620px)]:mt-4 [@media(max-height:620px)]:text-md">
          {inApp
            ? invited
              ? t('entry.inApp.ledeInvited')
              : known
                ? t('entry.inApp.ledeBack')
                : t('entry.inApp.ledeOpen')
            : invited
              ? t('entry.invited.lede')
              : known
                ? t('entry.app.lede')
                : t('entry.open.lede')}
        </p>
      </div>

      <div className="border-t-[3px] border-dashed border-brand px-[var(--ds-gutter)] pt-7 pb-[calc(var(--ds-safe-bottom)+24px)]">
        {/* A dalt de tot: Google refusa el login dins d'altres apps i en mòbils
            petits quedaria sota el plec. */}
        {inApp && <InAppBrowserNotice className="mb-7" />}

        {/* De tornada en una app instal·lada sense sessió: el viatge d'anada i tornada
            ha acabat en un altre lloc. Àmbar, mai el vermell de la marca. */}
        {stranded && <Notice className="mb-7">{t('entry.stranded')}</Notice>}

        {/* Codi dolent: es diu que ha fallat. El motiu no, perquè el servidor no el
            diu. */}
        {invite.status === 'invalid' && <Notice className="mb-7">{t('entry.invite.stale')}</Notice>}

        {/* El mateix bloc amb codi o sense, perquè un buit semblaria que no ha
            carregat. */}
        {/* A qui pot ser que ja sigui soci no se li diu que ve sense codi. */}
        {known ? null : (
          <dl className="flex flex-wrap items-end justify-between gap-x-6">
            <div className="min-w-0">
              <dt className="text-md font-semibold text-fg-muted">
                {t(invited ? 'entry.invite.label' : 'entry.open.noCodeLabel')}
              </dt>
              <dd
                className={`display mt-1 text-d-lg [overflow-wrap:anywhere] ${invited ? '' : 'text-fg-muted'}`}
              >
                {invited ? code : t('entry.open.noCodeValue')}
              </dd>
            </div>
            {invited && expiry === null ? null : (
              <dd
                className={`flex-none pb-1 text-right text-md font-bold ${invited ? 'text-warning' : 'text-fg-muted'}`}
              >
                {invited ? expiry : t('entry.open.noCodeAside')}
              </dd>
            )}
          </dl>
        )}

        {!inApp && (
          <div className={known ? '' : 'mt-6'}>
            <GoogleButton onClick={() => void google()} disabled={busy}>
              {busy ? t('entry.sending') : invited ? t('entry.invited.cta') : t('entry.open.cta')}
            </GoogleButton>
          </div>
        )}

        {phase.step === 'error' && (
          <p role="alert" className="mt-3 text-md font-bold text-error [text-wrap:pretty]">
            {t(phase.messageKey)}
          </p>
        )}

        {!inApp && (
          <p className="mt-6 text-sm text-fg-muted [text-wrap:pretty]">
            {invited
              ? t('entry.invited.reassurance')
              : known
                ? t('entry.app.reassurance')
                : t('entry.open.reassurance')}
          </p>
        )}

        {env.authEmailFallback && (
          <form
            className="mt-[26px] border-t border-border pt-[18px]"
            onSubmit={(e) => void sendEmail(e)}
            noValidate
          >
            <p className="text-sm text-fg-muted [text-wrap:pretty]">{t('entry.emailFallback')}</p>
            <div className="mt-3">
              <TextField
                id={emailId}
                label={t('entry.email.label')}
                type="email"
                inputMode="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                autoCapitalize="none"
                spellCheck={false}
                enterKeyHint="go"
                required
                placeholder={t('entry.email.placeholder')}
              />
            </div>
            <div className="mt-4">
              <Button type="submit" variant="secondary" disabled={busy}>
                {t('entry.emailCta')}
              </Button>
            </div>
          </form>
        )}

        {/* No és un enllaç: la invitació és als missatges de la persona. */}
        {invited ? (
          <p className="mt-[18px] text-md font-bold [text-wrap:pretty]">
            {t('entry.noInvite.question')}{' '}
            {env.whatsappUrl === null ? (
              t('entry.noInvite.link')
            ) : (
              <a
                href={env.whatsappUrl}
                target="_blank"
                rel="noreferrer noopener"
                className="text-brand-label underline-offset-2 hover:underline"
              >
                {t('entry.noInvite.link')}
              </a>
            )}
          </p>
        ) : (
          <p className="mt-[18px] text-md font-bold [text-wrap:pretty]">
            {t('entry.hasCode.question')}{' '}
            <span className="text-brand-label">
              {known ? t('entry.app.hasCodeHint') : t('entry.hasCode.hint')}
            </span>
          </p>
        )}

        {/* A la porta, que és on encara es pot dir que no. */}
        <LegalLinks className="mt-8" />
      </div>
    </main>
  )
}

interface SentPanelProps {
  readonly email: string
  readonly onBack: () => void
}

/** Correu: en app instal·lada va primer el codi, perquè l'enllaç obriria Safari. */
function SentPanel({ email, onBack }: SentPanelProps) {
  const { t } = useTranslation()
  const [token, setToken] = useState('')
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState(false)
  const codeId = useId()
  const standalone = isStandalone()

  async function verify(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    setFailed(false)

    const { error } = await supabase.auth.verifyOtp({ email, token: token.trim(), type: 'email' })

    setBusy(false)
    if (error) setFailed(true)
  }

  const codeForm = (
    <form onSubmit={(e) => void verify(e)} noValidate>
      <TextField
        id={codeId}
        label={t('entry.sent.codeLabel')}
        value={token}
        onChange={(e) => setToken(e.target.value.replace(/\D/g, '').slice(0, 6))}
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]*"
        enterKeyHint="go"
        placeholder="000000"
      />
      <div className="mt-4">
        <Button type="submit" disabled={busy || token.length < 6}>
          {busy ? t('entry.sent.verifying') : t('entry.sent.verify')}
        </Button>
      </div>
      {failed && (
        <p role="alert" className="mt-3 text-md font-bold text-error [text-wrap:pretty]">
          {t('entry.errors.badCode')}
        </p>
      )}
    </form>
  )

  return (
    <main className="flex min-h-dvh flex-col bg-app px-[var(--ds-gutter)] pt-[var(--ds-safe-top-min)] pb-[calc(var(--ds-safe-bottom)+24px)]">
      <div className="mt-auto">
        <h1 className="display text-d-lg">{t('entry.sent.title')}</h1>
        <p className="mt-4 text-lg text-fg-secondary [text-wrap:pretty]">
          {t('entry.sent.lede', { email })}
        </p>

        <div className="mt-[26px] flex flex-col gap-[14px]">
          {standalone ? (
            <>
              {codeForm}
              <p className="text-sm text-fg-muted [text-wrap:pretty]">
                {t('entry.sent.linkOpensSafari')}
              </p>
            </>
          ) : (
            <>
              <p className="text-lg text-fg-secondary [text-wrap:pretty]">{t('entry.sent.link')}</p>
              <p className="text-sm text-fg-muted [text-wrap:pretty]">{t('entry.sent.orCode')}</p>
              {codeForm}
            </>
          )}
        </div>

        <button
          type="button"
          onClick={onBack}
          className="mt-[18px] -ml-2 inline-flex min-h-[44px] cursor-pointer items-center border-0 bg-transparent px-2 text-md font-bold text-brand-label"
        >
          {t('entry.sent.back')}
        </button>
      </div>
    </main>
  )
}
