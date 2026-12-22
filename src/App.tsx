import { useQueryClient } from '@tanstack/react-query'
import { type ComponentProps, Suspense, lazy, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Navigate, Outlet, Route, Routes, useLocation } from 'react-router'

import { EntryScreen } from '@/features/entry/EntryScreen'
import { HomeScreen } from '@/features/home/HomeScreen'
import { adoptOrphans, dropOrphans } from '@/features/checkin/orphans'
import { useCheckinQueue } from '@/features/checkin/useCheckinQueue'
import { useScanDrain } from '@/features/door/useScanDrain'
import { useKeepPushFresh } from '@/features/event/useKeepPushFresh'
import { CapaDeVol } from '@/features/event/CapaDeVol'
import { RespostaPerduda } from '@/features/event/RespostaPerduda'
import { UserIdContext } from '@/features/session/context'
import { isJunta, useMyProfile } from '@/features/session/useMyProfile'
import { useBootSession } from '@/features/session/useBootSession'
import { forgetCachedTokens } from '@/features/qr/api'
import { useQrPrefetch } from '@/features/qr/useQrPrefetch'
import { GateWaiting } from '@/features/shell/Gate'
import { clearStartHint } from '@/features/shell/startHint'
import { useTitolDePagina } from '@/features/shell/useTitolDePagina'
import { RequireOnboarding } from '@/features/shell/RequireOnboarding'
import { TabLayout } from '@/features/shell/TabLayout'
import { useNitDeFesta } from '@/features/shell/useNitDeFesta'
import { clearOAuthMark } from '@/features/entry/useGoogleSignIn'
import { discardInvite, pendingInvite } from '@/features/entry/pendingInvite'
import { ReturnToLink } from '@/features/entry/ReturnToLink'
import { rememberSession } from '@/features/entry/hadSession'
import { forgetReturn } from '@/features/entry/returnTo'
import { oblidaLesPortes } from '@/features/junta/portesRecordades'
import { useForgetReturn } from '@/features/entry/useForgetReturn'
import { readInviteCode } from '@/features/entry/useInvite'
import { useRedeemFromLink } from '@/features/entry/useRedeemFromLink'
import { InstallScreen } from '@/features/install/InstallScreen'
import { Wordmark } from '@/ui/Logo/Logo'
import {
  SNOOZE_DONE_MS,
  SNOOZE_LATER_MS,
  onNativeInstallPrompt,
  shouldPromptInstall,
  snoozeInstall,
} from '@/features/install/installGate'
import { forgetOnUserChange } from '@/lib/forgetSession'
import { dropStale, setQueueOwner } from '@/lib/queue'
import { useStalled } from '@/lib/useAvailability'
import { useOnline } from '@/lib/useOnline'
import { useStorageSweep } from '@/lib/useStorageSweep'

/**
 * La zona de junta va a part perquè un soci no la baixi. Una importació per pantalla,
 * sense mòdul que les reexporti.
 */
const CheckinsScreen = lazy(() =>
  import('@/features/junta/CheckinsScreen').then((m) => ({ default: m.CheckinsScreen })),
)
const CloseMeetingScreen = lazy(() =>
  import('@/features/junta/CloseMeetingScreen').then((m) => ({ default: m.CloseMeetingScreen })),
)
const HoresEventScreen = lazy(() =>
  import('@/features/junta/HoresEventScreen').then((m) => ({ default: m.HoresEventScreen })),
)
const HoresScreen = lazy(() =>
  import('@/features/junta/HoresScreen').then((m) => ({ default: m.HoresScreen })),
)
const EventFormScreen = lazy(() =>
  import('@/features/junta/EventFormScreen').then((m) => ({ default: m.EventFormScreen })),
)
const AuditScreen = lazy(() =>
  import('@/features/junta/AuditScreen').then((m) => ({ default: m.AuditScreen })),
)
const GrausScreen = lazy(() =>
  import('@/features/junta/GrausScreen').then((m) => ({ default: m.GrausScreen })),
)
const DashboardScreen = lazy(() =>
  import('@/features/junta/DashboardScreen').then((m) => ({ default: m.DashboardScreen })),
)
const GimcanaFormScreen = lazy(() =>
  import('@/features/junta/GimcanaFormScreen').then((m) => ({ default: m.GimcanaFormScreen })),
)
const GimcanaTeamsScreen = lazy(() =>
  import('@/features/junta/GimcanaTeamsScreen').then((m) => ({ default: m.GimcanaTeamsScreen })),
)
const GimcanaValidateScreen = lazy(() =>
  import('@/features/junta/GimcanaValidateScreen').then((m) => ({
    default: m.GimcanaValidateScreen,
  })),
)
const PhotoReportsScreen = lazy(() =>
  import('@/features/junta/PhotoReportsScreen').then((m) => ({ default: m.PhotoReportsScreen })),
)
const IdeasReviewScreen = lazy(() =>
  import('@/features/junta/IdeasReviewScreen').then((m) => ({ default: m.IdeasReviewScreen })),
)
const MemberScreen = lazy(() =>
  import('@/features/junta/MemberScreen').then((m) => ({ default: m.MemberScreen })),
)
const AvisPendentFormScreen = lazy(() =>
  import('@/features/junta/AvisPendentFormScreen').then((m) => ({
    default: m.AvisPendentFormScreen,
  })),
)
const MembersScreen = lazy(() =>
  import('@/features/junta/MembersScreen').then((m) => ({ default: m.MembersScreen })),
)
const PeriodsScreen = lazy(() =>
  import('@/features/junta/PeriodsScreen').then((m) => ({ default: m.PeriodsScreen })),
)
const RolesScreen = lazy(() =>
  import('@/features/junta/RolesScreen').then((m) => ({ default: m.RolesScreen })),
)
const ScaleScreen = lazy(() =>
  import('@/features/junta/ScaleScreen').then((m) => ({ default: m.ScaleScreen })),
)
const ManualScreen = lazy(() =>
  import('@/features/door/ManualScreen').then((m) => ({ default: m.ManualScreen })),
)
const PointsScreen = lazy(() =>
  import('@/features/door/PointsScreen').then((m) => ({ default: m.PointsScreen })),
)
const ScannerScreen = lazy(() =>
  import('@/features/door/ScannerScreen').then((m) => ({ default: m.ScannerScreen })),
)
const InvitesScreen = lazy(() =>
  import('@/features/junta/InvitesScreen').then((m) => ({ default: m.InvitesScreen })),
)
const PaymentsScreen = lazy(() =>
  import('@/features/junta/PaymentsScreen').then((m) => ({ default: m.PaymentsScreen })),
)
const ViatgersScreen = lazy(() =>
  import('@/features/junta/ViatgersScreen').then((m) => ({ default: m.ViatgersScreen })),
)
const loadJuntaHome = () => import('@/features/junta/JuntaHome')
const JuntaHome = lazy(() => loadJuntaHome().then((m) => ({ default: m.JuntaHome })))
// El marc i el rebedor es demanen alhora per no fer dues voltes de xarxa en entrar a
// `/junta`.
const JuntaLayout = lazy(() => {
  loadJuntaHome().catch(() => undefined)
  return import('@/features/shell/JuntaLayout').then((m) => ({ default: m.JuntaLayout }))
})

/**
 * Pantalles de soci a demanda. L'Inici, l'entrada i la instal·lació van al paquet
 * principal: diferir-les empitjora l'LCP.
 */
const EventScreen = lazy(() =>
  import('@/features/event/EventScreen').then((m) => ({ default: m.EventScreen })),
)
const InsideScreen = lazy(() =>
  import('@/features/event/InsideScreen').then((m) => ({ default: m.InsideScreen })),
)
const DiptychScreen = lazy(() =>
  import('@/features/photos/DiptychScreen').then((m) => ({ default: m.DiptychScreen })),
)
const DoorPhotoScreen = lazy(() =>
  import('@/features/photos/DoorPhotoScreen').then((m) => ({ default: m.DoorPhotoScreen })),
)
const IdeasScreen = lazy(() =>
  import('@/features/proposals/IdeasScreen').then((m) => ({ default: m.IdeasScreen })),
)
const NewIdeaScreen = lazy(() =>
  import('@/features/proposals/NewIdeaScreen').then((m) => ({ default: m.NewIdeaScreen })),
)
const MyRideScreen = lazy(() =>
  import('@/features/rides/MyRideScreen').then((m) => ({ default: m.MyRideScreen })),
)
const OfferRideScreen = lazy(() =>
  import('@/features/rides/OfferRideScreen').then((m) => ({ default: m.OfferRideScreen })),
)
const RidesScreen = lazy(() =>
  import('@/features/rides/RidesScreen').then((m) => ({ default: m.RidesScreen })),
)
const SociScreen = lazy(() =>
  import('@/features/member/SociScreen').then((m) => ({ default: m.SociScreen })),
)
const RankingScreen = lazy(() =>
  import('@/features/ranking/RankingScreen').then((m) => ({ default: m.RankingScreen })),
)
const OnboardingScreen = lazy(() =>
  import('@/features/onboarding/OnboardingScreen').then((m) => ({ default: m.OnboardingScreen })),
)
const BadgesScreen = lazy(() =>
  import('@/features/badges/BadgesScreen').then((m) => ({ default: m.BadgesScreen })),
)
const GalleryScreen = lazy(() =>
  import('@/features/gallery/GalleryScreen').then((m) => ({ default: m.GalleryScreen })),
)
const ViatgerScreen = lazy(() =>
  import('@/features/event/ViatgerScreen').then((m) => ({ default: m.ViatgerScreen })),
)
const ProvesScreen = lazy(() =>
  import('@/features/gimcana/ProvesScreen').then((m) => ({ default: m.ProvesScreen })),
)
const ScoreboardScreen = lazy(() =>
  import('@/features/gimcana/ScoreboardScreen').then((m) => ({ default: m.ScoreboardScreen })),
)
const SubmitScreen = lazy(() =>
  import('@/features/gimcana/SubmitScreen').then((m) => ({ default: m.SubmitScreen })),
)
const EditProfileScreen = lazy(() =>
  import('@/features/profile/EditProfileScreen').then((m) => ({ default: m.EditProfileScreen })),
)
const ProfileScreen = lazy(() =>
  import('@/features/profile/ProfileScreen').then((m) => ({ default: m.ProfileScreen })),
)
const QrScreen = lazy(() => import('@/features/qr/QrScreen').then((m) => ({ default: m.QrScreen })))
const PrivacyScreen = lazy(() =>
  import('@/features/legal/PrivacyScreen').then((m) => ({ default: m.PrivacyScreen })),
)
const TermsScreen = lazy(() =>
  import('@/features/legal/TermsScreen').then((m) => ({ default: m.TermsScreen })),
)

/**
 * A demanda perquè arrossega el generador de QR. És a la precache, així que sense xarxa
 * també surt.
 */
const SessionGateScreen = lazy(() =>
  import('@/features/shell/SessionGate').then((m) => ({ default: m.SessionGate })),
)

function SessionGate(props: ComponentProps<typeof SessionGateScreen>) {
  return (
    <Suspense fallback={<GateWaiting />}>
      <SessionGateScreen {...props} />
    </Suspense>
  )
}

/** Les dues rutes que es llegeixen sense sessió. */
export const PRIVACY_PATH = '/privadesa'
export const TERMS_PATH = '/condicions'

/** Vegeu la porta de la sessió, a `App`. */
const OFFLINE_GRACE_MS = 500

/**
 * Un component i no una crida dins d'`App`, que té retorns anticipats i trencaria
 * l'ordre dels hooks.
 */
function DrainCheckins() {
  useCheckinQueue()
  useScanDrain(isJunta(useMyProfile().data))
  return null
}

function SweepStorage({ userId }: { readonly userId: string }) {
  useStorageSweep(userId)
  useEffect(() => {
    void adoptOrphans(userId).then(() => dropStale())
  }, [userId])
  return null
}

/** El mateix per al QR: es desa en entrar, i no el dia que es busca a la porta. */
function PrefetchQr() {
  useQrPrefetch()
  return null
}

/** L'app es fa fosca mentre dura la festa. */
function NitDeFesta() {
  useNitDeFesta()
  return null
}

function KeepPushFresh() {
  useKeepPushFresh()
  return null
}

/**
 * Sense camí propi, perquè mentre arriba el tros es substitueixi la pantalla i no la
 * barra.
 */
function ScreenOutlet() {
  return (
    <Suspense fallback={<GateWaiting />}>
      <Outlet />
    </Suspense>
  )
}

/**
 * Qui ha triat castellà o anglès suspèn fins que arriba l'idioma. Sense text, que
 * sortiria en català.
 */
export default function App() {
  return (
    <Suspense
      fallback={
        <main aria-busy="true" className="flex min-h-dvh items-center justify-center bg-app">
          <Wordmark size={56} className="animate-pulse" />
        </main>
      }
    >
      <Gates />
    </Suspense>
  )
}

/**
 * A iOS l'app instal·lada té un magatzem propi, així que s'instal·la abans d'entrar.
 * Amb codi d'invitació, primer es bescanvia: instal·lant abans, el codi es perdria.
 */
function Gates() {
  const { t } = useTranslation()
  useTitolDePagina()
  const client = useQueryClient()
  const lastUser = useRef<string | null>(null)
  const signedIn = useRef(false)
  const { phase, session } = useBootSession({
    onRead: (read) => {
      lastUser.current = read?.user.id ?? null
      signedIn.current = read !== null
      setQueueOwner(lastUser.current)
    },
    onChange: (event, next) => {
      // Aquí i no al botó, perquè la sessió també es tanca sola. Només si el codi ja
      // s'havia fet servir: en arrencar amb una sessió caducada no s'ha d'esborrar
      // `?codi=`.
      if (event === 'SIGNED_OUT' && (signedIn.current || pendingInvite() !== null)) {
        discardInvite()
        forgetReturn()
      }
      // Portes, QR i pista d'arrencada són del compte que surt. Sense xarxa supabase-js
      // no tanca la sessió, així que es conserven.
      if (event === 'SIGNED_OUT') {
        oblidaLesPortes()
        void dropOrphans()
        forgetCachedTokens()
        clearStartHint()
      }
      signedIn.current = next !== null
      if (next !== null) rememberSession()
      setQueueOwner(next?.user.id ?? null)
      // Abans de pintar res amb la sessió nova: qui entra no ha de veure ni un
      // instant el que tenia a la cau qui marxa.
      lastUser.current = forgetOnUserChange(client, lastUser.current, next?.user.id ?? null)
    },
  })
  const stalled = useStalled(phase === 'waiting')
  const online = useOnline()
  const offlineSettled = useStalled(phase === 'waiting' && !online, 0, OFFLINE_GRACE_MS)
  const { pathname } = useLocation()
  // Llegit en muntar, abans que el bescanvi l'esborri de la barra d'adreces. A
  // partir d'aquí ja hi ha sessió, i la pantalla d'instal·lació no torna.
  const [invited] = useState(() => readInviteCode() !== null)
  const [promptInstall, setPromptInstall] = useState(() =>
    shouldPromptInstall(Date.now(), { invited }),
  )

  // A Android el `beforeinstallprompt` sol arribar després del muntatge, i
  // aquest estat es llegeix un sol cop: sense tornar-hi, la pantalla no
  // sortiria mai on hi ha diàleg natiu.
  useEffect(() => {
    return onNativeInstallPrompt(() => {
      setPromptInstall(shouldPromptInstall(Date.now(), { invited }))
    })
  }, [invited])

  useRedeemFromLink(session?.user.id ?? null)

  useEffect(() => {
    // El viatge d'anada i tornada ha tornat aquí, així que el marcador abandonat ja ha
    // fet la seva feina.
    if (session) clearOAuthMark()
  }, [session])

  useForgetReturn(session?.user.id ?? null)

  // Recarregar i no tornar a cridar `getSession()`: supabase-js enganxa la crida nova a
  // la renovació penjada.
  const reload = (): void => {
    window.location.reload()
  }

  // Sense xarxa supabase-js triga ~25 s a rendir-se. Mig segon d'espera perquè en mode
  // avió amb sessió vàlida no parpellegi l'error.
  if (phase === 'waiting') {
    if (offlineSettled) {
      return <SessionGate message={t('errors.sessionUnreachable')} onRetry={reload} />
    }
    return stalled ? (
      <SessionGate message={t('errors.stalled')} onRetry={reload} />
    ) : (
      <GateWaiting />
    )
  }

  // Les pantalles legals es llegeixen sense sessió: van abans dels porters
  // d'instal·lació i de sessió.
  if (pathname === PRIVACY_PATH || pathname === TERMS_PATH) {
    return (
      <Suspense fallback={<GateWaiting />}>
        {pathname === PRIVACY_PATH ? <PrivacyScreen /> : <TermsScreen />}
      </Suspense>
    )
  }

  // Sessió desada que no s'ha pogut renovar. «Sense connexió» només si el navegador ho
  // diu: un 502 del servidor també és reintentable.
  if (!session && phase === 'unreachable') {
    return (
      <SessionGate
        message={t(online ? 'errors.network' : 'errors.sessionUnreachable')}
        onRetry={reload}
      />
    )
  }

  if (promptInstall && !session) {
    return (
      <InstallScreen
        onDone={() => {
          snoozeInstall(SNOOZE_DONE_MS)
          setPromptInstall(false)
        }}
        onLater={() => {
          snoozeInstall(SNOOZE_LATER_MS)
          setPromptInstall(false)
        }}
      />
    )
  }

  if (!session) return <EntryScreen />

  return (
    // Amb `key`: si la sessió canvia de persona sense passar per la porta, el que hi
    // havia a mig escriure no es pot desar al compte de qui acaba d'entrar.
    <UserIdContext key={session.user.id} value={session.user.id}>
      {/* A l'arrel i no a cap pantalla: es fitxa a la porta i tot seguit es
          guarda el mòbil, o sigui que la pantalla on es va prémer el botó no
          es torna a obrir. */}
      <DrainCheckins />
      <SweepStorage userId={session.user.id} />
      <PrefetchQr />
      <KeepPushFresh />
      <NitDeFesta />
      {/* Abans de les rutes: en tornar a la paret ha de saber si hi ha un
          cartell a l'aire abans que la pantalla decideixi com entra. */}
      <CapaDeVol />
      <RespostaPerduda />
      <Routes>
        {/* Fora de les rutes perquè el cartell que vola es munti abans que la
            pantalla decideixi com entra. */}
        <Route element={<ScreenOutlet />}>
          <Route path="/primer-cop" element={<OnboardingScreen />} />
        </Route>

        <Route element={<RequireOnboarding />}>
          <Route element={<TabLayout />}>
            <Route
              path="/"
              element={
                <>
                  <ReturnToLink />
                  <HomeScreen />
                </>
              }
            />
            <Route element={<ScreenOutlet />}>
              <Route path="/ranquing" element={<RankingScreen />} />
              <Route path="/qr" element={<QrScreen />} />
              <Route path="/idees" element={<IdeasScreen />} />
              <Route path="/idees/nova" element={<NewIdeaScreen />} />
              <Route path="/perfil" element={<ProfileScreen />} />
              <Route path="/perfil/insignies" element={<BadgesScreen />} />
              <Route path="/perfil/editar" element={<EditProfileScreen />} />
              <Route path="/esdeveniment/:id" element={<EventScreen />} />
              <Route path="/esdeveniment/:eventId/dins" element={<InsideScreen />} />
              <Route path="/esdeveniment/:id/fotos" element={<GalleryScreen />} />
              <Route path="/esdeveniment/:id/viatger" element={<ViatgerScreen />} />
              <Route path="/esdeveniment/:id/gimcana" element={<ProvesScreen />} />
              <Route path="/esdeveniment/:id/gimcana/marcador" element={<ScoreboardScreen />} />
              <Route path="/esdeveniment/:id/gimcana/:provaId" element={<SubmitScreen />} />
              <Route path="/perfil/nits" element={<DiptychScreen />} />
              <Route path="/perfil/nits/:eventId" element={<DiptychScreen />} />
              <Route path="/esdeveniment/:eventId/cotxes" element={<RidesScreen />} />
              <Route path="/esdeveniment/:eventId/cotxes/nou" element={<OfferRideScreen />} />
              <Route path="/esdeveniment/:eventId/cotxes/:rideId" element={<MyRideScreen />} />
            </Route>
          </Route>

          <Route element={<ScreenOutlet />}>
            {/* La càmera va fora de la barra de pestanyes, com l'escàner: una barra
                sobre el botó de disparar és un toc fallit esperant a passar. */}
            <Route path="/perfil/nits/:eventId/camera" element={<DoorPhotoScreen />} />

            {/* El perfil d'un altre soci, també fora de la barra: s'hi entra des
                d'una cara en una llista i se'n torna a sortir per on s'ha
                entrat, que és el que la fletxa de la capçalera sap fer i una
                pestanya marcada no. */}
            <Route path="/soci/:id" element={<SociScreen />} />
          </Route>

          {/* Aquí no hi ha barra de pestanyes: són llocs on entres i dels quals tornes,
              i cadascun dibuixa la seva manera de sortir. */}
          <Route
            path="/junta"
            element={
              <Suspense
                fallback={
                  <main className="flex min-h-dvh items-center justify-center bg-app">
                    <p className="text-fg-muted">{t('state.loading')}</p>
                  </main>
                }
              >
                <JuntaLayout />
              </Suspense>
            }
          >
            <Route index element={<JuntaHome />} />
            <Route path="invitacions" element={<InvitesScreen />} />
            <Route path="esdeveniment/:id" element={<EventFormScreen />} />
            <Route path="esdeveniment/:id/fitxatges" element={<CheckinsScreen />} />
            <Route path="esdeveniment/:id/hores" element={<HoresEventScreen />} />
            <Route path="esdeveniment/:id/viatgers" element={<ViatgersScreen />} />
            <Route path="hores" element={<HoresScreen />} />
            <Route path="idees" element={<IdeasReviewScreen />} />
            <Route path="socis" element={<MembersScreen />} />
            <Route path="socis/:id" element={<MemberScreen />} />
            <Route path="pendents/nou" element={<AvisPendentFormScreen />} />
            <Route path="rols" element={<RolesScreen />} />
            <Route path="reunio/:id/tanca" element={<CloseMeetingScreen />} />
            <Route path="registre" element={<AuditScreen />} />
            <Route path="periodes" element={<PeriodsScreen />} />
            <Route path="barem" element={<ScaleScreen />} />
            <Route path="graus" element={<GrausScreen />} />
            <Route path="fotos" element={<PhotoReportsScreen />} />
            <Route path="tauler" element={<DashboardScreen />} />
            <Route path="esdeveniment/:id/gimcana" element={<GimcanaFormScreen />} />
            <Route path="esdeveniment/:id/gimcana/equips" element={<GimcanaTeamsScreen />} />
            <Route path="gimcana/:eventId" element={<GimcanaValidateScreen />} />
            <Route path="pagaments" element={<PaymentsScreen />} />
            <Route path="pagaments/:eventId" element={<PaymentsScreen />} />
            <Route path="escaner/:eventId" element={<ScannerScreen />} />
            <Route path="alta/:eventId" element={<ManualScreen />} />
            <Route path="punts/:eventId" element={<PointsScreen />} />
          </Route>
        </Route>

        {/* Un camí que encara no existeix, o que ha quedat d'un enllaç compartit
            a una pantalla que no s'ha publicat. Inici, en lloc d'un 404 que
            ningú no ha dissenyat. */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </UserIdContext>
  )
}
