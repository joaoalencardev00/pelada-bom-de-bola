'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { Check, ChevronLeft, Flag, Minus, Pause, Play, Repeat, RotateCcw, Timer, Trophy, Undo2, Volleyball, X } from 'lucide-react'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { Modal } from '@/components/ui/modal'
import { SectionLabel } from '@/components/ui/section-label'
import { StickyFooter } from '@/components/ui/sticky-footer'
import { currentElapsedMs, currentMinute, formatClock, formatShortDate, initials, timerRemainingMs, timerTargetMs } from '@/lib/format'
import { eventScore, getTeam, nextPenaltyTeam, otherTeamId, penaltyScore, penaltyWinnerId, teamLabel } from '@/lib/stats'
import { useStats } from '@/lib/store'
import { useNow } from '@/lib/use-now'
import { compareByPosition, PELADA_GOAL_TARGET, type MatchDecidedBy, type TeamId, type TeamPlayer } from '@/lib/types'
import { cn } from '@/lib/utils'
import { EventRow } from './event-row'
import { FlowHeader } from './flow-header'

export function LiveStep() {
  const router = useRouter()
  const { ongoing, peladas, players, undoEvent, addPenaltyKick, undoPenaltyKick, pauseTimer, resumeTimer, resetTimer, finishMatch, isAdmin, serverMode, liveSyncAvailable, clockOffsetMs } =
    useStats()
  const running = ongoing?.timer.runningSince != null
  const now = useNow(Boolean(running))
  const [goalTeam, setGoalTeam] = useState<TeamId | null>(null)
  const [confirmFinish, setConfirmFinish] = useState(false)
  const [confirmReset, setConfirmReset] = useState(false)
  const [showPenalties, setShowPenalties] = useState(false)
  const [penaltyPlayerId, setPenaltyPlayerId] = useState<string | null>(null)
  const alertedForRef = useRef<string | null>(null)

  if (!ongoing) return null

  const [teamA, teamB] = ongoing.teams
  const score = eventScore(ongoing.events)
  const serverNow = now + clockOffsetMs
  const elapsed = currentElapsedMs(ongoing.timer, serverNow)
  const remaining = timerRemainingMs(ongoing.timer, serverNow)
  const overtime = remaining < 0
  const targetMinutes = Math.round(timerTargetMs(ongoing.timer) / 60000)
  const timeline = [...ongoing.events].reverse()
  const pelada =
    ongoing.pelada && peladas.some((item) => item.id === ongoing.pelada!.peladaId) ? ongoing.pelada : null

  const posicaoById = new Map(players.map((player) => [player.id, player.posicao]))
  const byPosition = (a: TeamPlayer, b: TeamPlayer) =>
    compareByPosition({ posicao: posicaoById.get(a.id) }, { posicao: posicaoById.get(b.id) }, a.name, b.name)

  // Regra do modo pelada: 2 gols primeiro ganha; vencendo aos 10 min ganha;
  // empate no tempo pode ir para os pênaltis.
  const goalWinner =
    pelada && (score.a >= PELADA_GOAL_TARGET || score.b >= PELADA_GOAL_TARGET)
      ? score.a >= PELADA_GOAL_TARGET
        ? teamA
        : teamB
      : null
  const penalties = ongoing.penalties ?? []
  const penScore = penaltyScore(penalties)
  const penWinnerSide = penaltyWinnerId(penalties)
  const penWinner = penWinnerSide ? getTeam(ongoing.teams, penWinnerSide) : null
  const nextPenTeam = getTeam(ongoing.teams, nextPenaltyTeam(penalties))
  const timeUp = remaining <= 0
  const timeWinner = pelada && timeUp && !goalWinner && score.a !== score.b ? (score.a > score.b ? teamA : teamB) : null
  const tiedAtTime = Boolean(pelada && timeUp && !goalWinner && score.a === score.b)
  const penaltiesOpen = showPenalties || penalties.length > 0
  const decidedBy: MatchDecidedBy = penWinner
    ? 'penalties'
    : goalWinner
      ? 'goals'
      : timeWinner
        ? 'time'
        : 'manual'

  function finishNow() {
    const match = finishMatch(decidedBy)
    if (match) router.push(`/resumo/${match.id}`)
  }

  // Fim de jogo por 2 gols ou pênaltis decididos: para o cronômetro na hora
  // (só o admin consegue pausar; nos outros aparelhos o aviso aparece igual).
  useEffect(() => {
    if ((goalWinner || penWinner) && running && isAdmin) pauseTimer()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [goalWinner?.id, penWinner?.id, running, isAdmin])

  // Apito ao zerar os 10 minutos: som curto e vibração, uma vez por partida.
  // Não encerra sozinho — quem decide é o admin no botão de encerrar.
  useEffect(() => {
    if (!overtime || !running) return
    if (alertedForRef.current === ongoing.id) return
    alertedForRef.current = ongoing.id
    try {
      navigator.vibrate?.([200, 100, 200, 100, 400])
    } catch {
      // Sem vibração neste aparelho: o aviso visual continua valendo.
    }
    try {
      const AudioCtor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
      if (AudioCtor) {
        const ctx = new AudioCtor()
        ;[0, 0.35, 0.7].forEach((delay) => {
          const osc = ctx.createOscillator()
          const gain = ctx.createGain()
          osc.frequency.value = 880
          gain.gain.value = 0.15
          osc.connect(gain).connect(ctx.destination)
          osc.start(ctx.currentTime + delay)
          osc.stop(ctx.currentTime + delay + 0.25)
        })
      }
    } catch {
      // Navegador bloqueou o som: o aviso visual continua valendo.
    }
  }, [overtime, running, ongoing.id])

  return (
    <div className="pb-36">
      <FlowHeader
        step={3}
        context={
          pelada ? { eyebrow: `Pelada · Jogo ${pelada.number}`, title: pelada.peladaName } : undefined
        }
        onBack={() => router.push(pelada ? `/peladas/${pelada.peladaId}` : '/')}
        backLabel={pelada ? 'Voltar à pelada' : 'Sair e continuar a partida depois'}
      />

      <section
        aria-label="Placar ao vivo"
        className="gradient-hero relative mt-3 overflow-hidden rounded-[28px] p-5 text-white shadow-soft"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-24 size-60 rounded-full border border-white/10"
        />
        <div className="relative">
          <div className="flex items-center justify-between gap-3 text-[10.5px] font-bold uppercase tracking-[0.18em] text-white/65">
            <span className="flex items-center gap-2">
              <span
                className={cn('size-2 rounded-full bg-white', running && 'motion-safe:animate-pulse')}
                aria-hidden="true"
              />
              {running ? 'Ao vivo' : 'Cronômetro pausado'}
            </span>
            <span>{formatShortDate(ongoing.startedAt ?? ongoing.createdAt)}</span>
          </div>

          <div className="mt-4 grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-end gap-2">
            <div className="min-w-0">
              <p className="truncate text-[14px] font-bold text-white/85">{teamLabel(teamA)}</p>
              <p
                className="mt-1 text-[56px] font-extrabold leading-[0.9] tracking-[-0.03em] tabular-nums"
                aria-label={`${teamA.name}: ${score.a} gols`}
              >
                {score.a}
              </p>
            </div>
            <span className="pb-2.5 text-[20px] font-extrabold text-white/40" aria-hidden="true">
              x
            </span>
            <div className="min-w-0 text-right">
              <p className="truncate text-[14px] font-bold text-white/85">{teamLabel(teamB)}</p>
              <p
                className="mt-1 text-[56px] font-extrabold leading-[0.9] tracking-[-0.03em] tabular-nums"
                aria-label={`${teamB.name}: ${score.b} gols`}
              >
                {score.b}
              </p>
            </div>
          </div>

          <div className="mt-5 flex flex-col items-center gap-2">
            <div
              className={cn(
                'flex items-center gap-2.5 rounded-full py-1.5 pl-4 pr-1.5 ring-1',
                overtime ? 'bg-red-500/25 ring-red-300/50' : 'bg-white/10 ring-white/15',
              )}
            >
              <Timer className="size-4 text-white/65" aria-hidden="true" />
              <span className="text-center" aria-label={overtime ? 'Tempo esgotado, acréscimos' : 'Tempo restante'}>
                <span className="block text-[19px] font-extrabold leading-none tabular-nums">
                  {overtime ? `+${formatClock(-remaining)}` : formatClock(remaining)}
                </span>
                <span className="mt-0.5 block text-[10px] font-bold uppercase tracking-[0.14em] text-white/60">
                  {overtime ? 'acréscimos' : `restam de ${targetMinutes} min`} · jogados {formatClock(elapsed)}
                </span>
              </span>
              {isAdmin ? (
                <>
                  <button
                    type="button"
                    onClick={running ? pauseTimer : resumeTimer}
                    aria-label={running ? 'Pausar cronômetro' : 'Retomar cronômetro'}
                    className="grid size-10 place-items-center rounded-full bg-white/15 text-white transition hover:bg-white/25 active:scale-95"
                  >
                    {running ? (
                      <Pause className="size-4" fill="currentColor" aria-hidden="true" />
                    ) : (
                      <Play className="size-4 translate-x-px" fill="currentColor" aria-hidden="true" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(true)}
                    aria-label="Zerar cronômetro"
                    className="grid size-10 place-items-center rounded-full bg-white/10 text-white/85 transition hover:bg-white/25 active:scale-95"
                  >
                    <RotateCcw className="size-4" aria-hidden="true" />
                  </button>
                </>
              ) : null}
            </div>
            {overtime ? (
              <p className="rounded-full bg-red-500 px-4 py-1.5 text-[12.5px] font-extrabold uppercase tracking-[0.12em] text-white" role="alert">
                Tempo esgotado
              </p>
            ) : null}
            <p className="text-[11px] font-semibold text-white/55">
              {serverMode
                ? liveSyncAvailable
                  ? 'Cronômetro sincronizado pelo servidor — mesmo tempo em qualquer aparelho'
                  : 'Cronômetro neste aparelho — rode a migração do cronômetro para sincronizar'
                : 'Cronômetro salvo neste aparelho, mesmo fechando o app'}
              {isAdmin ? '' : ' · só o admin controla'}
            </p>
          </div>
        </div>
      </section>


      {ongoing.goalkeepers && ongoing.goalkeepers.length > 0 ? (
        <p className="mt-3 text-center text-[12.5px] font-semibold text-subtle">
          <span className="font-extrabold text-navy">Goleiros coringas:</span>{' '}
          {ongoing.goalkeepers.map((gk) => gk.name).join(', ')} — de ninguém, revezando para os dois lados
        </p>
      ) : null}

      {pelada ? (
        <p className="mt-3 text-center text-[12px] font-semibold text-subtle">
          Regra da pelada: quem fizer {PELADA_GOAL_TARGET} gols primeiro ganha e fica · vencendo aos{' '}
          {targetMinutes} min ganha · empate vai para os pênaltis
        </p>
      ) : null}

      {goalWinner ? (
        <section aria-label="Fim de jogo por gols" className="mt-4 rounded-[24px] bg-card p-5 text-center shadow-card ring-1 ring-border/70">
          <span className="mx-auto grid size-12 place-items-center rounded-full bg-sky text-brand">
            <Trophy className="size-6" aria-hidden="true" />
          </span>
          <h2 className="mt-3 text-[19px] font-extrabold text-navy">
            Fim de jogo: {teamLabel(goalWinner)} fez {PELADA_GOAL_TARGET} gols e fica em quadra
          </h2>
          <p className="mx-auto mt-1 max-w-[420px] text-[13px] leading-snug text-subtle">
            Placar {score.a} x {score.b}. O time que perdeu vai para o fim da fila e o próximo entra.
            {isAdmin ? ' Se o gol foi registrado errado, desfaz aqui que o jogo reabre.' : ' Só o admin encerra o jogo.'}
          </p>
          {isAdmin ? (
            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={undoEvent}
                className="flex h-13 items-center justify-center gap-2 rounded-2xl bg-muted text-[14px] font-bold text-ink transition hover:bg-sky active:scale-[0.99]"
              >
                <Undo2 className="size-4" aria-hidden="true" />
                Desfazer gol
              </button>
              <button
                type="button"
                onClick={finishNow}
                className="gradient-primary flex h-13 items-center justify-center gap-2 rounded-2xl text-[14px] font-bold text-white shadow-card transition hover:brightness-110 active:scale-[0.99]"
              >
                <Flag className="size-4" aria-hidden="true" />
                Encerrar e andar a fila
              </button>
            </div>
          ) : null}
        </section>
      ) : null}

      {!goalWinner && timeWinner ? (
        <section aria-label="Tempo esgotado com vencedor" className="mt-4 rounded-[24px] bg-card p-5 text-center shadow-card ring-1 ring-border/70">
          <span className="mx-auto grid size-12 place-items-center rounded-full bg-sky text-brand">
            <Trophy className="size-6" aria-hidden="true" />
          </span>
          <h2 className="mt-3 text-[19px] font-extrabold text-navy">
            Tempo esgotado: {teamLabel(timeWinner)} está vencendo e fica em quadra
          </h2>
          <p className="mx-auto mt-1 max-w-[440px] text-[13px] leading-snug text-subtle">
            Placar {score.a} x {score.b} aos {targetMinutes} minutos. Se deixar passar, os acréscimos
            continuam contando e o encerramento vale pelo placar do momento em que o admin confirmar.
            {isAdmin ? '' : ' Só o admin encerra o jogo.'}
          </p>
          {isAdmin ? (
            <button
              type="button"
              onClick={finishNow}
              className="gradient-primary mt-4 flex h-13 w-full items-center justify-center gap-2 rounded-2xl text-[14.5px] font-bold text-white shadow-card transition hover:brightness-110 active:scale-[0.99]"
            >
              <Flag className="size-4" aria-hidden="true" />
              Encerrar: {teamLabel(timeWinner)} ganha e fica
            </button>
          ) : null}
        </section>
      ) : null}

      {!goalWinner && tiedAtTime && !penaltiesOpen ? (
        <section aria-label="Empate no tempo" className="mt-4 rounded-[24px] bg-card p-5 text-center shadow-card ring-1 ring-border/70">
          <h2 className="text-[19px] font-extrabold text-navy">
            Empate aos {targetMinutes} minutos: {score.a} x {score.b}
          </h2>
          <p className="mx-auto mt-1 max-w-[440px] text-[13px] leading-snug text-subtle">
            Decide nos pênaltis, melhor de 3 cobranças por time, ou encerra empatado e os dois times
            saem para os próximos da fila. Se deixar passar, os acréscimos continuam contando.
            {isAdmin ? '' : ' Só o admin decide.'}
          </p>
          {isAdmin ? (
            <div className="mt-4 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setShowPenalties(true)}
                className="gradient-primary flex h-13 items-center justify-center rounded-2xl text-[14px] font-bold text-white shadow-card transition hover:brightness-110 active:scale-[0.99]"
              >
                Decidir nos pênaltis
              </button>
              <button
                type="button"
                onClick={() => setConfirmFinish(true)}
                className="flex h-13 items-center justify-center rounded-2xl bg-muted text-[14px] font-bold text-ink transition hover:bg-sky active:scale-[0.99]"
              >
                Encerrar empatado
              </button>
            </div>
          ) : null}
        </section>
      ) : null}

      {pelada && penaltiesOpen ? (
        <section aria-label="Disputa de pênaltis" className="mt-4 rounded-[24px] bg-card p-5 shadow-card ring-1 ring-border/70">
          <div className="text-center">
            <p className="text-[10.5px] font-bold uppercase tracking-[0.18em] text-subtle">
              Pênaltis · melhor de 3, depois morte súbita
            </p>
            <p className="mt-2 text-[30px] font-extrabold leading-none tabular-nums text-navy">
              {penScore.a} <span className="text-[16px] text-subtle">x</span> {penScore.b}
            </p>
            <p className="mt-1.5 text-[12.5px] font-semibold text-subtle">
              {teamLabel(teamA)} x {teamLabel(teamB)} · jogo {score.a} x {score.b}
            </p>
            <div className="mt-3 flex items-center justify-center gap-6" aria-label="Cobranças">
              {[teamA, teamB].map((team) => (
                <span key={team.id} className="flex items-center gap-1.5">
                  {penalties
                    .filter((kick) => kick.teamId === team.id)
                    .map((kick) => (
                      <span
                        key={kick.id}
                        title={`${kick.playerName ?? teamLabel(team)}: ${kick.scored ? 'converteu' : 'perdeu'}`}
                        className={cn(
                          'grid size-6 place-items-center rounded-full text-white',
                          kick.scored ? 'bg-emerald-500' : 'bg-red-500',
                        )}
                      >
                        {kick.scored ? <Check className="size-3.5" aria-hidden="true" /> : <X className="size-3.5" aria-hidden="true" />}
                      </span>
                    ))}
                  {penalties.filter((kick) => kick.teamId === team.id).length === 0 ? (
                    <span className="text-[12px] font-semibold text-subtle">sem cobranças</span>
                  ) : null}
                </span>
              ))}
            </div>
          </div>

          {penWinner ? (
            <div className="mt-4 text-center">
              <h2 className="text-[18px] font-extrabold text-navy">
                {teamLabel(penWinner)} venceu nos pênaltis e fica em quadra
              </h2>
              <p className="mt-1 text-[13px] text-subtle">
                Jogo {score.a} x {score.b}, pênaltis {penScore.a} x {penScore.b}. Pênalti convertido não
                conta como gol na artilharia.
              </p>
              {isAdmin ? (
                <div className="mt-4 grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={undoPenaltyKick}
                    className="flex h-13 items-center justify-center gap-2 rounded-2xl bg-muted text-[14px] font-bold text-ink transition hover:bg-sky active:scale-[0.99]"
                  >
                    <Undo2 className="size-4" aria-hidden="true" />
                    Desfazer cobrança
                  </button>
                  <button
                    type="button"
                    onClick={finishNow}
                    className="gradient-primary flex h-13 items-center justify-center gap-2 rounded-2xl text-[14px] font-bold text-white shadow-card transition hover:brightness-110 active:scale-[0.99]"
                  >
                    <Flag className="size-4" aria-hidden="true" />
                    Encerrar e andar a fila
                  </button>
                </div>
              ) : (
                <p className="mt-2 text-[12.5px] font-semibold text-subtle">Só o admin encerra o jogo.</p>
              )}
            </div>
          ) : isAdmin ? (
            <div className="mt-4">
              <p className="text-center text-[14px] font-extrabold text-navy">
                Vez do {teamLabel(nextPenTeam)} bater
              </p>
              <p className="mt-1 text-center text-[12px] font-semibold text-subtle">
                Quem bateu é opcional. Toque no nome e depois em converteu ou perdeu.
              </p>
              <div className="mt-3 flex flex-wrap justify-center gap-2">
                {[...nextPenTeam.roster].sort(byPosition).map((player) => (
                  <button
                    key={player.id}
                    type="button"
                    aria-pressed={penaltyPlayerId === player.id}
                    onClick={() => setPenaltyPlayerId(penaltyPlayerId === player.id ? null : player.id)}
                    className={cn(
                      'h-10 rounded-full px-3.5 text-[13px] font-bold transition active:scale-95',
                      penaltyPlayerId === player.id
                        ? 'gradient-primary text-white shadow-card'
                        : 'bg-muted text-ink hover:bg-sky',
                    )}
                  >
                    {player.name}
                  </button>
                ))}
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    const player = nextPenTeam.roster.find((member) => member.id === penaltyPlayerId)
                    addPenaltyKick({
                      teamId: nextPenTeam.id,
                      scored: true,
                      playerId: player?.id ?? null,
                      playerName: player?.name ?? null,
                    })
                    setPenaltyPlayerId(null)
                  }}
                  className="flex h-14 items-center justify-center gap-2 rounded-2xl bg-emerald-500 text-[15px] font-extrabold text-white shadow-card transition hover:brightness-110 active:scale-[0.99]"
                >
                  <Check className="size-5" aria-hidden="true" />
                  Converteu
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const player = nextPenTeam.roster.find((member) => member.id === penaltyPlayerId)
                    addPenaltyKick({
                      teamId: nextPenTeam.id,
                      scored: false,
                      playerId: player?.id ?? null,
                      playerName: player?.name ?? null,
                    })
                    setPenaltyPlayerId(null)
                  }}
                  className="flex h-14 items-center justify-center gap-2 rounded-2xl bg-red-500 text-[15px] font-extrabold text-white shadow-card transition hover:brightness-110 active:scale-[0.99]"
                >
                  <X className="size-5" aria-hidden="true" />
                  Perdeu
                </button>
              </div>
              {penalties.length > 0 ? (
                <button
                  type="button"
                  onClick={undoPenaltyKick}
                  className="mx-auto mt-3 flex h-11 items-center gap-1.5 rounded-full px-4 text-[13px] font-bold text-subtle transition hover:text-navy"
                >
                  <Undo2 className="size-4" aria-hidden="true" />
                  Desfazer última cobrança
                </button>
              ) : null}
            </div>
          ) : (
            <p className="mt-3 text-center text-[12.5px] font-semibold text-subtle">
              Só o admin registra as cobranças.
            </p>
          )}
        </section>
      ) : null}

      <div className="mt-4 grid grid-cols-2 gap-3">
        {[teamA, teamB].map((team) => (
          <button
            key={team.id}
            type="button"
            onClick={() => setGoalTeam(team.id)}
            disabled={Boolean(goalWinner || penWinner || penaltiesOpen)}
            aria-label={`Registrar gol do ${teamLabel(team)}`}
            className={cn(
              'flex h-20 flex-col items-center justify-center gap-1 rounded-[24px] px-3 text-white shadow-card transition hover:brightness-110 active:scale-[0.97] disabled:pointer-events-none disabled:opacity-40',
              team.id === 'a' ? 'gradient-team-a' : 'gradient-team-b',
            )}
          >
            <span className="flex items-center gap-2 text-[23px] font-extrabold leading-none tracking-[-0.01em]">
              <Volleyball className="size-[22px]" strokeWidth={2.2} aria-hidden="true" />
              GOL
            </span>
            <span className="max-w-full truncate text-[12.5px] font-semibold text-white/75">
              {teamLabel(team)}
            </span>
          </button>
        ))}
      </div>

      <div className="mt-8 flex items-center justify-between gap-3">
        <SectionLabel>Linha do tempo</SectionLabel>
        <button
          type="button"
          onClick={undoEvent}
          disabled={ongoing.events.length === 0}
          className="inline-flex h-11 items-center gap-1.5 rounded-full bg-card px-4 text-[12.5px] font-bold text-ink shadow-card ring-1 ring-border/70 transition hover:bg-sky active:scale-95 disabled:pointer-events-none disabled:opacity-40"
        >
          <Undo2 className="size-4" aria-hidden="true" />
          Desfazer
        </button>
      </div>

      {timeline.length === 0 ? (
        <div className="mt-3 flex items-center gap-3 rounded-[22px] bg-card p-4 shadow-card">
          <span className="grid size-10 shrink-0 place-items-center rounded-full bg-sky text-brand">
            <Volleyball className="size-5" aria-hidden="true" />
          </span>
          <p className="text-[13px] leading-snug text-subtle">
            Nenhum gol ainda. Quando a bola entrar, é só tocar em{' '}
            <span className="font-bold text-ink">Gol</span> do time que marcou.
          </p>
        </div>
      ) : (
        <ol className="mt-3 space-y-2.5" aria-live="polite">
          {timeline.map((event) => (
            <EventRow key={event.id} event={event} teamName={teamLabel(getTeam(ongoing.teams, event.teamId))} />
          ))}
        </ol>
      )}

      <StickyFooter>
        <button
          type="button"
          onClick={() => setConfirmFinish(true)}
          className="flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-card text-[15.5px] font-bold text-ink shadow-soft ring-1 ring-border transition hover:bg-sky active:scale-[0.99]"
        >
          <Flag className="size-[18px]" aria-hidden="true" />
          {pelada ? 'Encerrar jogo' : 'Encerrar partida'}
        </button>
      </StickyFooter>

      {goalTeam ? <GoalSheet key={goalTeam} teamId={goalTeam} onClose={() => setGoalTeam(null)} /> : null}

      <ConfirmDialog
        open={confirmReset}
        title="Zerar o cronômetro?"
        description="O tempo volta para o início e fica pausado, pronto para retomar. O placar e os gols não mudam."
        confirmLabel="Zerar cronômetro"
        cancelLabel="Manter tempo"
        destructive
        onClose={() => setConfirmReset(false)}
        onConfirm={() => {
          setConfirmReset(false)
          alertedForRef.current = null
          resetTimer()
        }}
      />

      <ConfirmDialog
        open={confirmFinish}
        title={pelada ? 'Encerrar jogo?' : 'Encerrar partida?'}
        description={
          <>
            <span className="mt-1 block text-[15px] font-extrabold text-navy">
              {teamLabel(teamA)} {score.a} x {score.b} {teamLabel(teamB)}
            </span>
            {pelada
              ? penalties.length > 0
                ? `Pênaltis ${penScore.a} x ${penScore.b}. O resultado entra na tabela da pelada, a fila anda e a partida vai para o histórico.`
                : 'O resultado entra na tabela da pelada, a fila anda e a partida vai para o histórico.'
              : 'O placar vai para o histórico e os destaques do dia serão calculados na hora.'}
          </>
        }
        confirmLabel="Encerrar e ver destaques"
        cancelLabel="Continuar jogando"
        onClose={() => setConfirmFinish(false)}
        onConfirm={() => {
          setConfirmFinish(false)
          finishNow()
        }}
      />
    </div>
  )
}

function GoalSheet({ teamId, onClose }: { teamId: TeamId; onClose: () => void }) {
  const { ongoing, players, addEvent, clockOffsetMs } = useStats()
  const [ownGoal, setOwnGoal] = useState(false)
  const [step, setStep] = useState<'scorer' | 'assist'>('scorer')
  const [scorer, setScorer] = useState<TeamPlayer | null>(null)

  if (!ongoing) return null

  const scoringTeam = getTeam(ongoing.teams, teamId)
  const opponent = getTeam(ongoing.teams, otherTeamId(teamId))
  const pickerTeam = ownGoal ? opponent : scoringTeam
  const goalkeepers = ongoing.goalkeepers ?? []
  const scorerOptions = [...pickerTeam.roster, ...goalkeepers]
  const assistOptions = [...scoringTeam.roster, ...goalkeepers].filter(
    (player) => !scorer || player.id !== scorer.id,
  )
  const posicaoById = new Map(players.map((player) => [player.id, player.posicao]))
  const byPosition = (a: TeamPlayer, b: TeamPlayer) =>
    compareByPosition({ posicao: posicaoById.get(a.id) }, { posicao: posicaoById.get(b.id) }, a.name, b.name)

  const title =
    step === 'assist' ? 'Quem deu a assistência?' : ownGoal ? 'Quem fez o gol contra?' : 'Quem fez o gol?'
  const description =
    step === 'assist' ? (
      <>
        <span className="font-bold text-navy">{scorer?.name}</span> marcou para o {teamLabel(scoringTeam)}
      </>
    ) : ownGoal ? (
      `Gol contra de um jogador do ${teamLabel(opponent)} — vale para o ${teamLabel(scoringTeam)}`
    ) : (
      `Gol do ${teamLabel(scoringTeam)}`
    )

  function handlePickScorer(player: TeamPlayer) {
    if (ownGoal) {
      addEvent({
        teamId,
        scorerId: player.id,
        scorerName: player.name,
        assistId: null,
        assistName: null,
        ownGoal: true,
        minute: currentMinute(ongoing!.timer, Date.now() + clockOffsetMs),
      })
      onClose()
      return
    }
    setScorer(player)
    setStep('assist')
  }

  function handlePickAssist(player: TeamPlayer | null) {
    if (!scorer) return
    addEvent({
      teamId,
      scorerId: scorer.id,
      scorerName: scorer.name,
      assistId: player?.id ?? null,
      assistName: player?.name ?? null,
      ownGoal: false,
      minute: currentMinute(ongoing!.timer, Date.now() + clockOffsetMs),
    })
    onClose()
  }

  function toggleOwnGoal() {
    setOwnGoal((value) => !value)
    setScorer(null)
    setStep('scorer')
  }

  return (
    <Modal open onClose={onClose} title={title} description={description}>
      {step === 'assist' && scorer ? (
        <>
          <button
            type="button"
            onClick={() => {
              setStep('scorer')
              setScorer(null)
            }}
            className="mb-3 inline-flex h-10 items-center gap-1 rounded-full pr-3 text-[13px] font-bold text-brand transition hover:text-navy"
          >
            <ChevronLeft className="size-4" aria-hidden="true" />
            Trocar quem fez o gol
          </button>

          <ul className="space-y-2">
            <li>
              <button
                type="button"
                onClick={() => handlePickAssist(null)}
                className="flex min-h-14 w-full items-center gap-3 rounded-2xl bg-muted px-4 py-3 text-left text-[15px] font-bold text-navy transition hover:bg-sky active:scale-[0.99]"
              >
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-card text-subtle">
                  <Minus className="size-4" aria-hidden="true" />
                </span>
                Sem assistência
              </button>
            </li>
            {[...assistOptions]
              .sort(byPosition)
              .map((player) => (
                <li key={player.id}>
                  <button
                    type="button"
                    onClick={() => handlePickAssist(player)}
                    className="flex min-h-14 w-full items-center gap-3 rounded-2xl bg-background px-4 py-3 text-left text-[15px] font-bold text-ink ring-1 ring-border/70 transition hover:bg-sky active:scale-[0.99]"
                  >
                    <span className="grid size-8 shrink-0 place-items-center rounded-full bg-sky text-[11px] font-extrabold text-brand">
                      {initials(player.name)}
                    </span>
                    <span className="truncate">{player.name}</span>
                  </button>
                </li>
              ))}
          </ul>
          {assistOptions.length === 0 ? (
            <p className="mt-3 text-center text-[12.5px] text-subtle">
              Ninguém mais no time para dar a assistência.
            </p>
          ) : null}
        </>
      ) : (
        <>
          <ul className="max-h-[46dvh] space-y-2 overflow-y-auto">
            {[...scorerOptions].sort(byPosition).map((player) => (
              <li key={player.id}>
                <button
                  type="button"
                  onClick={() => handlePickScorer(player)}
                  className={cn(
                    'flex min-h-14 w-full items-center gap-3 rounded-2xl bg-background px-4 py-3 text-left text-[15px] font-bold text-ink ring-1 ring-border/70 transition active:scale-[0.99]',
                    ownGoal ? 'hover:bg-ink hover:text-white' : 'hover:bg-sky',
                  )}
                >
                  <span
                    className={cn(
                      'grid size-8 shrink-0 place-items-center rounded-full text-[11px] font-extrabold',
                      ownGoal ? 'bg-ink/10 text-ink' : 'bg-sky text-brand',
                    )}
                  >
                    {initials(player.name)}
                  </span>
                  <span className="truncate">{player.name}</span>
                </button>
              </li>
            ))}
          </ul>

          <button
            type="button"
            onClick={toggleOwnGoal}
            aria-pressed={ownGoal}
            className={cn(
              'mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-2xl text-[13.5px] font-bold transition active:scale-[0.99]',
              ownGoal ? 'bg-ink text-white' : 'bg-muted text-subtle hover:bg-sky hover:text-navy',
            )}
          >
            <Repeat className="size-4" aria-hidden="true" />
            {ownGoal ? 'Voltar para gol normal' : 'Foi gol contra'}
          </button>
        </>
      )}
    </Modal>
  )
}
