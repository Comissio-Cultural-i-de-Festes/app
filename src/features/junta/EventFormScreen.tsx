import { eventTitle } from '@/features/event/title'
import { useAskBeforeLeaving } from '@/features/event/useAskBeforeLeaving'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router'

import { eventKeys, fetchEvent } from '@/features/event/api'
import { decide, fetchProposals, proposalKeys } from '@/features/proposals/api'
import { APP_TIME_ZONE, formatDateTime } from '@/i18n/format'
import { toLocale } from '@/i18n/locales'
import type { Abast, EventType } from '@/lib/model'
import { DbError } from '@/lib/db'
import { errorKey } from '@/lib/errors'
import type { EventRow } from '@/lib/schema'
import { Confirm } from '@/ui/Confirm/Confirm'
import { invalidateData } from '@/lib/signedQuery'
import { uploadCover } from '@/lib/storage'
import { useCovers } from '@/ui/Cover/useCovers'
import { Skeleton, SkeletonBar } from '@/ui/Skeleton/Skeleton'

import { AvisaElGrup } from './AvisaElGrup'
import { EinesBlock } from './EinesBlock'
import { EventPreview, type PreviewData } from './EventPreview'
import { DEFAULT_RADIUS, GeoAvancat, GeoPicker } from './GeoPicker'
import { HoresStrip } from './HoresStrip'
import { Notice } from '@/ui/Notice/Notice'
import { useBack } from '@/lib/useBack'

import { DemanaViatgerBlock } from './DemanaViatgerBlock'
import { fetchDemanaViatger, viatgerKeys } from '@/features/event/viatgerApi'
import { diuEnTornar } from './dit'
import { Field, INPUT, INPUT_BOX } from './formBits'
import { JuntaHeader } from './JuntaHeader'
import {
  deleteEvent,
  dropOldCovers,
  fetchCheckedIn,
  type EventDraft,
  eventFormKeys,
  fetchGeo,
  fetchMemberCount,
  fetchPointValues,
  fetchSignedUp,
  fetchTemplates,
  fromLocalInput,
  type Geo,
  movedEnd,
  retypedEnd,
  saveEvent,
  saveGeo,
  setPublished,
  toLocalInput,
} from './eventFormApi'
import { Button, ButtonLink } from '@/ui/Button/Button'

/** «Guarda i plega» deixa un esborrany (`published` fals) i l'altre botó publica. */

const GUTTER = 'px-[var(--ds-gutter)]'
const TYPES: readonly EventType[] = ['fiesta', 'casa_rural', 'actividad', 'reunio']
const ABASTS: readonly Abast[] = ['junta', 'comi']

/** Perquè la pantalla pugui dir quin dels dos passos ha fallat. */
class CoverFailed extends Error {
  constructor(cause: unknown) {
    super('cover upload failed', { cause })
    this.name = 'CoverFailed'
  }
}

/** Amb `key` per id: sense, les edicions d'un esdeveniment passarien al següent. */
export function EventFormScreen() {
  const { id } = useParams()
  return <EventForm key={id ?? 'nou'} />
}

function EventForm() {
  const { t, i18n } = useTranslation()
  const locale = toLocale(i18n.resolvedLanguage)
  const { back, replace } = useBack('/junta')
  const errors = useId()
  const client = useQueryClient()
  const { id } = useParams()
  const editing = id !== undefined && id !== 'nou'

  const existing = useQuery({
    queryKey: eventKeys.one(id ?? ''),
    queryFn: () => fetchEvent(id ?? ''),
    enabled: editing,
  })
  const [search] = useSearchParams()
  const navigate = useNavigate()
  // D'on es copia un pla nou: de l'adreça o de la llista de sobre els camps.
  const copia = editing ? null : search.get('copia')
  const [source, setSource] = useState(copia)
  const copied = useQuery({
    queryKey: eventKeys.one(copia ?? ''),
    queryFn: () => fetchEvent(copia ?? ''),
    enabled: copia !== null,
  })
  const meetings = search.get('tipus') === 'reunio'
  // La idea de la qual surt el pla: se n'agafa el text i, en desar, s'accepta.
  const ideaId = editing ? null : search.get('idea')
  const ideas = useQuery({
    queryKey: proposalKeys.list(),
    queryFn: fetchProposals,
    enabled: ideaId !== null,
  })
  const idea = ideas.data?.find((p) => p.id === ideaId && p.estat === 'oberta')
  const templates = useQuery({
    queryKey: eventFormKeys.templates(meetings),
    queryFn: () => fetchTemplates(meetings),
    enabled: !editing,
  })
  const points = useQuery({
    queryKey: eventFormKeys.pointValues(),
    queryFn: fetchPointValues,
  })

  // Les edicions van en una capa sobre la fila, sense efecte que pugui sobreescriure el que
  // s'escriu.
  const [previewing, setPreviewing] = useState(false)
  // El que s'havia escrit en un pla acabat quan s'ha triat «Repeteix-la».
  const escrit = (useLocation().state as { readonly form?: FormState } | null)?.form
  const [edits, setEdits] = useState<FormState | null>(editing ? null : (escrit ?? null))
  // «Convoca una reunió» arriba amb `?tipus=reunio`.
  const wanted = search.get('tipus')
  const blank = () => {
    if (copied.data != null) return templateFrom(copied.data, null)
    if (idea !== undefined) {
      return { ...emptyForm(), titulo: idea.titol, descripcion: idea.descripcio ?? '' }
    }
    return wanted === 'reunio' ? { ...emptyForm(), tipo: 'reunio' as EventType } : emptyForm()
  }
  const form = edits ?? (existing.data == null ? blank() : formFrom(existing.data))
  const setForm = setEdits
  // En una reunió hi ha camps que no surten; l'estat es conserva per si es torna a canviar.
  const isMeeting = form.tipo === 'reunio'
  const juntaOnly = isMeeting && form.abast === 'junta'

  // L'URL de l'objecte es crea al handler, no al render.
  const [cover, setCover] = useState<{ readonly file: File; readonly url: string } | null>(null)
  useEffect(() => () => {
    if (cover !== null) URL.revokeObjectURL(cover.url)
  })

  // El punt del mapa viu en una altra taula i té la seva RPC.
  const geoFrom = editing ? (id ?? null) : source
  const savedGeo = useQuery({
    queryKey: eventFormKeys.geo(geoFrom ?? ''),
    queryFn: () => fetchGeo(geoFrom ?? ''),
    enabled: geoFrom !== null,
  })
  const [geoEdits, setGeoEdits] = useState<{ readonly value: Geo | null } | null>(null)
  // El punt d'un pla copiat només val mentre el lloc escrit és el d'aquell pla.
  const altreLloc = !editing && form.ubicacion.trim() !== form.lloc.trim()
  const geo = geoEdits !== null ? geoEdits.value : altreLloc ? null : (savedGeo.data ?? null)

  // Preguntes obertes abans de perdre el que s'ha escrit o de publicar al passat.
  const dirty = edits !== null || cover !== null || geoEdits !== null
  const leave = useAskBeforeLeaving(dirty)
  const [copying, setCopying] = useState<EventRow | null>(null)
  const [ask, setAsk] = useState<Ask | null>(null)
  const [checking, setChecking] = useState(false)
  const [now] = useState(() => Date.now())
  const [requestId] = useState(() => crypto.randomUUID())

  const [more, setMore] = useState<boolean | null>(null)
  const traveller = useQuery({
    queryKey: viatgerKeys.demana(id ?? ''),
    queryFn: () => fetchDemanaViatger(id ?? ''),
    enabled: editing,
  })

  const covers = useCovers([form.cover_url])
  const coverPreview = cover?.url ?? covers.data?.get(form.cover_url ?? '') ?? null

  const save = useMutation({
    mutationFn: async (publish: boolean) => {
      let coverPath = form.cover_url
      // L'id es queda al formulari així que la fila existeix: si després falla
      // la portada o el mapa, el segon intent l'actualitza.
      const desa = async (draft: EventDraft) => {
        const saved = await saveEvent(draft, requestId)
        setEdits((prev) => ({ ...(prev ?? form), id: saved }))
        return saved
      }

      let eventId: string
      if (cover !== null) {
        // La portada es puja sota l'id de l'esdeveniment, que ha d'existir primer.
        eventId = await desa(draftFrom(form, publish, coverPath))
        try {
          coverPath = await uploadCover(cover.file, eventId)
        } catch (cause) {
          // L'esdeveniment ja és desat: només ha fallat la portada.
          throw new CoverFailed(cause)
        }
        eventId = await desa(
          draftFrom({ ...form, id: eventId, cover_url: coverPath }, publish, coverPath),
        )
        dropOldCovers(eventId, coverPath)
      } else {
        eventId = await desa(draftFrom(form, publish, coverPath))
      }

      // Després de desar, que és quan hi ha id. Només si s'ha tocat (un mapa encara carregant
      // n'esborraria el punt) o si és d'un pla copiat.
      if (geoEdits !== null) await saveGeo(eventId, geoEdits.value)
      else if (!editing && geo !== null) await saveGeo(eventId, geo)

      // El pla ja hi és: si acceptar la idea falla, es diu i la idea queda oberta.
      // Acceptar-la dona els punts i la publica com a feta, o sigui que un esborrany no ho fa.
      let ideaProblem: 'fallada' | 'decidida' | 'esborrany' | null =
        ideaId === null ? null : 'esborrany'
      if (ideaId !== null && publish && !juntaOnly) {
        ideaProblem = null
        try {
          const result = await decide(ideaId, true, '', eventId)
          if (result === 'ja_decidida') ideaProblem = 'decidida'
        } catch {
          ideaProblem = 'fallada'
        }
      }
      return { eventId, ideaProblem }
    },
    onSuccess: async ({ eventId, ideaProblem }, publishing) => {
      const titol = form.titulo.trim()
      const said =
        publishing && existing.data?.published !== true
          ? t('junta.form.saidPublished', { titol })
          : t('junta.form.saidSaved', { titol })
      diuEnTornar({
        text:
          ideaProblem === null
            ? said
            : `${said}. ${t(
                {
                  fallada: 'junta.form.ideaStillOpen',
                  decidida: 'ideas.alreadyDecided',
                  esborrany: 'junta.form.ideaLater',
                }[ideaProblem],
              )}`,
        to: publishing ? `/esdeveniment/${eventId}` : `/junta/esdeveniment/${eventId}`,
      })
      await invalidateData(client)
      // Des d'una còpia, enrere és el pla vell i no la portada.
      // I des d'una idea, la llista d'idees.
      if (copia === null && ideaId === null) back()
      else replace()
    },
  })

  // Cadenes `datetime-local` de la mateixa zona: es comparen com a text.
  const endsBad = form.ends_at !== '' && form.starts_at !== '' && form.ends_at <= form.starts_at

  const revealBad =
    !isMeeting && form.tapat && form.starts_at !== '' && form.reveal_at >= form.starts_at
  const revealMissing = !isMeeting && form.tapat && form.reveal_at === ''

  // Sense hora de final la RPC refusa la memòria (migració 67).
  const endsMissing = form.ends_at === ''

  // Un zero a places o un preu negatiu es convertien en «sense límit» i «gratis».
  const placesBad = !isMeeting && form.plazas !== '' && !/^0*[1-9]\d*$/.test(form.plazas.trim())
  const priceBad = !isMeeting && form.preu !== '' && !(Number(form.preu) >= 0)
  const pointsBad =
    !(isMeeting && form.abast === 'junta') && form.puntos !== '' && !(Number(form.puntos) >= 0)

  const defaultPoints =
    points.data?.find((v) => v.mena === 'tipus_esdeveniment' && v.clau === form.tipo)?.punts ?? null

  // «Més opcions» surt oberta si a dins hi ha res que no sigui el de sèrie.
  const house = form.tipo === 'casa_rural'
  const changed =
    (form.puntos !== '' && defaultPoints !== null && Number(form.puntos) !== defaultPoints) ||
    (!isMeeting &&
      ((geo !== null && geo.radi_m !== DEFAULT_RADIUS) ||
        form.cal_confirmacio !== house ||
        form.te_cotxes !== house ||
        form.transport_info.trim() !== '' ||
        form.tapat ||
        (!house && traveller.data === true)))
  const showMore = pointsBad || revealBad || revealMissing || (more ?? changed)

  const missing = [
    form.titulo.trim() === '' ? t('junta.form.missingName') : null,
    form.starts_at === '' ? t('junta.form.missingStart') : null,
    endsMissing ? t('junta.form.missingEnd') : null,
    revealMissing ? t('junta.form.missingReveal') : null,
  ].filter((part): part is string => part !== null)

  const copyingGeo = !editing && source !== null && savedGeo.isPending
  const copyingFailed = !editing && source !== null && savedGeo.isError
  const ready =
    !copyingGeo &&
    missing.length === 0 &&
    !endsBad &&
    !revealBad &&
    !placesBad &&
    !priceBad &&
    !pointsBad

  const invalid = (bad: boolean, name: string) =>
    bad ? { 'aria-invalid': true, 'aria-describedby': `${errors}-${name}` } : {}
  const warning = (name: string, text: string) => (
    <p id={`${errors}-${name}`} role="alert" className="mt-3 text-sm font-semibold text-warning">
      {text}
    </p>
  )

  // Si el compte no es pot llegir, s'avisa igualment sense número.
  const signedUp = () =>
    client
      .fetchQuery({
        queryKey: eventFormKeys.signedUp(id ?? ''),
        queryFn: () => fetchSignedUp(id ?? ''),
      })
      .catch(() => null)

  const submit = async (publishing: boolean) => {
    const starts = Date.parse(fromLocalInput(form.starts_at, APP_TIME_ZONE) ?? '')
    const before = existing.data
    const saved = before == null ? '' : formFrom(before).starts_at

    if (before != null && form.starts_at !== saved) {
      // Posar data nova a un pla acabat en mou la gent, els punts i les fotos.
      if (hasEnded(before) && starts > Date.now()) {
        setChecking(true)
        const count = await client
          .fetchQuery({
            queryKey: eventFormKeys.checkedIn(before.id),
            queryFn: () => fetchCheckedIn(before.id),
          })
          .catch(() => null)
        setChecking(false)
        if (count !== 0) {
          setAsk({ kind: 'move', count, at: form.starts_at, publishing })
          return
        }
      }

      // Corregir la data d'un pla que ja ha passat no s'ha d'avisar a ningú.
      if (Date.parse(before.starts_at) > Date.now() || starts > Date.now()) {
        setChecking(true)
        const count = await signedUp()
        setChecking(false)
        if (count !== 0) {
          setAsk({ kind: 'notice', count, at: form.starts_at, publishing })
          return
        }
      }
    }

    const changes = form.starts_at !== saved || before?.published !== true
    if (publishing && starts < Date.now() && changes) {
      setAsk({ kind: 'past', at: form.starts_at, publishing })
    } else save.mutate(publishing)
  }
  // Una pregunta val per a la data amb què s'ha fet.
  const open = ask?.at === form.starts_at ? ask : null
  const showTemplates =
    !editing && copia === null && ideaId === null && (templates.data?.length ?? 0) > 0
  // Sense plantilles, els camps ocupen les dues files.
  const fieldsPlacement = showTemplates
    ? 'lg:col-start-1 lg:row-start-2'
    : 'lg:col-start-1 lg:row-start-1 lg:row-span-2'

  // Sobre una cosa ja publicada no s'ofereix «guarda i plega»: un toc la trauria de l'Inici.
  const live = editing && existing.data?.published === true
  // Un id sense fila no pot caure en un formulari buit: en desar crearia un segon
  // esdeveniment.
  const origin = copia !== null ? copied : ideaId !== null ? ideas : null
  const loading = editing ? existing : edits === null ? origin : null
  if (loading?.isPending) return <FormSkeleton />
  if (loading !== null && (loading.isError || loading.data == null)) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-6 bg-app px-[var(--ds-gutter)]">
        <p role="alert" className="text-center text-lg font-bold text-error [text-wrap:pretty]">
          {loading.isError ? t(errorKey(loading.error)) : t('errors.notFound')}
        </p>
        <button
          type="button"
          onClick={() => void loading.refetch()}
          className="min-h-[44px] px-4 text-lg font-bold text-fg underline underline-offset-2"
        >
          {t('actions.retry')}
        </button>
      </main>
    )
  }

  const copyFrom = (e: EventRow) => {
    setForm(templateFrom(e, form.id))
    setSource(e.id)
    setGeoEdits(null)
  }

  const previewButton = (
    <button
      type="button"
      onClick={() => {
        setPreviewing(true)
      }}
      className="min-h-[44px] flex-none px-2 text-lg font-bold text-fg underline underline-offset-2"
    >
      {t('junta.form.preview')}
    </button>
  )

  return (
    <main className="min-h-dvh bg-app pb-[calc(var(--ds-safe-bottom)+24px)]">
      {!leave.asking ? null : (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t-2 border-fg bg-app px-[var(--ds-gutter)] pt-7 pb-[calc(var(--ds-safe-bottom)+24px)]">
          <Confirm
            cta={t('junta.form.leaveCta')}
            cancel={t('junta.form.keepEditing')}
            onConfirm={leave.go}
            onCancel={leave.stay}
          >
            <p role="alert" className="text-md font-bold [text-wrap:pretty]">
              {t('junta.form.leaveSure')}
            </p>
          </Confirm>
        </div>
      )}
      {previewing ? (
        <EventPreview
          data={previewFrom(form, coverPreview, defaultPoints)}
          onClose={() => {
            setPreviewing(false)
          }}
        />
      ) : null}

      <JuntaHeader
        viaHistory
        to="/junta"
        className="lg:hidden"
        label={t('junta.form.leaveIt')}
        aside={previewButton}
        title={editing ? t('junta.form.editTitle') : t('junta.form.newTitle')}
      />

      <div className="hidden items-center justify-between gap-6 border-b border-surface-5 px-14 py-7 lg:flex">
        <h1 className="display min-w-0 text-d-md [overflow-wrap:anywhere] [text-wrap:balance]">
          {editing
            ? form.titulo === ''
              ? t('junta.form.editTitle')
              : form.titulo
            : t('junta.form.newTitle')}
        </h1>
        {previewButton}
      </div>

      {editing && existing.data !== null && existing.data !== undefined ? (
        <PublishedStrip
          eventId={existing.data.id}
          published={existing.data.published}
          startsAt={existing.data.starts_at}
          juntaOnly={existing.data.tipo === 'reunio' && existing.data.abast === 'junta'}
          titol={existing.data.titulo ?? ''}
          dirty={dirty}
        />
      ) : null}

      {editing && existing.data != null && hasEnded(existing.data) ? (
        <div className={`pt-8 lg:px-14 ${GUTTER}`}>
          <ButtonLink variant="secondary" to={`/junta/esdeveniment/nou?copia=${existing.data.id}`}>
            {t('junta.form.repeat')}
          </ButtonLink>
        </div>
      ) : null}

      {existing.data == null ? null : (
        <div className={`pt-8 lg:px-14 ${GUTTER}`}>
          <EinesBlock event={existing.data} />
        </div>
      )}

      <div className="lg:grid lg:grid-cols-[1fr_372px] lg:items-start lg:gap-15 lg:px-14 lg:pb-16">
        {showTemplates ? (
          <section className={`pt-8 lg:col-start-1 lg:row-start-1 ${GUTTER}`}>
            <h2 className="retol text-fg">{t('junta.form.templates')}</h2>
            <ul className="mt-4 flex flex-col gap-4">
              {templates.data?.map((e) => (
                <li key={e.id}>
                  <button
                    type="button"
                    onClick={() => {
                      if (dirty) setCopying(e)
                      else copyFrom(e)
                    }}
                    className="flex min-h-[64px] w-full flex-wrap items-center gap-x-4 gap-y-2 border-[1.5px] border-[var(--ds-border-input)] bg-surface-1 px-8 py-6 text-left"
                  >
                    <span className="min-w-0 flex-[1_1_12rem] [overflow-wrap:anywhere]">
                      <span className="block text-base font-bold">{eventTitle(e.titulo)}</span>
                      <time
                        dateTime={e.starts_at}
                        className="mt-[3px] block text-sm-lo text-[var(--ds-text-muted-lo)]"
                      >
                        {formatDateTime(new Date(e.starts_at), locale)}
                      </time>
                    </span>
                    <span className="text-md font-bold text-fg underline underline-offset-2">
                      {t('junta.form.copyIt')}
                    </span>
                  </button>
                  {copying?.id === e.id ? (
                    <Confirm
                      className="mt-4"
                      cta={t('junta.form.copyCta')}
                      cancel={t('actions.cancel')}
                      onConfirm={() => {
                        copyFrom(e)
                        setCopying(null)
                      }}
                      onCancel={() => {
                        setCopying(null)
                      }}
                    >
                      <p className="text-md font-bold [text-wrap:pretty]">
                        {t('junta.form.copySure')}
                      </p>
                    </Confirm>
                  ) : null}
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        {/* Una reunió no té portada. La secció sencera desapareix i no queda
            un quadre discontinu buit convidant a pujar-hi una foto d'una aula. */}
        <section className={isMeeting ? 'hidden' : `pt-9 lg:col-start-2 lg:row-start-1 ${GUTTER}`}>
          <CoverPicker
            preview={coverPreview}
            onPick={(f) => {
              if (cover !== null) URL.revokeObjectURL(cover.url)
              setCover({ file: f, url: URL.createObjectURL(f) })
            }}
          />
        </section>

        <section className={`pt-9 ${fieldsPlacement} ${GUTTER}`}>
          <Field label={t('junta.form.name')}>
            <input
              value={form.titulo}
              onChange={(e) => {
                setForm({ ...form, titulo: e.target.value })
              }}
              placeholder={t('junta.form.namePlaceholder')}
              className={INPUT}
              // `Field` posa el nom al grup i no al control.
              aria-label={t('junta.form.name')}
              maxLength={120}
            />
          </Field>

          <Field label={t('junta.form.what')}>
            <div className="flex gap-4">
              {TYPES.map((type) => (
                <button
                  key={type}
                  type="button"
                  aria-pressed={form.tipo === type}
                  onClick={() => {
                    if (type === form.tipo) return
                    const before = existing.data == null ? null : formFrom(existing.data)
                    const ends_at = retypedEnd(form.starts_at, form.ends_at, form.tipo, type)
                    if (type === before?.tipo) {
                      // Torna al tipus que tenia: també els seus punts i les seves opcions.
                      const { puntos, cal_confirmacio, te_cotxes } = before
                      setForm({ ...form, tipo: type, ends_at, puntos, cal_confirmacio, te_cotxes })
                      return
                    }
                    setForm({
                      ...form,
                      tipo: type,
                      // Buit, els punts són els del tipus nou.
                      puntos: '',
                      ends_at,
                      // En triar casa rural es marquen; amb els altres tipus es deixen com estan.
                      cal_confirmacio: type === 'casa_rural' || form.cal_confirmacio,
                      te_cotxes: type === 'casa_rural' || form.te_cotxes,
                    })
                  }}
                  className={
                    'flex min-h-[48px] flex-1 items-center justify-center px-2 text-md font-bold [text-wrap:balance] ' +
                    (form.tipo === type
                      ? 'bg-brand-cta text-on-brand'
                      : 'border-[1.5px] border-[var(--ds-border-input)] bg-surface-1 text-fg-secondary')
                  }
                >
                  {t(`eventType.${type}`)}
                </button>
              ))}
            </div>
          </Field>

          {/* Qui hi ha de venir. Només per a una reunió: per a una festa
              l'àmbit no vol dir res i la base ho refusa. */}
          {isMeeting ? (
            <Field label={t('junta.form.who')}>
              <div className="mt-4 flex flex-col gap-3">
                {ABASTS.map((scope) => {
                  const on = form.abast === scope
                  return (
                    <button
                      key={scope}
                      type="button"
                      aria-pressed={on}
                      onClick={() => {
                        setForm({ ...form, abast: scope })
                      }}
                      className={
                        'flex min-h-[56px] w-full items-start gap-6 border-[1.5px] px-7 py-6 text-left ' +
                        (on
                          ? 'border-brand-cta bg-brand-cta text-on-brand'
                          : 'border-[var(--ds-border-input)] bg-surface-1 text-fg')
                      }
                    >
                      <span
                        aria-hidden="true"
                        className={
                          'mt-[1px] grid size-[22px] flex-none place-items-center rounded-full border-[1.5px] ' +
                          (on ? 'border-on-brand' : 'border-[var(--ds-border-input)]')
                        }
                      >
                        {on ? <span className="block size-2 rounded-full bg-on-brand" /> : null}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-body text-base font-bold">
                          {t(`junta.form.abast.${scope}`)}
                        </span>
                        <span
                          className={`mt-[3px] block font-body text-sm-lo leading-[1.35] [text-wrap:pretty] ${on ? '' : 'text-fg-muted-lo'}`}
                        >
                          {t(`junta.form.abastSub.${scope}`)}
                        </span>
                      </span>
                    </button>
                  )
                })}
              </div>
            </Field>
          ) : null}

          <Field label={t('junta.form.starts')}>
            <input
              type="datetime-local"
              value={form.starts_at}
              onChange={(e) => {
                const starts = e.target.value
                setForm({
                  ...form,
                  starts_at: starts,
                  inici: starts === '' ? form.inici : starts,
                  ends_at: movedEnd(form.inici, form.ends_at, starts, form.tipo),
                })
              }}
              className={INPUT}
              aria-label={t('junta.form.starts')}
            />
          </Field>

          <Field label={t('junta.form.ends')}>
            <input
              type="datetime-local"
              value={form.ends_at}
              onChange={(e) => {
                setForm({ ...form, ends_at: e.target.value })
              }}
              className={INPUT}
              aria-label={t('junta.form.ends')}
              {...invalid(endsBad || (endsMissing && (editing || dirty)), 'ends')}
            />
            {endsBad
              ? warning('ends', t('junta.form.endsBeforeStarts'))
              : endsMissing && (editing || dirty)
                ? warning('ends', t('junta.form.endsRequired'))
                : null}
          </Field>

          {copyingFailed ? (
            <p role="alert" className="mb-4 text-sm font-bold text-warning [text-wrap:pretty]">
              {t('junta.form.copyGeoFailed')}
            </p>
          ) : null}

          <GeoPicker
            withPoint={!isMeeting}
            where={form.ubicacion}
            onWhere={(text) => {
              setForm({ ...form, ubicacion: text })
            }}
            value={geo}
            onChange={(next) => {
              setGeoEdits({ value: next })
            }}
          />

          <div className={isMeeting ? 'hidden' : 'grid grid-cols-2 gap-4'}>
            {isMeeting ? null : (
              <Field label={t('junta.form.places')}>
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  value={form.plazas}
                  onChange={(e) => {
                    setForm({ ...form, plazas: e.target.value })
                  }}
                  placeholder={t('junta.form.noLimit')}
                  className={INPUT}
                  aria-label={t('junta.form.places')}
                  {...invalid(placesBad, 'places')}
                />
                {placesBad ? warning('places', t('junta.form.placesBad')) : null}
              </Field>
            )}
            {isMeeting ? null : (
              <Field label={t('junta.form.price')}>
                <input
                  type="number"
                  inputMode="decimal"
                  min={0}
                  step="0.5"
                  value={form.preu}
                  onChange={(e) => {
                    setForm({ ...form, preu: e.target.value })
                  }}
                  placeholder="0"
                  className={INPUT}
                  aria-label={t('junta.form.price')}
                  {...invalid(priceBad, 'price')}
                />
                {priceBad ? warning('price', t('junta.form.priceBad')) : null}
              </Field>
            )}
          </div>

          {/* Només en editar: la tira desa amb la seva RPC. En crear, les omple `admin_save_event`. */}
          {editing ? (
            <HoresStrip eventId={id ?? ''} tipo={form.tipo} teFinal={!endsMissing && !endsBad} />
          ) : null}

          {/* Per què el formulari s'ha encongit. Sense la frase, sembla que la
              pantalla s'hagi trencat. */}
          {isMeeting ? (
            <Notice as="div" className="mt-2 mb-9">
              <p className="text-md font-bold [text-wrap:pretty]">{t('junta.form.meetingHasNo')}</p>
            </Notice>
          ) : null}

          <Field label={t('junta.form.description')}>
            <textarea
              value={form.descripcion}
              onChange={(e) => {
                setForm({ ...form, descripcion: e.target.value })
              }}
              rows={4}
              placeholder={t('junta.form.descriptionPlaceholder')}
              className={`${INPUT} resize-y`}
              aria-label={t('junta.form.description')}
              maxLength={2000}
            />
          </Field>

          {/* A la casa rural cal decidir-ho abans de publicar. */}
          {house ? (
            <DemanaViatgerBlock eventId={editing ? (id ?? null) : null} tipo={form.tipo} />
          ) : null}

          {juntaOnly ? null : (
            <>
              <button
                type="button"
                aria-expanded={showMore}
                onClick={() => {
                  setMore(!showMore)
                }}
                className="mb-9 flex min-h-[56px] w-full items-center justify-between gap-5 border-y border-surface-5 text-left text-lg font-bold text-fg"
              >
                {t('junta.form.more')}
                <span aria-hidden="true">{showMore ? '−' : '+'}</span>
              </button>
              {/* Amagat i no desmuntat. Qui hi toca res el deixa obert. */}
              <div
                hidden={!showMore}
                onClickCapture={() => {
                  setMore(true)
                }}
              >
                {isMeeting ? null : (
                  <GeoAvancat
                    value={geo}
                    onChange={(next) => {
                      setGeoEdits({ value: next })
                    }}
                  />
                )}
                {isMeeting && form.abast === 'junta' ? null : (
                  <Field
                    label={t('junta.form.points')}
                    {...(isMeeting ? { hint: t('junta.form.pointsMeetingHint') } : {})}
                  >
                    <input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      value={form.puntos}
                      onChange={(e) => {
                        setForm({ ...form, puntos: e.target.value })
                      }}
                      placeholder={defaultPoints === null ? '' : String(defaultPoints)}
                      className={`${INPUT_BOX} w-[96px]`}
                      aria-label={t('junta.form.points')}
                      {...invalid(pointsBad, 'points')}
                    />
                    {pointsBad ? warning('points', t('junta.form.pointsBad')) : null}
                  </Field>
                )}
                {isMeeting ? null : (
                  <Field label={t('junta.form.confirm')} hint={t('junta.form.confirmHint')}>
                    <button
                      type="button"
                      aria-pressed={form.cal_confirmacio}
                      onClick={() => {
                        setForm({ ...form, cal_confirmacio: !form.cal_confirmacio })
                      }}
                      className={
                        'mt-4 flex min-h-[56px] w-full items-center gap-5 px-6 py-4 text-left ' +
                        (form.cal_confirmacio
                          ? 'border-[1.5px] border-brand-cta bg-surface-1'
                          : 'border-[1.5px] border-[var(--ds-border-input)] bg-surface-1')
                      }
                    >
                      <span
                        aria-hidden="true"
                        className={
                          'grid size-[24px] flex-none place-items-center border-[1.5px] text-sm font-bold ' +
                          (form.cal_confirmacio
                            ? 'border-brand-cta bg-brand-cta text-on-brand'
                            : 'border-[var(--ds-border-input)] text-transparent')
                        }
                      >
                        ✓
                      </span>
                      <span className="min-w-0 flex-1 text-md font-bold [text-wrap:pretty]">
                        {t('junta.form.confirmOn')}
                      </span>
                    </button>
                  </Field>
                )}

                {isMeeting ? null : (
                  <Field label={t('junta.form.cars')}>
                    <button
                      type="button"
                      aria-pressed={form.te_cotxes}
                      onClick={() => {
                        setForm({ ...form, te_cotxes: !form.te_cotxes })
                      }}
                      className={
                        'mt-4 flex min-h-[56px] w-full items-center gap-5 px-6 py-4 text-left ' +
                        (form.te_cotxes
                          ? 'border-[1.5px] border-brand-cta bg-surface-1'
                          : 'border-[1.5px] border-[var(--ds-border-input)] bg-surface-1')
                      }
                    >
                      <span
                        aria-hidden="true"
                        className={
                          'grid size-[24px] flex-none place-items-center border-[1.5px] text-sm font-bold ' +
                          (form.te_cotxes
                            ? 'border-brand-cta bg-brand-cta text-on-brand'
                            : 'border-[var(--ds-border-input)] text-transparent')
                        }
                      >
                        ✓
                      </span>
                      <span className="min-w-0 flex-1 text-md font-bold [text-wrap:pretty]">
                        {t('junta.form.carsOn')}
                      </span>
                    </button>
                  </Field>
                )}

                {house ? null : (
                  <DemanaViatgerBlock eventId={editing ? (id ?? null) : null} tipo={form.tipo} />
                )}

                {isMeeting ? null : (
                  <Field label={t('junta.form.transport')}>
                    <textarea
                      value={form.transport_info}
                      onChange={(e) => {
                        setForm({ ...form, transport_info: e.target.value })
                      }}
                      rows={3}
                      placeholder={t('junta.form.transportPlaceholder')}
                      className={`${INPUT} resize-y`}
                      aria-label={t('junta.form.transport')}
                      maxLength={500}
                    />
                  </Field>
                )}
                {isMeeting ? null : (
                  <RevealBlock
                    form={form}
                    locale={locale}
                    onChange={(next) => {
                      setForm(next)
                    }}
                  />
                )}
              </div>
            </>
          )}
        </section>

        <div className="lg:col-start-2 lg:row-start-2">
          <section className={`pt-12 ${GUTTER}`}>
            {open?.kind === 'move' ? (
              <Confirm
                cta={t('junta.form.moveCta')}
                cancel={t('junta.form.repeat')}
                busy={save.isPending}
                disabled={!ready}
                onConfirm={() => {
                  setAsk(null)
                  save.mutate(open.publishing)
                }}
                onCancel={() => {
                  // Amb el que s'acaba d'escriure, i no amb el pla vell.
                  void navigate(`/junta/esdeveniment/nou?copia=${id ?? ''}`, {
                    state: {
                      form: { ...form, id: null, cover_url: null, tapat: false, reveal_at: '' },
                    },
                  })
                }}
              >
                <p role="alert" className="text-md font-bold [text-wrap:pretty]">
                  {open.count === null
                    ? t('junta.form.moveUnknown')
                    : t('junta.form.moveAsk', { count: open.count })}
                </p>
              </Confirm>
            ) : open === null ? (
              <Button
                disabled={!ready || save.isPending || checking}
                onClick={() => void submit(true)}
              >
                {save.isPending || checking
                  ? t('state.updating')
                  : live
                    ? t('junta.form.saveChanges')
                    : t('junta.form.publish')}
              </Button>
            ) : (
              <Confirm
                cta={
                  open.kind === 'past'
                    ? t('junta.form.pastCta')
                    : open.publishing
                      ? t('junta.form.saveChanges')
                      : t('junta.form.saveDraft')
                }
                cancel={t('actions.cancel')}
                busy={save.isPending}
                disabled={!ready}
                onConfirm={() => {
                  setAsk(null)
                  save.mutate(open.publishing)
                }}
                onCancel={() => {
                  setAsk(null)
                }}
              >
                <p role="alert" className="text-md font-bold [text-wrap:pretty]">
                  {open.kind === 'past'
                    ? t('junta.form.pastSure')
                    : open.count === null
                      ? t('junta.form.tellUnknown')
                      : t('junta.form.tell', { count: open.count })}
                </p>
                {open.kind === 'notice' &&
                Date.parse(fromLocalInput(form.starts_at, APP_TIME_ZONE) ?? '') < now ? (
                  <p className="mt-4 text-md font-bold text-warning [text-wrap:pretty]">
                    {t('junta.form.pastSure')}
                  </p>
                ) : null}
                {open.kind === 'notice' ? (
                  <AvisaElGrup
                    message={t('junta.form.msgMoved', {
                      titol: form.titulo.trim(),
                      data: formatDateTime(
                        new Date(fromLocalInput(form.starts_at, APP_TIME_ZONE) ?? now),
                        locale,
                      ),
                    })}
                  />
                ) : null}
              </Confirm>
            )}
            {missing.length === 0 ? null : (
              <p className="mt-4 text-center text-sm font-bold [text-wrap:pretty]">
                {t('junta.form.missing', { what: missing.join(', ') })}
              </p>
            )}
            <p className="mt-4 text-center text-sm text-[var(--ds-text-muted-lo)] [text-wrap:pretty]">
              {juntaOnly
                ? t('junta.form.onlyJunta')
                : !isMeeting &&
                    form.tapat &&
                    Date.parse(fromLocalInput(form.reveal_at, APP_TIME_ZONE) ?? '') > now
                  ? t('junta.form.publishHidden')
                  : live
                    ? null
                    : t('junta.form.publishNow')}
            </p>

            {live ? null : (
              <button
                type="button"
                disabled={!ready || save.isPending}
                onClick={() => {
                  void submit(false)
                }}
                className="mt-8 min-h-[48px] w-full cursor-pointer border-0 bg-transparent text-center text-lg font-bold text-fg underline underline-offset-2 disabled:opacity-70"
              >
                {t('junta.form.saveDraft')}
              </button>
            )}

            {save.isError ? (
              <p role="alert" className="mt-6 text-md font-bold text-error [text-wrap:pretty]">
                {save.error instanceof CoverFailed
                  ? t('junta.form.coverFailed')
                  : t(errorKey(save.error))}
              </p>
            ) : null}

            {editing ? (
              <DeleteEvent eventId={id ?? ''} titol={existing.data?.titulo ?? ''} />
            ) : null}
          </section>
        </div>
      </div>
    </main>
  )
}

/** El que es pregunta abans de desar. `at` és la data per a la qual es pregunta. */
type Ask = { readonly at: string; readonly publishing: boolean } & (
  { readonly kind: 'past' } | { readonly kind: 'move' | 'notice'; readonly count: number | null }
)

/** Sense hora de final, val la d'inici. */
function hasEnded(e: EventRow): boolean {
  return Date.parse(e.ends_at ?? e.starts_at) < Date.now()
}

// ── la forma del formulari, tot cadenes, perquè els inputs guarden cadenes ──

interface FormState {
  id: string | null
  titulo: string
  tipo: EventType
  starts_at: string
  ends_at: string
  ubicacion: string
  plazas: string
  preu: string
  puntos: string
  teaser: string
  reveal_at: string
  /** Si el pla es tapa. A part de l'hora, que es buida mentre s'escriu. */
  tapat: boolean
  /** L'últim inici sencer, per conservar la durada mentre se n'escriu un de nou. */
  inici: string
  /** El lloc del pla d'on es copia el punt del mapa. */
  lloc: string
  descripcion: string
  transport_info: string
  cover_url: string | null
  cal_confirmacio: boolean
  te_cotxes: boolean
  abast: Abast
}

function emptyForm(): FormState {
  return {
    id: null,
    titulo: '',
    tipo: 'fiesta',
    starts_at: '',
    ends_at: '',
    ubicacion: '',
    plazas: '',
    preu: '',
    puntos: '',
    teaser: '',
    reveal_at: '',
    tapat: false,
    inici: '',
    lloc: '',
    descripcion: '',
    transport_info: '',
    cover_url: null,
    cal_confirmacio: false,
    te_cotxes: false,
    // Per defecte «només la junta»: equivocar-se cap a menys visible és menys greu.
    abast: 'junta',
  }
}

function formFrom(e: EventRow): FormState {
  return {
    id: e.id,
    // La junta sempre veu el títol; el `?? ''` manté el camp controlat.
    titulo: e.titulo ?? '',
    tipo: e.tipo as EventType,
    starts_at: toLocalInput(e.starts_at, APP_TIME_ZONE),
    ends_at: toLocalInput(e.ends_at, APP_TIME_ZONE),
    ubicacion: e.ubicacion ?? '',
    plazas: e.plazas === null ? '' : String(e.plazas),
    preu: e.precio_cents === 0 ? '' : String(e.precio_cents / 100),
    puntos: String(e.puntos),
    teaser: e.teaser ?? '',
    reveal_at: toLocalInput(e.reveal_at, APP_TIME_ZONE),
    tapat: e.reveal_at !== null,
    inici: toLocalInput(e.starts_at, APP_TIME_ZONE),
    lloc: e.ubicacion ?? '',
    descripcion: e.descripcion ?? '',
    transport_info: e.transport_info ?? '',
    cover_url: e.cover_url,
    cal_confirmacio: e.cal_confirmacio,
    te_cotxes: e.te_cotxes,
    abast: e.abast === 'junta' ? 'junta' : 'comi',
  }
}

/** Es copia la forma, no les dates ni la portada. `id` és el de la fila que s'omple. */
function templateFrom(e: EventRow, id: string | null): FormState {
  return {
    ...formFrom(e),
    id,
    starts_at: '',
    ends_at: '',
    inici: '',
    reveal_at: '',
    tapat: false,
    cover_url: null,
  }
}

function draftFrom(form: FormState, published: boolean, coverPath: string | null): EventDraft {
  const price = Number.parseFloat(form.preu)
  const places = Number.parseInt(form.plazas, 10)
  const pts = Number.parseInt(form.puntos, 10)
  const meeting = form.tipo === 'reunio'

  return {
    id: form.id,
    titulo: form.titulo.trim(),
    tipo: form.tipo,
    // Els camps amagats d'una reunió conservarien el que hi havia abans del canvi de tipus.
    cal_confirmacio: !meeting && form.cal_confirmacio,
    te_cotxes: !meeting && form.te_cotxes,
    // `admin_save_event` refusa (22023) l'àmbit junta si no és una reunió.
    abast: form.tipo === 'reunio' ? form.abast : 'comi',
    starts_at: fromLocalInput(form.starts_at, APP_TIME_ZONE) ?? new Date().toISOString(),
    ends_at: fromLocalInput(form.ends_at, APP_TIME_ZONE),
    plazas: !meeting && Number.isFinite(places) && places > 0 ? places : null,
    precio_cents: !meeting && Number.isFinite(price) && price > 0 ? Math.round(price * 100) : 0,
    puntos: Number.isFinite(pts) && pts >= 0 ? pts : null,
    teaser: meeting ? null : blankToNull(form.teaser),
    reveal_at: meeting || !form.tapat ? null : fromLocalInput(form.reveal_at, APP_TIME_ZONE),
    published,
    descripcion: blankToNull(form.descripcion),
    ubicacion: blankToNull(form.ubicacion),
    cover_url: coverPath,
    transport_info: meeting ? null : blankToNull(form.transport_info),
  }
}

/**
 * A part de `draftFrom`, que retalla i posa valors: la vista prèvia ensenya el que hi ha escrit.
 */
function previewFrom(
  form: FormState,
  coverUrl: string | null,
  defaultPoints: number | null,
): PreviewData {
  const points = Number.parseInt(form.puntos, 10)
  const starts = fromLocalInput(form.starts_at, APP_TIME_ZONE)
  const ends = fromLocalInput(form.ends_at, APP_TIME_ZONE)
  const reveal = form.tapat ? fromLocalInput(form.reveal_at, APP_TIME_ZONE) : null
  const price = Number.parseFloat(form.preu)
  const places = Number.parseInt(form.plazas, 10)

  return {
    tipo: form.tipo,
    titulo: form.titulo,
    teaser: form.teaser,
    startsAt: starts === null ? null : new Date(starts),
    endsAt: ends === null ? null : new Date(ends),
    ubicacion: form.ubicacion,
    plazas: Number.isFinite(places) && places > 0 ? places : null,
    precioCents: Number.isFinite(price) && price > 0 ? Math.round(price * 100) : 0,
    coverUrl,
    transport: form.transport_info,
    descripcion: form.descripcion,
    abast: form.abast,
    // Les reunions de junta no en donen.
    puntos: form.abast === 'junta' ? 0 : points >= 0 ? points : (defaultPoints ?? 0),
    revealAt: reveal === null ? null : new Date(reveal),
    hidden: reveal !== null && Date.parse(reveal) > Date.now(),
  }
}

function blankToNull(value: string): string | null {
  return value.trim() === '' ? null : value.trim()
}

/** La base refusa esborrar un esdeveniment amb punts; aquí només s'ha d'explicar. */
function DeleteEvent({ eventId, titol }: { readonly eventId: string; readonly titol: string }) {
  const { t } = useTranslation()
  const client = useQueryClient()
  // A la portada i no enrere: enrere pot ser la fitxa del que s'acaba d'esborrar.
  const { replace } = useBack('/junta')
  const [asking, setAsking] = useState(false)

  const remove = useMutation({
    mutationFn: () => deleteEvent(eventId),
    onSuccess: async () => {
      diuEnTornar({ text: t('junta.form.saidDeleted', { titol }) })
      await invalidateData(client)
      replace()
    },
  })

  // P0001 és el rebuig «té punts». Qualsevol altra cosa és un error corrent, i
  // dir-li a algú que despubliqui seria el consell equivocat.
  const hasPoints = remove.error instanceof DbError && remove.error.code === 'P0001'

  return (
    <div className="mt-14 border-t border-surface-5 pt-9">
      {asking ? (
        <Confirm
          cta={t('junta.form.deleteConfirm')}
          cancel={t('actions.cancel')}
          busy={remove.isPending}
          onConfirm={() => {
            remove.mutate()
          }}
          onCancel={() => {
            setAsking(false)
          }}
        >
          <p className="text-md font-bold [text-wrap:pretty]">{t('junta.form.deleteAsk')}</p>
        </Confirm>
      ) : (
        <button
          type="button"
          onClick={() => {
            setAsking(true)
          }}
          className="min-h-[48px] w-full text-center text-lg font-bold text-fg underline underline-offset-2"
        >
          {t('junta.form.delete')}
        </button>
      )}

      {remove.isError ? (
        <p role="alert" className="mt-6 text-md font-bold text-error [text-wrap:pretty]">
          {hasPoints ? t('junta.form.deleteHasPoints') : t(errorKey(remove.error))}
        </p>
      ) : null}
    </div>
  )
}

/** A dalt i fora del scroll: cal saber si està publicat abans d’editar. */
function PublishedStrip({
  eventId,
  published,
  startsAt,
  juntaOnly,
  titol,
  dirty,
}: {
  readonly eventId: string
  readonly published: boolean
  readonly startsAt: string
  readonly juntaOnly: boolean
  readonly titol: string
  /** Amb canvis sense desar, publicaria la versió vella. */
  readonly dirty: boolean
}) {
  const { t, i18n } = useTranslation()
  const client = useQueryClient()
  const [confirming, setConfirming] = useState(false)
  const [pastAsk, setPastAsk] = useState(false)

  const members = useQuery({
    queryKey: eventFormKeys.memberCount(),
    queryFn: fetchMemberCount,
    enabled: published,
  })

  const signedUp = useQuery({
    queryKey: eventFormKeys.signedUp(eventId),
    queryFn: () => fetchSignedUp(eventId),
    enabled: confirming,
  })

  const flip = useMutation({
    mutationFn: (next: boolean) => setPublished(eventId, next),
    onSuccess: async (_, next) => {
      setConfirming(false)
      setPastAsk(false)
      diuEnTornar(
        next
          ? { text: t('junta.form.saidPublished', { titol }), to: `/esdeveniment/${eventId}` }
          : {
              text: t('junta.form.saidCancelled', { titol }),
              to: `/junta/esdeveniment/${eventId}`,
            },
      )
      await invalidateData(client)
    },
  })

  const tone = published
    ? 'bg-[var(--ds-bg-live)] border-b-2 border-success'
    : 'bg-surface-2 border-b-2 border-dashed border-[var(--ds-border-input)]'

  return (
    <div>
      <button
        type="button"
        role="switch"
        aria-checked={published}
        disabled={flip.isPending || dirty}
        onClick={() => {
          // Despublicar treu la cosa de dos-cents mòbils, i publicar-ne una de
          // passada sol ser una data mal posada: les dues es confirmen.
          if (published) setConfirming((was) => !was)
          else if (Date.parse(startsAt) < Date.now()) setPastAsk(true)
          else flip.mutate(true)
        }}
        className={`flex min-h-[76px] w-full items-center gap-7 px-[var(--ds-gutter)] py-8 text-left ${tone}`}
      >
        <span className="min-w-0 flex-1">
          <span className="display block text-d-xs leading-none">
            {published ? t('junta.form.live') : t('junta.form.draft')}
          </span>
          <span className="mt-[5px] block text-sm font-semibold [text-wrap:pretty]">
            {published
              ? juntaOnly
                ? t('junta.form.onlyJuntaLive')
                : members.data === undefined
                  ? t('junta.form.liveSubPlain')
                  : t('junta.form.liveSub', { count: members.data })
              : t('junta.form.draftSub')}
          </span>
        </span>
        <span
          aria-hidden="true"
          className={
            'flex h-[28px] w-[48px] flex-none items-center rounded-full p-[3px] ' +
            (published
              ? 'bg-success'
              : 'border-[1.5px] border-[var(--ds-border-input)] bg-surface-2')
          }
        >
          <span
            className={
              'size-[22px] rounded-full transition-transform ' +
              (published ? 'translate-x-[20px] bg-app' : 'bg-[var(--ds-border-input)]')
            }
          />
        </span>
      </button>

      {dirty ? (
        <p className={`pt-4 text-sm font-semibold text-fg-muted ${GUTTER}`}>
          {t('junta.form.saveFirst')}
        </p>
      ) : null}

      {pastAsk && !dirty ? (
        <Confirm
          className={`py-8 ${GUTTER}`}
          cta={t('junta.form.pastCta')}
          cancel={t('actions.cancel')}
          busy={flip.isPending}
          onConfirm={() => {
            flip.mutate(true)
          }}
          onCancel={() => {
            setPastAsk(false)
          }}
        >
          <p role="alert" className="text-md font-bold [text-wrap:pretty]">
            {t('junta.form.pastSure')}
          </p>
        </Confirm>
      ) : null}

      {confirming && !dirty ? (
        <Confirm
          className={`border-b border-surface-5 bg-surface-1 py-8 ${GUTTER}`}
          cta={t('junta.form.unpublish')}
          cancel={t('actions.cancel')}
          busy={flip.isPending}
          disabled={signedUp.isFetching}
          onConfirm={() => {
            flip.mutate(false)
          }}
          onCancel={() => {
            setConfirming(false)
          }}
        >
          <p className="text-md font-bold [text-wrap:pretty]">{t('junta.form.unpublishAsk')}</p>
          {signedUp.data === 0 || signedUp.isPending ? null : (
            <>
              <p className="mt-4 text-md font-bold [text-wrap:pretty]">
                {signedUp.data === undefined
                  ? t('junta.form.tellUnknown')
                  : t('junta.form.tell', { count: signedUp.data })}
              </p>
              <AvisaElGrup
                message={t('junta.form.msgCancelled', {
                  titol,
                  data: formatDateTime(new Date(startsAt), toLocale(i18n.resolvedLanguage)),
                })}
              />
            </>
          )}
        </Confirm>
      ) : null}

      {flip.isError ? (
        <p role="alert" className={`py-6 text-md font-bold text-error ${GUTTER}`}>
          {t(errorKey(flip.error))}
        </p>
      ) : null}
    </div>
  )
}

// ── pieces ──────────────────────────────────────────────────────────────────

function CoverPicker({
  preview,
  onPick,
}: {
  readonly preview: string | null
  readonly onPick: (f: File) => void
}) {
  const { t } = useTranslation()
  const id = useId()
  const shown = preview

  return (
    <div>
      <input
        id={id}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="peer sr-only"
        aria-label={t('junta.form.coverEmpty')}
        onChange={(e) => {
          const picked = e.target.files?.[0]
          if (picked) onPick(picked)
        }}
      />
      <label
        htmlFor={id}
        className="peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-fg peer-focus-visible:outline-solid relative flex h-[180px] cursor-pointer items-center justify-center overflow-hidden border-[1.5px] border-dashed border-[var(--ds-border-input)] bg-surface-1"
      >
        {shown === null ? (
          <span className="px-8 text-center text-md text-fg-muted [text-wrap:pretty]">
            {t('junta.form.coverEmpty')}
          </span>
        ) : (
          <img src={shown} alt="" className="size-full object-cover" />
        )}
      </label>
    </div>
  )
}

function RevealBlock({
  form,
  locale,
  onChange,
}: {
  readonly form: FormState
  readonly locale: ReturnType<typeof toLocale>
  readonly onChange: (next: FormState) => void
}) {
  const { t } = useTranslation()
  const on = form.tapat
  const when = fromLocalInput(form.reveal_at, APP_TIME_ZONE)
  const left = when === null ? null : timeLeft(when, t)
  const done = when !== null && left === null
  const bad = on && form.starts_at !== '' && form.reveal_at >= form.starts_at
  const errorId = useId()

  return (
    <section className="mb-9 border-y border-surface-7 py-9">
      <button
        type="button"
        role="switch"
        aria-checked={on}
        onClick={() => {
          onChange({
            ...form,
            tapat: !on,
            reveal_at: on
              ? ''
              : toLocalInput(new Date(Date.now() + 86_400_000).toISOString(), APP_TIME_ZONE),
          })
        }}
        className="flex min-h-[56px] w-full items-center gap-4 py-[15px] text-left"
      >
        <span className="min-w-0 flex-1">
          <span className="block text-base font-bold">{t('junta.form.reveal')}</span>
          <span className="mt-[3px] block text-sm-lo text-[var(--ds-text-muted-lo)] [text-wrap:pretty]">
            {t('junta.form.revealSub')}
          </span>
        </span>
        <span
          aria-hidden="true"
          className={
            'flex h-[28px] w-[48px] flex-none items-center rounded-full p-[3px] ' +
            (on ? 'bg-brand-cta' : 'border-[1.5px] border-[var(--ds-border-input)] bg-surface-2')
          }
        >
          <span
            className={
              'size-[22px] rounded-full transition-transform ' +
              (on ? 'translate-x-[20px] bg-on-brand' : 'bg-[var(--ds-border-input)]')
            }
          />
        </span>
      </button>

      {on ? (
        <div className="pt-9">
          <Field label={t('junta.form.revealAt')}>
            <input
              type="datetime-local"
              value={form.reveal_at}
              onChange={(e) => {
                onChange({ ...form, reveal_at: e.target.value })
              }}
              className={INPUT}
              aria-label={t('junta.form.revealAt')}
              {...(bad ? { 'aria-invalid': true, 'aria-describedby': errorId } : {})}
            />
            {bad ? (
              <p id={errorId} role="alert" className="mt-3 text-sm font-semibold text-warning">
                {t('junta.form.revealAfterStarts')}
              </p>
            ) : null}
          </Field>

          {/* El mateix compte enrere que veurà el soci. */}
          {left === null ? null : (
            <p className="-mt-5 pb-9 text-sm font-bold text-[var(--ds-unknown)]">
              {t('junta.form.countdown')} <span className="tabular">{left}</span>
            </p>
          )}

          <Field label={t('junta.form.teaser')}>
            <input
              value={form.teaser}
              onChange={(e) => {
                onChange({ ...form, teaser: e.target.value })
              }}
              placeholder={t('junta.form.teaserPlaceholder')}
              className={INPUT}
              aria-label={t('junta.form.teaser')}
            />
          </Field>

          {/* El que veu un soci fins que s'acaba el temps. */}
          {done ? (
            <p className="text-md font-bold [text-wrap:pretty]">{t('junta.form.revealed')}</p>
          ) : (
            <div className="border border-surface-7 bg-surface-1 p-8">
              <p className="retol-sm text-[var(--ds-warning-deep)]">
                {t('junta.form.stillHidden')}
              </p>
              <p className="display mt-4 text-d-sm [text-wrap:balance]">{eventTitle(null)}</p>
              <p className="mt-6 text-sm font-bold text-fg-muted">
                {when === null
                  ? t('junta.form.previewNoDate')
                  : t('junta.form.previewOpens', {
                      when: formatDateTime(new Date(when), locale),
                    })}
              </p>
              <p className="mt-4 text-sm-lo text-[var(--ds-text-muted-lo)]">
                {t('junta.form.previewHiddenFields')}
              </p>
            </div>
          )}
        </div>
      ) : null}
    </section>
  )
}

type Translate = ReturnType<typeof useTranslation>['t']

function timeLeft(iso: string, t: Translate): string | null {
  const ms = new Date(iso).getTime() - Date.now()
  if (!Number.isFinite(ms) || ms <= 0) return null

  const minutes = Math.floor(ms / 60_000)
  const hours = Math.floor(minutes / 60)
  const days = Math.floor(hours / 24)

  if (days > 0) return t('junta.form.leftDaysHours', { days, hours: hours % 24 })
  if (hours > 0) return t('junta.form.leftHoursMinutes', { hours, minutes: minutes % 60 })
  return t('junta.form.leftMinutes', { minutes })
}

/** Silueta amb la forma del formulari, perquè no salti en arribar. */
function FormSkeleton() {
  return (
    <main className="min-h-dvh bg-app pb-[calc(var(--ds-safe-bottom)+24px)]">
      <Skeleton>
        <SkeletonBar w="w-full" h="h-[188px]" />
        <div className="px-[var(--ds-gutter)] pt-9">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="pb-9">
              <SkeletonBar w="w-[34%]" h="h-[10px]" />
              <SkeletonBar w="w-full" h="h-[50px]" className="mt-4" />
            </div>
          ))}
        </div>
      </Skeleton>
    </main>
  )
}
