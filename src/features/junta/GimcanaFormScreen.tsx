import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams } from 'react-router'

import { eventKeys, fetchEvent } from '@/features/event/api'
import {
  fetchGimcana,
  fetchPeople,
  fetchTeams,
  gimcanaKeys,
  type ProvaDraft,
  saveGimcana,
  type TeamDraft,
  saveTeams,
  shuffleTeams,
} from '@/features/gimcana/api'
import { errorKey } from '@/lib/errors'
import { Confirm } from '@/ui/Confirm/Confirm'
import { DoneLine } from '@/ui/Notice/DoneLine'
import { NavRow } from '@/ui/Row/Row'
import { Skeleton, SkeletonBar } from '@/ui/Skeleton/Skeleton'

import { diuEnTornar } from './dit'
import { JuntaHeader } from './JuntaHeader'
import { LecturaFallida } from './LecturaFallida'
import { noLlegida } from './noLlegida'
import { SortirSenseDesar } from './SortirSenseDesar'
import { Button } from '@/ui/Button/Button'
import { INPUT_BOX } from './formBits'

/**
 * Penja de la festa: s'obre i es tanca amb ella. Quatre maneres de fer equips; les
 * escoles no es configuren.
 */

const GUTTER = 'px-[var(--ds-gutter)]'

const MENES = ['escoles', 'junta', 'sorteig', 'lliure'] as const
type Mena = (typeof MENES)[number]

export function GimcanaFormScreen() {
  const { t } = useTranslation()
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const client = useQueryClient()

  const event = useQuery({
    queryKey: eventKeys.one(id),
    queryFn: () => fetchEvent(id),
    enabled: id !== '',
  })

  const gimcana = useQuery({
    queryKey: gimcanaKeys.one(id),
    queryFn: () => fetchGimcana(id),
    enabled: id !== '',
  })
  const existing = gimcana.data?.estat === 'oberta' ? gimcana.data : null

  const [mena, setMena] = useState<Mena | null>(null)
  const [proves, setProves] = useState<readonly ProvaDraft[] | null>(null)
  const [teamNames, setTeamNames] = useState<readonly TeamDraft[] | null>(null)
  const [howMany, setHowMany] = useState(3)
  const [confirmShuffle, setConfirmShuffle] = useState(false)
  // Acabada de desar amb els equips de la junta: encara falta posar-los nom.
  const [araEquips, setAraEquips] = useState(false)
  const equipsRef = useRef<HTMLDivElement>(null)

  const chosen: Mena = mena ?? existing?.mena_equips ?? 'escoles'
  const list: readonly ProvaDraft[] =
    proves ??
    (existing?.proves ?? []).map((p, i) => ({
      // L'`id` és el que fa que desar no s'emporti les fotos d'aquesta prova.
      id: p.id,
      titol: p.titol,
      descripcio: p.descripcio ?? '',
      punts: p.punts,
      ordre: i + 1,
    }))

  const teams = useQuery({
    queryKey: gimcanaKeys.teams(existing?.id ?? ''),
    queryFn: () => fetchTeams(existing?.id ?? ''),
    enabled: existing !== null && chosen !== 'escoles',
  })

  // Per dir quants en queden per repartir a la fila que porta a fer-ho, i per
  // saber si remenar trepitjaria un repartiment fet a mà.
  const people = useQuery({
    queryKey: gimcanaKeys.people(existing?.id ?? ''),
    queryFn: () => fetchPeople(existing?.id ?? ''),
    enabled: existing !== null && existing.mena_equips !== 'escoles',
  })
  const placed = (people.data ?? []).filter((p) => p.equip_id !== null).length

  // Una fila nova en blanc no es desa; una prova que ja hi era no es pot buidar, que
  // se n'anirien les fotos.
  const plenes = list.filter((p) => p.titol.trim() !== '')
  const buida = list.findIndex((p) => p.id !== undefined && p.titol.trim() === '')

  const save = useMutation({
    mutationFn: () =>
      saveGimcana(
        id,
        chosen,
        null,
        plenes.map((p, i) => ({ ...p, ordre: i + 1 })),
      ),
    onSuccess: async () => {
      const faltenEquips = chosen === 'junta' && existing?.mena_equips !== 'junta'
      await client.invalidateQueries({ queryKey: gimcanaKeys.all() })
      if (faltenEquips) {
        setMena(null)
        setProves(null)
        setAraEquips(true)
        return
      }
      diuEnTornar({ text: t('junta.dit.gimcanaDesada') })
      void navigate('/junta', { replace: true })
    },
  })

  const shuffle = useMutation({
    mutationFn: () => shuffleTeams(existing?.id ?? '', howMany),
    onSuccess: async () => {
      setConfirmShuffle(false)
      setTeamNames(null)
      await client.invalidateQueries({ queryKey: gimcanaKeys.all() })
      await client.invalidateQueries({ queryKey: ['junta', 'gimcana'] })
    },
  })

  // Quanta gent es quedava sense equip en desar, per dir-ho després: «ningú
  // no ha canviat d'equip» seria mentida si se n'ha tret un amb gent.
  const named = useMutation({
    mutationFn: ({ equips }: { equips: readonly TeamDraft[]; orphaned: number }) =>
      saveTeams(existing?.id ?? '', equips),
    onSuccess: async (estat) => {
      // Desats: la llista torna a sortir del servidor, que és qui sap quins
      // noms han quedat (un nom en blanc torna com a «Equip N»).
      if (estat === 'desats') setTeamNames(null)
      await client.invalidateQueries({ queryKey: gimcanaKeys.all() })
      await client.invalidateQueries({ queryKey: ['junta', 'gimcana'] })
    },
  })

  // L'`id` evita que treure un equip del mig passi la gent a un altre. Un equip sense nom surt
  // buit,
  // amb el placeholder «Equip N», perquè no es desi el número com a nom.
  const desats = (teams.data ?? []).map((team) => ({ id: team.id, nom: team.nom ?? '' }))
  const names: readonly TeamDraft[] =
    teamNames ?? (chosen === 'junta' && desats.length === 0 ? [{ nom: '' }, { nom: '' }] : desats)

  // Treure un equip amb gent es permet, però s'ha de saber.
  const kept = new Set(names.map((n) => n.id))
  const orphaned = (teams.data ?? [])
    .filter((team) => !kept.has(team.id))
    .reduce((sum, team) => sum + team.quants, 0)

  // Els noms escrits i no desats van primer: si no entren, no se surt de la pantalla.
  const desaTot = async () => {
    if (teamNames !== null && chosen === existing?.mena_equips) {
      const estat = await named.mutateAsync({ equips: names, orphaned }).catch(() => null)
      if (estat !== 'desats') {
        equipsRef.current?.scrollIntoView?.({ block: 'center' })
        return
      }
    }
    save.mutate()
  }

  const equipsAPunt = araEquips && teams.data !== undefined
  useEffect(() => {
    if (equipsAPunt) equipsRef.current?.scrollIntoView?.({ block: 'center' })
  }, [equipsAPunt])

  // Desar substitueix la llista sencera de proves: sense haver-la llegida, les
  // esborraria totes i les fotos amb elles.
  if (gimcana.data === undefined) {
    return (
      <main className="min-h-dvh bg-app pb-10 lg:mx-auto lg:max-w-[960px]">
        <JuntaHeader
          viaHistory
          to={`/junta/esdeveniment/${id}`}
          label={t('junta.gimcana.leave')}
          title={t('gimcana.title')}
          senseTornar
        />
        {noLlegida(gimcana) ? (
          <LecturaFallida query={gimcana} />
        ) : (
          <Skeleton className={`pt-6 ${GUTTER}`}>
            <SkeletonBar w="w-[72%]" h="h-[14px]" />
            <SkeletonBar w="w-full" h="h-[56px]" className="mt-10" />
            <SkeletonBar w="w-full" h="h-[56px]" className="mt-4" />
          </Skeleton>
        )}
      </main>
    )
  }

  const desades = (existing?.proves ?? []).map((p) => `${p.titol}|${String(p.punts)}`).join('\n')
  const dirty =
    (mena !== null && mena !== (existing?.mena_equips ?? 'escoles')) ||
    (proves !== null &&
      proves.map((p) => `${p.titol}|${String(p.punts)}`).join('\n') !== desades) ||
    (teamNames !== null &&
      teamNames.map((n) => n.nom).join('\n') !==
        (teams.data ?? []).map((team) => team.nom ?? '').join('\n'))

  return (
    <main className="min-h-dvh bg-app pb-10 lg:mx-auto lg:max-w-[960px]">
      <JuntaHeader
        viaHistory
        to={`/junta/esdeveniment/${id}`}
        label={t('junta.gimcana.leave')}
        title={t('gimcana.title')}
        senseTornar
      />
      <SortirSenseDesar dirty={dirty} />

      <div className={`pt-6 ${GUTTER}`}>
        <p className="text-sm text-fg-muted [text-wrap:pretty]">
          {t('junta.gimcana.lead', { event: event.data?.titulo ?? '' })}
        </p>

        {/* ── com es fan els equips ── */}
        <p className="retol-sm mt-10">{t('junta.gimcana.teamsHow')}</p>
        <div className="mt-4 grid grid-cols-1 gap-4">
          {MENES.map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={chosen === m}
              onClick={() => {
                setMena(m)
              }}
              className={
                'min-h-[44px] px-7 py-6 text-left ' +
                (chosen === m
                  ? 'bg-brand-cta text-on-brand'
                  : 'border-[1.5px] border-[var(--ds-border-input)] bg-surface-1 text-fg-secondary')
              }
            >
              <span className="block text-base font-bold">{t(`junta.gimcana.mena.${m}`)}</span>
              <span
                className={`mt-1 block text-sm-lo [text-wrap:pretty] ${chosen === m ? '' : 'text-fg-muted-lo'}`}
              >
                {t(`junta.gimcana.menaSub.${m}`)}
              </span>
            </button>
          ))}
        </div>

        {/* Els equips concrets només tenen sentit un cop la gimcana existeix:
            fins que no es desa no hi ha res a què penjar-los. */}
        {existing !== null && chosen === 'sorteig' ? (
          <div className="mt-7 border border-surface-5 bg-surface-1 px-8 py-7">
            <p className="text-base font-bold">{t('junta.gimcana.shuffleTitle')}</p>
            <div className="mt-5 flex items-center gap-5">
              <input
                type="number"
                min={2}
                max={12}
                aria-label={t('junta.gimcana.shuffleHowMany')}
                value={howMany}
                onChange={(e) => {
                  setHowMany(Number(e.target.value))
                }}
                className={`${INPUT_BOX} tabular w-[92px] flex-none`}
              />
              <Button
                variant="secondary"
                size="sm"
                className="flex-1"
                disabled={shuffle.isPending || confirmShuffle}
                onClick={() => {
                  // Remenar refà tots els equips. Si ja hi ha gent posada —a mà
                  // o per un sorteig anterior—, es pregunta abans de perdre-ho.
                  if (people.data === undefined || placed > 0) setConfirmShuffle(true)
                  else shuffle.mutate()
                }}
              >
                {t('junta.gimcana.shuffle')}
              </Button>
            </div>
            {confirmShuffle ? (
              <Confirm
                className="mt-5"
                cta={t('junta.gimcana.shuffleAnyway')}
                cancel={t('junta.gimcana.leave')}
                busy={shuffle.isPending}
                onConfirm={() => {
                  shuffle.mutate()
                }}
                onCancel={() => {
                  setConfirmShuffle(false)
                }}
              >
                <p className="text-sm text-fg-muted [text-wrap:pretty]">
                  {people.data === undefined
                    ? t('junta.gimcana.shuffleConfirmUnknown')
                    : t('junta.gimcana.shuffleConfirm', { count: placed })}
                </p>
              </Confirm>
            ) : null}
            {/* `ja_jugada` arriba com a èxit; això és l'error de debò. */}
            {shuffle.data === 'ja_jugada' ? (
              <p role="alert" className="mt-5 text-md font-bold text-warning [text-wrap:pretty]">
                {t('junta.gimcana.alreadyPlayed')}
              </p>
            ) : null}
            {shuffle.isError ? (
              <p role="alert" className="mt-5 text-md font-bold text-error [text-wrap:pretty]">
                {t(errorKey(shuffle.error))}
              </p>
            ) : null}
            <p className="mt-5 text-sm-lo text-fg-muted-lo [text-wrap:pretty]">
              {t('junta.gimcana.shuffleNote')}
            </p>
          </div>
        ) : null}

        {/* Noms també després d'un sorteig (migració 97), només amb el mode desat. */}
        {existing !== null && chosen !== 'escoles' && chosen === existing.mena_equips ? (
          <div ref={equipsRef} className="mt-7 border border-surface-5 bg-surface-1 px-8 py-7">
            <p className="text-base font-bold">{t('junta.gimcana.namesTitle')}</p>
            {araEquips && named.data !== 'desats' ? (
              <p role="status" className="mt-3 text-md font-bold text-success">
                {t('junta.gimcana.nowName')}
              </p>
            ) : null}
            {/* Desar substitueix la llista: sense haver-la llegida, els esborraria tots. */}
            {teams.data === undefined ? (
              noLlegida(teams) ? (
                <LecturaFallida query={teams} className="mt-5" />
              ) : (
                <Skeleton className="mt-5">
                  <SkeletonBar w="w-full" h="h-[56px]" />
                </Skeleton>
              )
            ) : (
              <>
                <div className="mt-5 grid grid-cols-1 gap-4">
                  {names.map((n, i) => (
                    <div key={n.id ?? `nou-${String(i)}`} className="flex items-center gap-3">
                      <input
                        type="text"
                        value={n.nom}
                        maxLength={40}
                        aria-label={t('junta.gimcana.teamLabel', { n: i + 1 })}
                        placeholder={t('junta.gimcana.teamLabel', { n: i + 1 })}
                        onChange={(e) => {
                          const next = [...names]
                          next[i] = { ...n, nom: e.target.value }
                          setTeamNames(next)
                        }}
                        className={`${INPUT_BOX} min-w-0 flex-1`}
                      />
                      {/* Surt de la llista ara i s'esborra en desar, i només si no
                      té cap foto. La gent dels altres equips no es mou. */}
                      <button
                        type="button"
                        aria-label={t('junta.gimcana.removeTeam', { n: i + 1 })}
                        onClick={() => {
                          setTeamNames(names.filter((_, j) => j !== i))
                        }}
                        className="flex min-h-[44px] min-w-[44px] flex-none items-center justify-center text-2xl text-fg-muted"
                      >
                        <span aria-hidden="true">×</span>
                      </button>
                    </div>
                  ))}
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      setTeamNames([...names, { nom: '' }])
                    }}
                  >
                    {t('junta.gimcana.addTeam')}
                  </Button>
                </div>
                {orphaned > 0 ? (
                  <p className="mt-5 text-sm font-bold text-[var(--ds-warning-deep)] [text-wrap:pretty]">
                    {t('junta.gimcana.willOrphan', { count: orphaned })}
                  </p>
                ) : null}
                <Button
                  variant="secondary"
                  className="mt-5"
                  disabled={named.isPending}
                  onClick={() => {
                    named.mutate({ equips: names, orphaned })
                  }}
                >
                  {t('junta.gimcana.saveTeams')}
                </Button>
                {named.data === 'equip_amb_fotos' ? (
                  <p
                    role="alert"
                    className="mt-5 text-md font-bold text-warning [text-wrap:pretty]"
                  >
                    {t('junta.gimcana.teamHasPhotos')}
                  </p>
                ) : null}
                <DoneLine
                  className="mt-5"
                  message={
                    named.data !== 'desats' || teamNames !== null
                      ? null
                      : (named.variables?.orphaned ?? 0) > 0
                        ? t('junta.gimcana.teamsSavedOrphaned', {
                            count: named.variables?.orphaned ?? 0,
                          })
                        : t('junta.gimcana.teamsSaved')
                  }
                />
                {named.isError ? (
                  <p role="alert" className="mt-5 text-md font-bold text-error [text-wrap:pretty]">
                    {t(errorKey(named.error))}
                  </p>
                ) : null}
              </>
            )}
          </div>
        ) : null}

        {existing !== null &&
        existing.mena_equips !== 'escoles' &&
        chosen === existing.mena_equips ? (
          <NavRow
            to={`/junta/esdeveniment/${id}/gimcana/equips`}
            title={t('junta.gimcana.teamsTitle')}
            sub={
              people.data === undefined
                ? t('junta.gimcana.teamsRowLead')
                : t('junta.gimcana.teamsRowSub', { done: placed, total: people.data.length })
            }
            className="mt-6 border-t"
          />
        ) : null}

        {/* ── les proves ── */}
        <p className="retol-sm mt-10">{t('junta.gimcana.proves')}</p>
        <div className="mt-4 grid grid-cols-1 gap-4">
          {list.map((p, i) => (
            <div key={i} className="flex items-start gap-4">
              <textarea
                rows={2}
                value={p.titol}
                maxLength={120}
                aria-label={t('junta.gimcana.provaLabel', { n: i + 1 })}
                placeholder={t('junta.gimcana.provaPlaceholder')}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') e.preventDefault()
                }}
                onChange={(e) => {
                  const next = [...list]
                  next[i] = { ...p, titol: e.target.value }
                  setProves(next)
                }}
                className={`${INPUT_BOX} min-w-0 flex-1 resize-none [field-sizing:content]`}
              />
              <input
                type="number"
                min={0}
                max={100}
                aria-label={t('junta.gimcana.provaPuntsLabel', { n: i + 1 })}
                value={p.punts}
                onChange={(e) => {
                  const next = [...list]
                  next[i] = { ...p, punts: Number(e.target.value) }
                  setProves(next)
                }}
                className={`${INPUT_BOX} tabular w-[68px] flex-none px-2 text-center`}
              />
            </div>
          ))}
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setProves([...list, { titol: '', descripcio: '', punts: 10, ordre: list.length + 1 }])
            }}
          >
            {t('junta.gimcana.addProva')}
          </Button>
        </div>
        <Button
          className="mt-10"
          disabled={save.isPending || named.isPending || plenes.length === 0 || buida !== -1}
          onClick={() => void desaTot()}
        >
          {t('junta.gimcana.save')}
        </Button>
        {plenes.length === 0 || buida !== -1 ? (
          <p className="mt-4 text-md font-semibold text-fg-secondary [text-wrap:pretty]">
            {buida === -1
              ? t('junta.gimcana.needsProva')
              : t('junta.gimcana.provaEmpty', { n: buida + 1 })}
          </p>
        ) : null}

        {save.isError ? (
          <p role="alert" className="mt-5 text-md font-bold text-error [text-wrap:pretty]">
            {t(errorKey(save.error))}
          </p>
        ) : null}

        <p className="mt-6 text-sm text-fg-muted-lo [text-wrap:pretty]">
          {t('junta.gimcana.publishNote')}
        </p>
      </div>
    </main>
  )
}
