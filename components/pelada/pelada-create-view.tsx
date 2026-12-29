'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useMemo, useRef, useState } from 'react'
import {
  ArrowLeftRight,
  ArrowRight,
  Check,
  Minus,
  Plus,
  Shuffle,
  Trophy,
  UserCheck,
  UserPlus,
  UserX,
  UsersRound,
} from 'lucide-react'
import { FlowHeader } from '@/components/match/flow-header'
import { PeladaDrawStep } from '@/components/pelada/pelada-draw-step'
import { PlayerFormSheet } from '@/components/roster/player-form-sheet'
import { EmptyState } from '@/components/ui/empty-state'
import { PageLoading } from '@/components/ui/page-loading'
import { StarRating } from '@/components/ui/star-rating'
import { StickyFooter } from '@/components/ui/sticky-footer'
import { StrengthSpread } from '@/components/ui/strength-spread'
import { displayName, formatScheduleWhen, plural } from '@/lib/format'
import {
  clampFormation,
  defaultTeamName,
  draftTeamStrength,
  drawDraftTeams,
  formationOptions,
  MAX_PELADA_TEAMS,
  MIN_LINE_PER_TEAM,
  MIN_LINE_PLAYERS,
  MIN_PELADA_TEAMS,
  type DraftDraw,
  type DraftTeam,
} from '@/lib/pelada'
import { useStats } from '@/lib/store'
import { compareByPosition, POSICAO_SIGLA, playerNivel } from '@/lib/types'
import { cn } from '@/lib/utils'

type CreateStep = 'pelada' | 'players' | 'sorteio' | 'teams'

const STEP_INDEX: Record<CreateStep, number> = { players: 1, pelada: 2, sorteio: 3, teams: 4 }
const STEP_LABELS = ['Confirmações', 'Pelada', 'Sorteio', 'Times'] as const

const PELADA_RULES = [
  'Quem fizer 2 gols primeiro ganha e fica; vencendo aos 10 minutos também ganha.',
  'Empate no tempo pode ir para os pênaltis.',
  'Quem perde vai para o fim da fila; em empate sem pênaltis, os dois saem.',
  'Goleiros não são de ninguém: são coringas e revezam para quem está em quadra.',
  'Cada equipe tem pelo menos 5 jogadores de linha, mais o goleiro coringa.',
]

const LAST_FORMATION_KEY = 'pelada-bom-de-bola.ultima-formacao'

export function PeladaCreateView() {
  const router = useRouter()
  const { hydrated, players, confirmedIds, absentIds, schedules, setAttendance, addPlayer, createPelada, isAdmin } = useStats()
  const [step, setStep] = useState<CreateStep>('players')
  const [scheduleId, setScheduleId] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [teamCount, setTeamCount] = useState(4)
  const [perTeam, setPerTeam] = useState(5)
  const [formationTouched, setFormationTouched] = useState(false)
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [draftTeams, setDraftTeams] = useState<DraftTeam[] | null>(null)
  const [draw, setDraw] = useState<DraftDraw | null>(null)
  const [addOpen, setAddOpen] = useState(false)
  const preselectedRef = useRef(false)

  // Quem confirmou presença já entra pré-selecionado ao criar a pelada.
  useEffect(() => {
    if (!hydrated || preselectedRef.current) return
    preselectedRef.current = true
    const rosterIds = new Set(players.map((player) => player.id))
    setSelectedIds(confirmedIds.filter((id) => rosterIds.has(id)))
  }, [hydrated, players, confirmedIds])

  // Vindo de um agendamento ("Começar esta pelada"): aproveita nome e data.
  useEffect(() => {
    try {
      const id = new URLSearchParams(window.location.search).get('agendamento')
      if (id) setScheduleId(id)
    } catch {
      // Sem parâmetro: criação comum, sem agendamento.
    }
  }, [])

  const schedule = schedules.find((item) => item.id === scheduleId) ?? null
  const scheduleNameRef = useRef<string | null>(null)
  useEffect(() => {
    if (schedule && scheduleNameRef.current !== schedule.id) {
      scheduleNameRef.current = schedule.id
      setName((prev) => prev || schedule.name)
    }
  }, [schedule])

  // Lembra a última formação usada como sugestão inicial.
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(LAST_FORMATION_KEY)
      if (!raw) return
      const saved = JSON.parse(raw) as { teams?: number; perTeam?: number }
      if (saved.teams) setTeamCount(Math.min(MAX_PELADA_TEAMS, Math.max(MIN_PELADA_TEAMS, saved.teams)))
      if (saved.perTeam) setPerTeam(Math.max(MIN_LINE_PER_TEAM, saved.perTeam))
    } catch {
      // Sem formação salva: segue com o padrão.
    }
  }, [])

  // Quem for marcado como ausente sai da seleção na hora e não entra no sorteio.
  useEffect(() => {
    if (absentIds.length === 0) return
    setSelectedIds((prev) => prev.filter((id) => !absentIds.includes(id)))
  }, [absentIds])

  const roster = useMemo(
    () =>
      [...players].sort((a, b) => compareByPosition(a, b, displayName(a), displayName(b))),
    [players],
  )

  const selectedPlayers = useMemo(
    () =>
      players
        .filter((player) => selectedIds.includes(player.id))
        .map((player) => ({
          id: player.id,
          name: displayName(player),
          posicao: player.posicao,
          nivel: playerNivel(player),
        })),
    [players, selectedIds],
  )

  if (!hydrated) return <PageLoading />

  const canContinueName = name.trim().length > 0
  const linePlayers = selectedPlayers.filter((player) => player.posicao !== 'Goleiro')
  const goalkeeperPlayers = selectedPlayers.filter((player) => player.posicao === 'Goleiro')
  const options = formationOptions(linePlayers.length)
  // Formação efetiva: a desejada (salva ou escolhida) ajustada ao que cabe em
  // quem confirmou, sempre com pelo menos 5 de linha por equipe + goleiro.
  // Se alguém desconfirmar, ela encolhe sem travar; se voltar, restaura.
  const formation = clampFormation(linePlayers.length, teamCount, perTeam)
  const effectiveTeamCount = formation.teams
  const effectivePerTeam = formation.perTeam
  const reservesCount = formation.reserves
  const missingLinePlayers = Math.max(0, MIN_LINE_PLAYERS - linePlayers.length)
  const maxTeamsAllowed =
    linePlayers.length >= MIN_LINE_PLAYERS
      ? Math.min(MAX_PELADA_TEAMS, Math.floor(linePlayers.length / MIN_LINE_PER_TEAM))
      : MIN_PELADA_TEAMS
  const maxPerTeamAllowed =
    linePlayers.length >= MIN_LINE_PLAYERS
      ? Math.floor(linePlayers.length / effectiveTeamCount)
      : MIN_LINE_PER_TEAM
  const canBuildTeams = linePlayers.length >= MIN_LINE_PLAYERS
  const hasPositions = selectedPlayers.some((player) => player.posicao)

  function chooseFormation(teams: number, per: number) {
    const next = clampFormation(linePlayers.length, teams, per)
    setTeamCount(next.teams)
    setPerTeam(next.perTeam)
    setFormationTouched(true)
    try {
      window.localStorage.setItem(LAST_FORMATION_KEY, JSON.stringify({ teams: next.teams, perTeam: next.perTeam }))
    } catch {
      // Sem localStorage: a escolha vale só para esta pelada.
    }
  }

  const teamNames = draftTeams?.map((team, index) => team.name.trim() || defaultTeamName(index)) ?? []
  const hasEmptyTeam = draftTeams?.some((team) => team.roster.length < MIN_LINE_PER_TEAM) ?? false
  const hasDuplicateNames =
    teamNames.length > 0 &&
    new Set(teamNames.map((value) => value.toLocaleLowerCase('pt-BR'))).size !== teamNames.length
  const canCreate = draftTeams != null && !hasEmptyTeam && !hasDuplicateNames
  const firstPair =
    draftTeams && draftTeams.length >= 2
      ? `${draftTeams[0].name.trim() || defaultTeamName(0)} x ${draftTeams[1].name.trim() || defaultTeamName(1)}`
      : ''
  const createHint = hasEmptyTeam
    ? `Todos os times precisam de pelo menos ${MIN_LINE_PER_TEAM} jogadores de linha, mais o goleiro coringa.`
    : hasDuplicateNames
      ? 'Use nomes diferentes para cada time.'
      : ''

  function goBack() {
    if (step === 'players') {
      router.push('/peladas')
      return
    }
    if (step === 'pelada') {
      setStep('players')
      return
    }
    if (step === 'sorteio') {
      setStep('pelada')
      return
    }
    if (draftTeams) {
      setDraw((prev) => ({
        teams: draftTeams,
        order: draftTeams.flatMap((team, teamIndex) =>
          team.roster.map((member) => ({ playerId: member.id, playerName: member.name, teamIndex })),
        ),
        goalkeepers: prev?.goalkeepers ?? [],
        reserves: prev?.reserves ?? [],
      }))
    }
    setStep('sorteio')
  }

  const backLabel =
    step === 'players'
      ? 'Voltar às peladas'
      : step === 'pelada'
        ? 'Voltar para as confirmações'
        : step === 'sorteio'
          ? 'Voltar para a definição da pelada'
          : 'Voltar para o sorteio'

  function toggleSelected(playerId: string) {
    setSelectedIds((prev) => (prev.includes(playerId) ? prev.filter((id) => id !== playerId) : [...prev, playerId]))
  }

  function startDraw() {
    if (!canBuildTeams) return
    setSelectedIds((prev) => prev.filter((id) => !absentIds.includes(id)))
    const next = drawDraftTeams(selectedPlayers, effectiveTeamCount, undefined, effectivePerTeam)
    setDraftTeams(next.teams)
    setDraw(next)
    setStep('sorteio')
  }

  function redraw() {
    if (!canBuildTeams) return
    const next = drawDraftTeams(selectedPlayers, effectiveTeamCount, draftTeams ?? undefined, effectivePerTeam)
    setDraftTeams(next.teams)
    setDraw(next)
    setStep('sorteio')
  }

  function moveToNextTeam(playerId: string) {
    setDraftTeams((prev) => {
      if (!prev || prev.length === 0) return prev
      const fromIndex = prev.findIndex((team) => team.roster.some((member) => member.id === playerId))
      if (fromIndex < 0) return prev
      if (prev[fromIndex].roster.length <= MIN_LINE_PER_TEAM) return prev
      const member = prev[fromIndex].roster.find((item) => item.id === playerId)!
      const toIndex = (fromIndex + 1) % prev.length
      return prev.map((team, index) => {
        if (index === fromIndex) return { ...team, roster: team.roster.filter((item) => item.id !== playerId) }
        if (index === toIndex) return { ...team, roster: [...team.roster, member] }
        return team
      })
    })
  }

  function renameDraftTeam(key: string, value: string) {
    setDraftTeams((prev) =>
      prev ? prev.map((team) => (team.key === key ? { ...team, name: value } : team)) : prev,
    )
  }

  function handleCreate() {
    if (!draftTeams || !canCreate) return
    const created = createPelada({
      name: name.trim(),
      ...(schedule ? { schedule } : {}),
      teams: draftTeams.map((team, index) => ({
        name: team.name.trim() || defaultTeamName(index),
        roster: team.roster.map((member) => ({ id: member.id, name: member.name })),
      })),
      goalkeepers: (draw?.goalkeepers ?? []).map((gk) => ({ id: gk.id, name: gk.name })),
      formation: { teams: effectiveTeamCount, perTeam: effectivePerTeam, reserves: draw?.reserves.length ?? reservesCount },
    })
    if (created) router.push(`/peladas/${created.id}`)
  }

  return (
    <main className="min-h-dvh">
      <div className="mx-auto w-full max-w-[720px] px-5">
        <FlowHeader
          step={STEP_INDEX[step]}
          steps={STEP_LABELS}
          stepsLabel="Etapas da pelada"
          onBack={goBack}
          backLabel={backLabel}
        />

        {step === 'pelada' ? (
          <div className="pb-36">
            <h1 className="mt-3 text-[27px] font-extrabold leading-[1.1] tracking-[-0.025em] text-balance text-navy">
              Como vai ser a pelada?
            </h1>
            <p className="mt-2 max-w-[44ch] text-[14.5px] leading-relaxed text-subtle">
              Com quem confirmou, defina quantas equipes dá para fazer pelo seu critério. Goleiros ficam
              fora da conta, como coringas.
            </p>
            <p className="mt-3 rounded-2xl bg-sky/50 px-4 py-3 text-[13px] font-semibold leading-snug text-subtle ring-1 ring-brand/15">
              {plural(linePlayers.length, 'jogador de linha confirmado', 'jogadores de linha confirmados')}
              {goalkeeperPlayers.length > 0
                ? ` e ${plural(goalkeeperPlayers.length, 'goleiro coringa', 'goleiros coringas')} (${goalkeeperPlayers.map((gk) => gk.name).join(', ')})`
                : ' e nenhum goleiro confirmado'}
              {schedule
                ? ` · agendada para ${formatScheduleWhen(schedule.startsAt)}${schedule.location ? ` · ${schedule.location}` : ''}`
                : ''}
              . Voltando, você ajusta quem vai e as possibilidades recalculam.
            </p>

            <label
              htmlFor="pelada-name"
              className="mt-6 block text-[11px] font-bold uppercase tracking-[0.18em] text-subtle"
            >
              Nome da pelada
            </label>
            <input
              id="pelada-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              maxLength={40}
              autoComplete="off"
              placeholder="Ex.: Pelada de quinta"
              className="mt-2 h-14 w-full rounded-2xl bg-card px-4 text-[16px] font-bold text-navy shadow-card ring-1 ring-border outline-none transition placeholder:font-semibold placeholder:text-subtle/60 focus:ring-2 focus:ring-brand"
            />

            <section
              aria-label="Possibilidades de formação"
              className="mt-6 rounded-[24px] bg-card p-4 shadow-card sm:p-5"
            >
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-subtle">
                Regra de montagem
              </p>
              <p className="mt-1.5 text-[14px] leading-snug text-subtle">
                {plural(linePlayers.length, 'jogador de linha selecionado', 'jogadores de linha selecionados')}
                {goalkeeperPlayers.length > 0
                  ? ` e ${plural(goalkeeperPlayers.length, 'goleiro coringa', 'goleiros coringas')} (${goalkeeperPlayers.map((gk) => gk.name).join(', ')})`
                  : ' e nenhum goleiro selecionado — a montagem segue assim mesmo, sem travar'}
                . Escolha uma possibilidade ou ajuste na mão:
              </p>

              {options.length > 0 ? (
                <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                  {options.slice(0, 6).map((option) => {
                    const active = effectiveTeamCount === option.teams && effectivePerTeam === option.perTeam
                    return (
                      <button
                        key={`${option.teams}x${option.perTeam}`}
                        type="button"
                        aria-pressed={active}
                        onClick={() => chooseFormation(option.teams, option.perTeam)}
                        className={cn(
                          'rounded-2xl px-3 py-3 text-left transition active:scale-[0.98]',
                          active
                            ? 'gradient-primary text-white shadow-card'
                            : 'bg-muted text-ink hover:bg-sky',
                        )}
                      >
                        <span className="block text-[16px] font-extrabold leading-tight">
                          {option.teams} times de {option.perTeam} + goleiro
                        </span>
                        <span className={cn('mt-0.5 block text-[12px] font-semibold', active ? 'text-white/80' : 'text-subtle')}>
                          {option.reserves === 0
                            ? 'ninguém de fora'
                            : `${plural(option.reserves, 'reserva', 'reservas')} de fora`}
                        </span>
                      </button>
                    )
                  })}
                </div>
              ) : (
                <p className="mt-3 rounded-2xl bg-red-50 px-4 py-3 text-[13.5px] font-semibold leading-snug text-red-800 ring-1 ring-red-200" role="alert">
                  Faltam {plural(missingLinePlayers, 'jogador de linha', 'jogadores de linha')} para
                  fechar 2 times de {MIN_LINE_PER_TEAM} + goleiro. Cada equipe tem pelo menos{' '}
                  {MIN_LINE_PER_TEAM} de linha, então volte às confirmações e selecione mais gente.
                </p>
              )}

              <div className="mt-4 grid grid-cols-2 gap-2.5">
                <div className="flex items-center justify-between gap-2 rounded-2xl bg-muted px-3 py-2">
                  <span className="text-[12px] font-bold uppercase tracking-wide text-subtle">Equipes</span>
                  <span className="flex items-center gap-1.5">
                    <button
                      type="button"
                      aria-label="Diminuir equipes"
                      disabled={!canBuildTeams || effectiveTeamCount <= MIN_PELADA_TEAMS}
                      onClick={() => chooseFormation(effectiveTeamCount - 1, effectivePerTeam)}
                      className="grid size-10 place-items-center rounded-full bg-card text-ink transition hover:bg-sky active:scale-95 disabled:pointer-events-none disabled:opacity-35"
                    >
                      <Minus className="size-4" aria-hidden="true" />
                    </button>
                    <output className="w-7 text-center text-[19px] font-extrabold tabular-nums text-navy">{effectiveTeamCount}</output>
                    <button
                      type="button"
                      aria-label="Aumentar equipes"
                      disabled={!canBuildTeams || effectiveTeamCount >= maxTeamsAllowed}
                      onClick={() => chooseFormation(effectiveTeamCount + 1, effectivePerTeam)}
                      className="grid size-10 place-items-center rounded-full bg-card text-ink transition hover:bg-sky active:scale-95 disabled:pointer-events-none disabled:opacity-35"
                    >
                      <Plus className="size-4" aria-hidden="true" />
                    </button>
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2 rounded-2xl bg-muted px-3 py-2">
                  <span className="text-[12px] font-bold uppercase tracking-wide text-subtle">Por equipe</span>
                  <span className="flex items-center gap-1.5">
                    <button
                      type="button"
                      aria-label="Diminuir pessoas por equipe"
                      disabled={!canBuildTeams || effectivePerTeam <= MIN_LINE_PER_TEAM}
                      onClick={() => chooseFormation(effectiveTeamCount, effectivePerTeam - 1)}
                      className="grid size-10 place-items-center rounded-full bg-card text-ink transition hover:bg-sky active:scale-95 disabled:pointer-events-none disabled:opacity-35"
                    >
                      <Minus className="size-4" aria-hidden="true" />
                    </button>
                    <output className="w-7 text-center text-[19px] font-extrabold tabular-nums text-navy">{effectivePerTeam}</output>
                    <button
                      type="button"
                      aria-label="Aumentar pessoas por equipe"
                      disabled={!canBuildTeams || effectivePerTeam >= maxPerTeamAllowed}
                      onClick={() => chooseFormation(effectiveTeamCount, effectivePerTeam + 1)}
                      className="grid size-10 place-items-center rounded-full bg-card text-ink transition hover:bg-sky active:scale-95 disabled:pointer-events-none disabled:opacity-35"
                    >
                      <Plus className="size-4" aria-hidden="true" />
                    </button>
                  </span>
                </div>
              </div>
              <p className="mt-3 text-[12.5px] font-semibold text-subtle" aria-live="polite">
                Formação escolhida: {effectiveTeamCount} equipes de {effectivePerTeam} de linha + goleiro
                {reservesCount > 0
                  ? ` · ${plural(reservesCount, 'jogador fica', 'jogadores ficam')} de reserva no sorteio`
                  : ' · todo mundo de linha entra'}
                {goalkeeperPlayers.length > 0
                  ? ` · ${plural(goalkeeperPlayers.length, 'goleiro coringa revezando', 'goleiros coringas revezando')}`
                  : ''}
                {!formationTouched ? ' · sugestão da última pelada, ajuste se quiser' : ''}
              </p>
            </section>


            <section
              aria-label="Regra da pelada"
              className="mt-5 rounded-[24px] bg-sky/50 p-4 ring-1 ring-brand/15 sm:p-5"
            >
              <p className="text-[10.5px] font-bold uppercase tracking-[0.18em] text-brand">Regra da pelada</p>
              <p className="mt-1.5 text-[17px] font-extrabold leading-tight text-navy">Quem ganha fica</p>
              <ul className="mt-3 flex flex-col gap-1.5">
                {PELADA_RULES.map((rule) => (
                  <li key={rule} className="flex gap-2 text-[13px] leading-snug text-subtle">
                    <span aria-hidden="true" className="mt-1.5 size-1.5 shrink-0 rounded-full bg-brand" />
                    <span>{rule}</span>
                  </li>
                ))}
              </ul>
            </section>

            <StickyFooter>
              {!canContinueName ? (
                <p className="mb-2 text-center text-[12.5px] font-medium text-subtle">
                  Dê um nome à pelada para sortear.
                </p>
              ) : !canBuildTeams ? (
                <p className="mb-2 text-center text-[12.5px] font-medium text-subtle">
                  Faltam {plural(missingLinePlayers, 'jogador de linha', 'jogadores de linha')} para
                  fechar 2 times de {MIN_LINE_PER_TEAM} + goleiro: volte e selecione mais gente.
                </p>
              ) : (
                <p className="mb-2 text-center text-[12.5px] font-medium text-subtle">
                  {effectiveTeamCount} times de {effectivePerTeam} + goleiro
                  {reservesCount > 0 ? ` · ${plural(reservesCount, 'reserva', 'reservas')}` : ' · ninguém de fora'}
                  {hasPositions ? ' · sorteio por posição e estrelas' : ' · sorteio equilibrado pelas estrelas'}
                </p>
              )}
              <button
                type="button"
                disabled={!canContinueName || !canBuildTeams}
                onClick={startDraw}
                className="gradient-primary flex h-14 w-full items-center justify-center gap-2 rounded-2xl text-[15.5px] font-bold text-white shadow-soft transition hover:brightness-110 active:scale-[0.99] disabled:pointer-events-none disabled:opacity-40"
              >
                <Shuffle className="size-[18px]" aria-hidden="true" />
                Sortear times
              </button>
            </StickyFooter>
          </div>
        ) : null}

        {step === 'players' ? (
          <div className="pb-36">
            <h1 className="mt-3 text-[27px] font-extrabold leading-[1.1] tracking-[-0.025em] text-balance text-navy">
              Quem confirmou e vai jogar?
            </h1>
            <p className="mt-2 max-w-[44ch] text-[14.5px] leading-relaxed text-subtle">
              Primeiro as confirmações: ajuste quem vai entrar em campo. Depois você define quantas
              equipes dá para fazer. Goleiros não são de ninguém: ficam de fora da conta como coringas.
              {confirmedIds.length > 0 ? ' Quem confirmou presença já entrou selecionado.' : ''}
              {absentIds.length > 0
                ? ' Quem está marcado como ausente não entra no sorteio; se chegar, toque em “Chegou”.'
                : ''}
            </p>

            {schedule ? (
              <p className="mt-4 rounded-2xl bg-sky/50 px-4 py-3 text-[13px] font-semibold leading-snug text-subtle ring-1 ring-brand/15">
                Começando <span className="font-extrabold text-navy">{schedule.name}</span>, agendada para{' '}
                <span className="capitalize">{formatScheduleWhen(schedule.startsAt)}</span>
                {schedule.location ? ` · ${schedule.location}` : ''}. Quem confirmou presença já entrou
                selecionado.
              </p>
            ) : null}

            <div className="mt-6 flex items-center justify-between gap-3">
              <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-subtle">Jogadores</span>
              <span
                aria-live="polite"
                className={cn(
                  'rounded-full px-3 py-1.5 text-[12px] font-bold tabular-nums transition-colors',
                  selectedPlayers.length > 0 ? 'bg-sky text-brand' : 'bg-muted text-subtle',
                )}
              >
                {plural(selectedPlayers.length, 'selecionado', 'selecionados')}
              </span>
            </div>

            {roster.length === 0 ? (
              <div className="mt-3 rounded-[28px] bg-card shadow-card">
                <EmptyState
                  icon={<UsersRound className="size-6" strokeWidth={1.9} />}
                  title="Elenco vazio"
                  description="Cadastre o primeiro jogador para montar os times da pelada."
                />
              </div>
            ) : (
              <ul className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {roster.map((player) => {
                  const isAbsent = absentIds.includes(player.id)
                  const active = !isAbsent && selectedIds.includes(player.id)
                  const name = displayName(player)
                  if (isAbsent) {
                    return (
                      <li
                        key={player.id}
                        className="rounded-2xl bg-red-50 p-2 opacity-80 shadow-card ring-1 ring-red-200"
                      >
                        <p className="flex min-h-9 items-center gap-2 px-1.5 text-[14px] font-bold text-ink">
                          <UserX className="size-4 shrink-0 text-red-700" aria-hidden="true" />
                          <span className="truncate line-through decoration-red-400 decoration-2">{name}</span>
                          <span className="ml-auto shrink-0 rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-red-700">
                            ausente
                          </span>
                        </p>
                        {isAdmin ? (
                          <button
                            type="button"
                            onClick={() => {
                              setAttendance(player.id, 'confirmed')
                              toggleSelected(player.id)
                            }}
                            aria-label={`${name} chegou: tirar de ausente e selecionar`}
                            className="mt-1 flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-brand text-[12.5px] font-bold text-white transition hover:brightness-110 active:scale-95"
                          >
                            <UserCheck className="size-4" aria-hidden="true" />
                            Chegou
                          </button>
                        ) : null}
                      </li>
                    )
                  }
                  return (
                    <li key={player.id} className="relative">
                      <button
                        type="button"
                        aria-pressed={active}
                        onClick={() => toggleSelected(player.id)}
                        className={cn(
                          'flex h-13 w-full items-center gap-2.5 rounded-2xl px-3.5 text-left text-[14.5px] font-bold transition active:scale-[0.98]',
                          isAdmin && 'pr-13',
                          active
                            ? 'gradient-primary text-white shadow-card'
                            : 'bg-card text-ink shadow-card ring-1 ring-border/70 hover:bg-sky/60',
                        )}
                      >
                        <span
                          className={cn(
                            'grid size-5 shrink-0 place-items-center rounded-full border-2 transition-colors',
                            active ? 'border-white bg-white text-brand' : 'border-border text-transparent',
                          )}
                          aria-hidden="true"
                        >
                          <Check className="size-3" strokeWidth={3.5} />
                        </span>
                        <span className="truncate">{name}</span>
                      </button>
                      {isAdmin ? (
                        <button
                          type="button"
                          aria-label={`Marcar ${name} como ausente: faltou`}
                          title="Faltou"
                          onClick={() => setAttendance(player.id, 'absent')}
                          className={cn(
                            'absolute right-1.5 top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-full transition active:scale-90',
                            active ? 'bg-white/15 text-white' : 'bg-red-50 text-red-700 ring-1 ring-red-200',
                          )}
                        >
                          <UserX className="size-4" aria-hidden="true" />
                        </button>
                      ) : null}
                    </li>
                  )
                })}
              </ul>
            )}


            <button
              type="button"
              onClick={() => {
                if (!isAdmin) {
                  router.push('/admin?voltar=/peladas/novo')
                  return
                }
                setAddOpen(true)
              }}
              className="mt-3 flex h-13 w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-brand/30 text-[14px] font-bold text-brand transition hover:border-brand/60 hover:bg-sky/50 active:scale-[0.99]"
            >
              <UserPlus className="size-[18px]" aria-hidden="true" />
              {isAdmin ? 'Adicionar novo jogador' : 'Adicionar novo jogador (só admin)'}
            </button>

            <StickyFooter>
              {linePlayers.length < MIN_LINE_PLAYERS ? (
                <p className="mb-2 text-center text-[12.5px] font-medium text-subtle">
                  Faltam {plural(missingLinePlayers, 'jogador de linha', 'jogadores de linha')} para
                  fechar 2 times de {MIN_LINE_PER_TEAM} + goleiro (goleiros não entram na conta).
                </p>
              ) : (
                <p className="mb-2 text-center text-[12.5px] font-medium text-subtle">
                  {plural(linePlayers.length, 'jogador de linha', 'jogadores de linha')}
                  {goalkeeperPlayers.length > 0
                    ? ` · ${plural(goalkeeperPlayers.length, 'goleiro coringa', 'goleiros coringas')}`
                    : ' · nenhum goleiro'}
                  {' — agora defina quantas equipes dá para fazer'}
                </p>
              )}
              <button
                type="button"
                disabled={selectedPlayers.length === 0}
                onClick={() => setStep('pelada')}
                className="gradient-primary flex h-14 w-full items-center justify-center gap-2 rounded-2xl text-[15.5px] font-bold text-white shadow-soft transition hover:brightness-110 active:scale-[0.99] disabled:pointer-events-none disabled:opacity-40"
              >
                Definir as equipes
                <ArrowRight className="size-[18px]" aria-hidden="true" />
              </button>
            </StickyFooter>

            <PlayerFormSheet
              open={addOpen}
              onClose={() => setAddOpen(false)}
              onSubmit={(input) => {
                const created = addPlayer(input)
                toggleSelected(created.id)
                setAddOpen(false)
              }}
            />
          </div>
        ) : null}

        {step === 'sorteio' && draw ? (
          <PeladaDrawStep
            teams={draw.teams}
            order={draw.order}
            goalkeepers={draw.goalkeepers}
            reserves={draw.reserves}
            onRedraw={redraw}
            onConfirm={() => setStep('teams')}
          />
        ) : null}

        {step === 'teams' && draftTeams ? (
          <div className="pb-36">
            <h1 className="mt-3 text-[27px] font-extrabold leading-[1.1] tracking-[-0.025em] text-balance text-navy">
              Confira os times
            </h1>
            <p className="mt-2 max-w-[46ch] text-[14.5px] leading-relaxed text-subtle">
              Edite os nomes ou toque em um jogador para passá-lo para o próximo time. Goleiros são
              coringas, sem time, e revezam para quem está em quadra.
            </p>

            <div className="mt-6 flex items-center justify-between gap-3 text-[11px] font-bold uppercase tracking-[0.16em] text-subtle">
              <span>{plural(selectedPlayers.length, 'jogador convocado', 'jogadores convocados')}</span>
              <button
                type="button"
                onClick={redraw}
                className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-brand transition hover:brightness-110 active:scale-95"
              >
                <Shuffle className="size-3.5" aria-hidden="true" />
                Sortear de novo
              </button>
            </div>

            <StrengthSpread className="mt-3" rosters={draftTeams.map((team) => team.roster)} />

            {draw && (draw.goalkeepers.length > 0 || draw.reserves.length > 0) ? (
              <section aria-label="Goleiros coringas e reservas" className="mt-3 rounded-[24px] bg-card p-4 shadow-card sm:p-5">
                {draw.goalkeepers.length > 0 ? (
                  <p className="text-[13.5px] leading-snug text-subtle">
                    <span className="font-extrabold text-navy">Goleiros coringas (de ninguém):</span>{' '}
                    {draw.goalkeepers.map((gk) => gk.name).join(', ')} — revezam para os dois lados.
                  </p>
                ) : (
                  <p className="text-[13.5px] leading-snug text-subtle">
                    Sem goleiro coringa nesta pelada: quem estiver em quadra se vira no gol.
                  </p>
                )}
                {draw.reserves.length > 0 ? (
                  <p className="mt-2 text-[13.5px] leading-snug text-subtle">
                    <span className="font-extrabold text-navy">Reservas de fora:</span>{' '}
                    {draw.reserves.map((player) => player.name).join(', ')} — sortear de novo pode trocar
                    quem fica de fora.
                  </p>
                ) : null}
              </section>
            ) : null}

            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {draftTeams.map((team, index) => {
                const isA = index % 2 === 0
                const nextIndex = (index + 1) % draftTeams.length
                const nextName = draftTeams[nextIndex]?.name.trim() || defaultTeamName(nextIndex)
                const label = team.name.trim() || defaultTeamName(index)
                return (
                  <section
                    key={team.key}
                    aria-label={`${label} — jogadores do time`}
                    className="overflow-hidden rounded-[26px] bg-card shadow-card"
                  >
                    <div className={cn('px-4 pb-4 pt-3.5 sm:px-5', isA ? 'gradient-team-a' : 'gradient-team-b')}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10.5px] font-bold uppercase tracking-[0.18em] text-white/65">
                          Time {index + 1}
                        </span>
                        <span className="flex items-center gap-1.5">
                          <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-bold tabular-nums text-white">
                            Força {draftTeamStrength(team.roster)}
                          </span>
                          <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-bold tabular-nums text-white">
                            {plural(team.roster.length, 'jogador', 'jogadores')}
                          </span>
                        </span>
                      </div>
                      <div className="mt-2 flex items-center gap-2">
                        <input
                          value={team.name}
                          onChange={(event) => renameDraftTeam(team.key, event.target.value)}
                          maxLength={18}
                          aria-label={`Nome do time ${index + 1}`}
                          placeholder={defaultTeamName(index)}
                          autoComplete="off"
                          className="min-w-0 flex-1 rounded-lg border-b border-white/30 bg-transparent pb-1 text-[18px] font-extrabold text-white outline-none transition placeholder:text-white/45 focus:border-white"
                        />
                      </div>
                    </div>
                    <ul className="divide-y divide-border">
                      {[...team.roster]
                        .sort((a, b) => compareByPosition(a, b, a.name, b.name))
                        .map((member) => (
                        <li key={member.id}>
                          <button
                            type="button"
                            onClick={() => moveToNextTeam(member.id)}
                            aria-label={`Passar ${member.name} para o ${nextName}`}
                            className="flex w-full items-center justify-between gap-2 px-4 py-2.5 text-left transition hover:bg-sky/40 active:bg-sky/70 sm:px-5"
                          >
                            <span className="truncate text-[14px] font-semibold text-ink">{member.name}</span>
                            <StarRating size="sm" value={playerNivel(member)} label={member.name} className="shrink-0" />
                            {member.posicao ? (
                              <span className="ml-auto shrink-0 rounded-md bg-muted px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.06em] text-subtle">
                                {POSICAO_SIGLA[member.posicao]}
                              </span>
                            ) : null}
                            <ArrowLeftRight className="size-4 shrink-0 text-subtle/70" aria-hidden="true" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  </section>
                )
              })}
            </div>

            <StickyFooter>
              {createHint ? (
                <p className="mb-2 text-center text-[12.5px] font-medium text-subtle">{createHint}</p>
              ) : (
                <p className="mb-2 text-center text-[12.5px] font-medium text-subtle">
                  Começam em campo: {firstPair}
                </p>
              )}
              <button
                type="button"
                disabled={!canCreate}
                onClick={handleCreate}
                className="gradient-primary flex h-14 w-full items-center justify-center gap-2 rounded-2xl text-[15.5px] font-bold text-white shadow-soft transition hover:brightness-110 active:scale-[0.99] disabled:pointer-events-none disabled:opacity-40"
              >
                <Trophy className="size-[18px]" aria-hidden="true" />
                Criar pelada
              </button>
            </StickyFooter>
          </div>
        ) : null}
      </div>
    </main>
  )
}
