'use client'

import Link from 'next/link'
import { ChevronRight, Play } from 'lucide-react'
import type { PeladaFixture } from '@/lib/pelada'
import { eventScore, matchWinnerId, penaltyScore } from '@/lib/stats'
import type { Match, Pelada } from '@/lib/types'
import { cn } from '@/lib/utils'

interface PeladaGamesProps {
  pelada: Pelada
  matches: Match[]
  nextGame: PeladaFixture | null
  liveGameNumber: number | null
  onPlay: () => void
  onResume: () => void
}

export function PeladaGames({ pelada, matches, nextGame, liveGameNumber, onPlay, onResume }: PeladaGamesProps) {
  const matchById = new Map(matches.map((match) => [match.id, match]))
  const nameById = new Map(pelada.teams.map((team) => [team.id, team.name]))
  const played = pelada.games.filter((game) => matchById.has(game.matchId))

  if (played.length === 0 && !nextGame) return null

  return (
    <ol className="divide-y divide-border overflow-hidden rounded-[22px] bg-card shadow-card">
      {played.map((game) => {
        const match = matchById.get(game.matchId)!
        const score = eventScore(match.events)
        const homeName = nameById.get(game.homeId) ?? 'Time'
        const awayName = nameById.get(game.awayId) ?? 'Time'
        const winnerSide = matchWinnerId(match)
        const homeWon = winnerSide === 'a'
        const awayWon = winnerSide === 'b'
        const pens = match.penalties?.length ? penaltyScore(match.penalties) : null

        return (
          <li key={game.id}>
            <Link
              href={`/historico/${match.id}`}
              aria-label={`Jogo ${game.number}: ${homeName} ${score.a} a ${score.b} ${awayName} — ver detalhes`}
              className="group flex items-center gap-3 px-4 py-3.5 transition hover:bg-sky/40 active:bg-sky/70 sm:px-5"
            >
              <span className="w-6 shrink-0 text-[11.5px] font-extrabold tabular-nums text-subtle">
                {game.number}
              </span>
              <span className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
                <span className={cn('truncate text-[14px]', homeWon ? 'font-extrabold text-navy' : 'font-bold text-subtle')}>
                  {homeName}
                </span>
                <span className="whitespace-nowrap text-center text-[17px] font-extrabold leading-none tabular-nums text-navy">
                  {score.a}
                  <span className="mx-1.5 text-[11px] font-bold text-subtle">x</span>
                  {score.b}
                  {pens ? (
                    <span className="mt-1 block text-[10.5px] font-bold text-subtle">
                      pênaltis {pens.a} x {pens.b}
                    </span>
                  ) : null}
                </span>
                <span
                  className={cn(
                    'truncate text-right text-[14px]',
                    awayWon ? 'font-extrabold text-navy' : 'font-bold text-subtle',
                  )}
                >
                  {awayName}
                </span>
              </span>
              <ChevronRight
                className="size-5 shrink-0 text-subtle/70 transition group-hover:translate-x-0.5 group-hover:text-brand"
                aria-hidden="true"
              />
            </Link>
          </li>
        )
      })}

      {nextGame ? (
        <li>
          {liveGameNumber === nextGame.number ? (
            <button
              type="button"
              onClick={onResume}
              aria-label={`Continuar o jogo ${nextGame.number} ao vivo`}
              className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition hover:bg-sky/40 active:bg-sky/70 sm:px-5"
            >
              <span className="w-6 shrink-0 text-[11.5px] font-extrabold tabular-nums text-brand">{nextGame.number}</span>
              <span className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
                <span className="truncate text-[14px] font-bold text-ink">{nameById.get(nextGame.homeId) ?? 'Time'}</span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-sky px-2.5 py-1 text-[10px] font-bold uppercase tracking-[0.12em] text-brand">
                  <span className="size-1.5 rounded-full bg-brand motion-safe:animate-pulse" aria-hidden="true" />
                  Ao vivo
                </span>
                <span className="truncate text-right text-[14px] font-bold text-ink">
                  {nameById.get(nextGame.awayId) ?? 'Time'}
                </span>
              </span>
              <ChevronRight className="size-5 shrink-0 text-subtle/70" aria-hidden="true" />
            </button>
          ) : (
            <div className="flex items-center gap-3 bg-sky/30 px-4 py-3 sm:px-5">
              <span className="w-6 shrink-0 text-[11.5px] font-extrabold tabular-nums text-brand">{nextGame.number}</span>
              <span className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
                <span className="truncate text-[14px] font-extrabold text-navy">{nameById.get(nextGame.homeId) ?? 'Time'}</span>
                <span className="text-[11px] font-bold text-subtle" aria-hidden="true">
                  x
                </span>
                <span className="truncate text-right text-[14px] font-extrabold text-navy">
                  {nameById.get(nextGame.awayId) ?? 'Time'}
                </span>
              </span>
              <button
                type="button"
                onClick={onPlay}
                aria-label={`Iniciar o jogo ${nextGame.number}`}
                className="gradient-primary inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[12.5px] font-bold text-white shadow-card transition hover:brightness-110 active:scale-95"
              >
                <Play className="size-3.5" fill="currentColor" aria-hidden="true" />
                Jogar
              </button>
            </div>
          )}
        </li>
      ) : null}
    </ol>
  )
}
