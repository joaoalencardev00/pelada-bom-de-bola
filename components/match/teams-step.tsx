'use client'

import { ArrowLeftRight, Pencil, Play, Shuffle } from 'lucide-react'
import { StarRating } from '@/components/ui/star-rating'
import { StickyFooter } from '@/components/ui/sticky-footer'
import { StrengthSpread } from '@/components/ui/strength-spread'
import { plural } from '@/lib/format'
import { MIN_LINE_PER_TEAM } from '@/lib/pelada'
import { teamLabel } from '@/lib/stats'
import { useStats } from '@/lib/store'
import { compareByPosition, playerNivel, type MatchTeam } from '@/lib/types'
import { cn } from '@/lib/utils'
import { FlowHeader } from './flow-header'

export function TeamsStep() {
  const { ongoing, players, setSetupStep, randomizeTeams, movePlayer, renameTeam, startLive } = useStats()
  const nivelById = new Map(players.map((player) => [player.id, playerNivel(player)]))
  const posicaoById = new Map(players.map((player) => [player.id, player.posicao]))
  if (!ongoing) return null

  const [teamA, teamB] = ongoing.teams
  const ready = teamA.roster.length >= MIN_LINE_PER_TEAM && teamB.roster.length >= MIN_LINE_PER_TEAM
  const total = teamA.roster.length + teamB.roster.length

  return (
    <div className="pb-36">
      <FlowHeader step={2} onBack={() => setSetupStep('select')} backLabel="Voltar para a seleção de jogadores" />

      <h1 className="mt-3 text-[27px] font-extrabold leading-[1.1] tracking-[-0.025em] text-balance text-navy">
        Como ficam os times?
      </h1>
      <p className="mt-2 max-w-[44ch] text-[14.5px] leading-relaxed text-subtle">
        Toque em um jogador para trocá-lo de time, edite os nomes ou deixe o sorteio equilibrar tudo.
      </p>

      <div className="mt-6 flex items-center justify-between gap-3 text-[11px] font-bold uppercase tracking-[0.16em] text-subtle">
        <span>{plural(total, 'jogador convocado', 'jogadores convocados')}</span>
        <span className="tabular-nums text-navy">
          {teamA.roster.length} x {teamB.roster.length}
        </span>
      </div>

      <StrengthSpread
        className="mt-3"
        rosters={ongoing.teams.map((team) =>
          team.roster.map((member) => ({ nivel: nivelById.get(member.id) })),
        )}
      />

      {ongoing.goalkeepers && ongoing.goalkeepers.length > 0 ? (
        <p className="mt-3 rounded-[20px] bg-card px-4 py-3 text-[13px] leading-snug text-subtle shadow-card">
          <span className="font-extrabold text-navy">Goleiros coringas (de ninguém):</span>{' '}
          {ongoing.goalkeepers.map((gk) => gk.name).join(', ')} — revezam para os dois lados, fora da
          conta dos times.
        </p>
      ) : null}

      <div className="mt-3 space-y-4">
        {ongoing.teams.map((team) => (
          <TeamPanel
            key={team.id}
            team={team}
            nivelById={nivelById}
            posicaoById={posicaoById}
            onRename={(name) => renameTeam(team.id, name)}
            onMove={movePlayer}
          />
        ))}
      </div>

      <button
        type="button"
        onClick={randomizeTeams}
        className="mt-4 flex h-13 w-full items-center justify-center gap-2 rounded-2xl bg-sky text-[14.5px] font-bold text-navy transition hover:bg-[#D5E8FB] active:scale-[0.99]"
      >
        <Shuffle className="size-[18px]" aria-hidden="true" />
        Sortear times equilibrados
      </button>
      <p className="mt-2 text-center text-[12px] leading-snug text-subtle">
        O sorteio busca a divisão mais equilibrada possível na soma das estrelas de cada time.
      </p>

      <StickyFooter>
        {!ready ? (
          <p className="mb-2 text-center text-[12.5px] font-medium text-subtle">
            Cada time precisa de pelo menos {MIN_LINE_PER_TEAM} jogadores de linha, mais o goleiro coringa, para começar.
          </p>
        ) : null}
        <button
          type="button"
          disabled={!ready}
          onClick={startLive}
          className="gradient-primary flex h-14 w-full items-center justify-center gap-2 rounded-2xl text-[15.5px] font-bold text-white shadow-soft transition hover:brightness-110 active:scale-[0.99] disabled:pointer-events-none disabled:opacity-40"
        >
          <Play className="size-5" fill="currentColor" aria-hidden="true" />
          Começar partida
        </button>
      </StickyFooter>
    </div>
  )
}

interface TeamPanelProps {
  team: MatchTeam
  nivelById: Map<string, number>
  posicaoById: Map<string, string | undefined>
  onRename: (name: string) => void
  onMove: (playerId: string) => void
}

function TeamPanel({ team, nivelById, posicaoById, onRename, onMove }: TeamPanelProps) {
  const isA = team.id === 'a'
  const label = teamLabel(team)
  const strength = team.roster.reduce((sum, member) => sum + (nivelById.get(member.id) ?? playerNivel({})), 0)

  return (
    <section aria-label={`${label} — jogadores do time`} className="overflow-hidden rounded-[26px] bg-card shadow-card">
      <div className={cn('px-4 pb-4 pt-3.5 sm:px-5', isA ? 'gradient-team-a' : 'gradient-team-b')}>
        <div className="flex items-center justify-between gap-2">
          <span className="text-[10.5px] font-bold uppercase tracking-[0.18em] text-white/65">
            Time {isA ? 'A' : 'B'}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-bold tabular-nums text-white">
              Força {strength}
            </span>
            <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-bold tabular-nums text-white">
              {plural(team.roster.length, 'jogador', 'jogadores')}
            </span>
          </span>
        </div>
        <div className="mt-2 flex items-center gap-2">
          <input
            value={team.name}
            onChange={(event) => onRename(event.target.value)}
            maxLength={18}
            aria-label={`Nome do time ${isA ? 'A' : 'B'}`}
            placeholder={isA ? 'Time A' : 'Time B'}
            autoComplete="off"
            className="min-w-0 flex-1 rounded-lg border-b border-white/30 bg-transparent pb-1 text-[21px] font-extrabold leading-tight text-white outline-none transition placeholder:text-white/50 focus:border-white"
          />
          <Pencil className="size-4 shrink-0 text-white/55" aria-hidden="true" />
        </div>
      </div>

      {team.roster.length === 0 ? (
        <p className="flex min-h-20 items-center justify-center px-4 py-5 text-center text-[13px] leading-snug text-subtle">
          Ninguém aqui ainda. Toque em um jogador do outro time ou em “Sortear times”.
        </p>
      ) : (
        <ul className="divide-y divide-border">
          {[...team.roster]
            .sort((a, b) =>
              compareByPosition(
                { posicao: posicaoById.get(a.id) },
                { posicao: posicaoById.get(b.id) },
                a.name,
                b.name,
              ),
            )
            .map((player) => (
            <li key={player.id}>
              <button
                type="button"
                onClick={() => onMove(player.id)}
                aria-label={`Mover ${player.name} para o outro time`}
                className="group flex min-h-13 w-full items-center justify-between gap-3 px-4 py-2.5 text-left transition hover:bg-sky/50 active:bg-sky sm:px-5"
              >
                <span className="flex min-w-0 items-center gap-2.5 text-[15px] font-bold text-ink">
                  <span
                    className={cn('size-2.5 shrink-0 rounded-full', isA ? 'bg-brand' : 'bg-ink')}
                    aria-hidden="true"
                  />
                  <span className="truncate">{player.name}</span>
                  <StarRating
                    size="sm"
                    value={nivelById.get(player.id) ?? playerNivel({})}
                    label={player.name}
                    className="shrink-0"
                  />
                </span>
                <span className="flex shrink-0 items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-[0.12em] text-subtle transition group-hover:text-brand">
                  <ArrowLeftRight className="size-4" aria-hidden="true" />
                  Trocar
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
