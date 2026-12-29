import { plural } from './format'
import { eventScore, matchWinnerId } from './stats'
import { NIVEL_MAX, NIVEL_MIN, playerNivel, type Match, type Player } from './types'

export interface StarSuggestion {
  playerId: string
  name: string
  /** Estrelas atuais no elenco. */
  current: number
  /** Estrelas sugeridas pelo desempenho (no máximo 1 a mais ou a menos). */
  suggested: number
  /** Motivo em linguagem simples, ex.: "3 gols e 2 assistências". */
  reason: string
  jogos: number
  gols: number
  assistencias: number
  vitorias: number
}

interface Performance {
  name: string
  jogos: number
  gols: number
  assistencias: number
  vitorias: number
  empates: number
  derrotas: number
  golsContra: number
  /** Soma das margens nas derrotas (para saber se perdeu feio). */
  margemDerrotas: number
}

/**
 * Regra da sugestão (transparente, mostrada na tela):
 * desempenho = 3 por gol + 2 por assistência + 2 por vitória − 2 por derrota
 * − 3 por gol contra, dividido pelos jogos disputados.
 * - Sobe 1 estrela: média ≥ 3 por jogo (num jogo só, precisa de 5 pontos:
 *   ex. 1 gol + 1 assistência, ou 2 gols).
 * - Desce 1 estrela: média ≤ −1 e quase sem participação em gol
 *   (menos de 0,5 gol/assistência por jogo); num jogo só, só desce quem
 *   perdeu por 2+ gols sem gol nem assistência.
 * - Nos outros casos, mantém. Nunca passa de 1 nem de 5 estrelas.
 */
export function suggestStars(matches: Match[], players: Player[]): StarSuggestion[] {
  const byId = new Map<string, Performance>()
  const ensure = (id: string, name: string): Performance => {
    const current = byId.get(id)
    if (current) {
      current.name = name
      return current
    }
    const next: Performance = {
      name,
      jogos: 0,
      gols: 0,
      assistencias: 0,
      vitorias: 0,
      empates: 0,
      derrotas: 0,
      golsContra: 0,
      margemDerrotas: 0,
    }
    byId.set(id, next)
    return next
  }

  for (const match of matches) {
    const winner = matchWinnerId(match)
    const score = eventScore(match.events)
    for (const team of match.teams) {
      for (const member of team.roster) {
        const perf = ensure(member.id, member.name)
        perf.jogos += 1
        if (winner === null) perf.empates += 1
        else if (winner === team.id) perf.vitorias += 1
        else {
          perf.derrotas += 1
          perf.margemDerrotas += Math.abs(score.a - score.b)
        }
      }
    }
    for (const event of match.events) {
      if (event.ownGoal) {
        ensure(event.scorerId, event.scorerName).golsContra += 1
      } else {
        ensure(event.scorerId, event.scorerName).gols += 1
        if (event.assistId && event.assistName) {
          ensure(event.assistId, event.assistName).assistencias += 1
        }
      }
    }
  }

  const rosterById = new Map(players.map((player) => [player.id, player]))
  const suggestions: StarSuggestion[] = []

  for (const [playerId, perf] of byId) {
    const player = rosterById.get(playerId)
    // Quem saiu do elenco não recebe ajuste.
    if (!player || perf.jogos === 0) continue

    const current = playerNivel(player)
    const pontos =
      perf.gols * 3 + perf.assistencias * 2 + perf.vitorias * 2 - perf.derrotas * 2 - perf.golsContra * 3
    const media = pontos / perf.jogos
    const participacao = (perf.gols + perf.assistencias) / perf.jogos

    let delta = 0
    if (perf.jogos === 1 ? pontos >= 5 : media >= 3) delta = 1
    else if (
      perf.jogos === 1
        ? perf.derrotas === 1 && perf.margemDerrotas >= 2 && perf.gols + perf.assistencias === 0
        : media <= -1 && participacao < 0.5
    ) {
      delta = -1
    }

    const suggested = Math.min(NIVEL_MAX, Math.max(NIVEL_MIN, current + delta))
    suggestions.push({
      playerId,
      name: perf.name,
      current,
      suggested,
      reason: buildReason(perf, current, delta, suggested),
      jogos: perf.jogos,
      gols: perf.gols,
      assistencias: perf.assistencias,
      vitorias: perf.vitorias,
    })
  }

  // Quem muda aparece primeiro; depois ordem alfabética.
  return suggestions.sort(
    (x, y) =>
      Math.abs(y.suggested - y.current) - Math.abs(x.suggested - x.current) ||
      x.name.localeCompare(y.name, 'pt-BR', { sensitivity: 'base' }),
  )
}

function buildReason(perf: Performance, current: number, delta: number, suggested: number): string {
  const parts: string[] = []
  if (perf.gols > 0) parts.push(plural(perf.gols, 'gol', 'gols'))
  if (perf.assistencias > 0) parts.push(plural(perf.assistencias, 'assistência', 'assistências'))
  if (perf.golsContra > 0) parts.push(plural(perf.golsContra, 'gol contra', 'gols contra'))
  if (perf.jogos > 1) {
    parts.push(`${plural(perf.vitorias, 'vitória', 'vitórias')} em ${plural(perf.jogos, 'jogo', 'jogos')}`)
  } else if (perf.vitorias === 1) {
    parts.push('time venceu')
  } else if (perf.empates === 1) {
    parts.push('empate')
  } else if (perf.derrotas === 1) {
    parts.push(perf.margemDerrotas >= 2 ? `derrota por ${perf.margemDerrotas} gols` : 'derrota')
  }
  if (parts.length === 0) parts.push('sem gol nem assistência')

  const base = parts.join(', ')
  if (delta !== 0 && suggested === current) {
    return `${base} — já está ${current === NIVEL_MAX ? 'no máximo' : 'no mínimo'} de estrelas`
  }
  return base
}
