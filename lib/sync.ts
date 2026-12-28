import type { SupabaseClient } from '@supabase/supabase-js'
import type { Match, Pelada, Player } from './types'

/**
 * Sincronização com o Supabase — estratégia simples, de propósito:
 *
 * - Ao abrir o app, o servidor é a fonte: os dados dele substituem os locais.
 * - Ao alterar algo, o app envia o estado atual para o servidor (upsert),
 *   com uma pequena espera para agrupar alterações seguidas. Vale o último
 *   a salvar: se dois aparelhos editarem ao mesmo tempo, o que salvar por
 *   último ganha. Para uma pelada entre amigos isso é suficiente e previsível.
 * - Exclusões também propagam: o app lembra quais ids existiam no último
 *   envio bem-sucedido e apaga do servidor os que sumiram localmente.
 * - Primeira conexão com o servidor vazio e dados locais existentes: os
 *   dados locais são enviados para o servidor (migração suave, nada se perde).
 *   Isso exige admin conectado, porque a escrita nas tabelas principais é só
 *   para admin autenticado (RLS). Sem login, os dados locais ficam guardados
 *   neste aparelho e sobem assim que o admin entrar.
 * - Visitante sem login só consegue escrever na tabela de presença
 *   (confirmar/desconfirmar), nunca no elenco, nas partidas ou nas estrelas.
 * - Se o servidor estiver inacessível, o app continua funcionando local e
 *   tenta enviar de novo na próxima alteração ou abertura.
 *
 * O jogo em andamento (ongoing) continua só neste aparelho: ele é controlado
 * por quem está na beira do campo, e sincronizar o ao vivo traria conflito
 * sem benefício claro. Ao encerrar, a partida entra no histórico e sincroniza.
 */

export interface SyncSnapshot {
  players: Player[]
  matches: Match[]
  peladas: Pelada[]
  confirmedIds: string[]
  starAdjustments: Record<string, number>
}

export interface KnownIds {
  players: string[]
  matches: string[]
  peladas: string[]
  starAdjustments: string[]
}

export const EMPTY_KNOWN_IDS: KnownIds = {
  players: [],
  matches: [],
  peladas: [],
  starAdjustments: [],
}

export function snapshotKnownIds(snapshot: SyncSnapshot): KnownIds {
  return {
    players: snapshot.players.map((player) => player.id),
    matches: snapshot.matches.map((match) => match.id),
    peladas: snapshot.peladas.map((pelada) => pelada.id),
    starAdjustments: Object.keys(snapshot.starAdjustments),
  }
}

export function snapshotHasData(snapshot: SyncSnapshot): boolean {
  return (
    snapshot.players.length > 0 ||
    snapshot.matches.length > 0 ||
    snapshot.peladas.length > 0 ||
    Object.keys(snapshot.starAdjustments).length > 0
  )
}

interface DataRow<T> {
  id: string
  data: T
}

function unwrap<T>(result: { data: T | null; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message)
  return result.data as T
}

/** Baixa tudo do servidor. Lança erro se estiver inacessível. */
export async function fetchRemote(supabase: SupabaseClient): Promise<SyncSnapshot> {
  const [players, matches, peladas, attendance, starAdjustments] = await Promise.all([
    supabase.from('players').select('id, data'),
    supabase.from('matches').select('id, data'),
    supabase.from('peladas').select('id, data'),
    supabase.from('attendance').select('player_id, confirmed'),
    supabase.from('star_adjustments').select('source_id, applied_at'),
  ])

  const playerRows = unwrap(players) as DataRow<Player>[]
  const matchRows = unwrap(matches) as DataRow<Match>[]
  const peladaRows = unwrap(peladas) as DataRow<Pelada>[]
  const attendanceRows = unwrap(attendance) as { player_id: string; confirmed: boolean }[]
  const adjustmentRows = unwrap(starAdjustments) as { source_id: string; applied_at: number }[]

  const knownPlayerIds = new Set(playerRows.map((row) => row.id))
  return {
    players: playerRows.map((row) => row.data),
    // Histórico sempre da mais recente para a mais antiga, como no modo local.
    matches: matchRows.map((row) => row.data).sort((a, b) => b.endedAt - a.endedAt),
    peladas: peladaRows.map((row) => row.data).sort((a, b) => b.createdAt - a.createdAt),
    confirmedIds: attendanceRows
      .filter((row) => row.confirmed && knownPlayerIds.has(row.player_id))
      .map((row) => row.player_id),
    starAdjustments: Object.fromEntries(adjustmentRows.map((row) => [row.source_id, Number(row.applied_at)])),
  }
}

async function upsertRows<T extends { id: string }>(
  supabase: SupabaseClient,
  table: string,
  items: T[],
): Promise<void> {
  if (items.length === 0) return
  const rows = items.map((item) => ({ id: item.id, data: item }))
  const { error } = await supabase.from(table).upsert(rows, { onConflict: 'id' })
  if (error) throw new Error(error.message)
}

async function deleteRemoved(
  supabase: SupabaseClient,
  table: string,
  idColumn: string,
  knownIds: string[],
  currentIds: string[],
): Promise<void> {
  const current = new Set(currentIds)
  const removed = knownIds.filter((id) => !current.has(id))
  if (removed.length === 0) return
  const { error } = await supabase.from(table).delete().in(idColumn, removed)
  if (error) throw new Error(error.message)
}

/**
 * Envia o estado atual para o servidor.
 *
 * Com `attendanceOnly`, envia só a presença — é o que um visitante sem login
 * pode fazer. Sem isso, envia tudo (exige admin autenticado pelas políticas RLS).
 */
export async function pushRemote(
  supabase: SupabaseClient,
  snapshot: SyncSnapshot,
  knownIds: KnownIds,
  options: { attendanceOnly?: boolean } = {},
): Promise<KnownIds> {
  if (!options.attendanceOnly) {
    // Elenco primeiro: a presença referencia jogadores (chave estrangeira).
    await upsertRows(supabase, 'players', snapshot.players)
    await upsertRows(supabase, 'matches', snapshot.matches)
    await upsertRows(supabase, 'peladas', snapshot.peladas)

    const adjustmentRows = Object.entries(snapshot.starAdjustments).map(([sourceId, appliedAt]) => ({
      source_id: sourceId,
      applied_at: appliedAt,
    }))
    if (adjustmentRows.length > 0) {
      const { error } = await supabase
        .from('star_adjustments')
        .upsert(adjustmentRows, { onConflict: 'source_id' })
      if (error) throw new Error(error.message)
    }
  }

  // Presença: uma linha por jogador do elenco, confirmado ou não, para a
  // desconfirmação também propagar para os outros aparelhos.
  const confirmed = new Set(snapshot.confirmedIds)
  const attendanceRows = snapshot.players.map((player) => ({
    player_id: player.id,
    confirmed: confirmed.has(player.id),
  }))
  if (attendanceRows.length > 0) {
    const { error } = await supabase
      .from('attendance')
      .upsert(attendanceRows, { onConflict: 'player_id' })
    if (error) throw new Error(error.message)
  }

  if (!options.attendanceOnly) {
    const current = snapshotKnownIds(snapshot)
    await deleteRemoved(supabase, 'matches', 'id', knownIds.matches, current.matches)
    await deleteRemoved(supabase, 'peladas', 'id', knownIds.peladas, current.peladas)
    await deleteRemoved(supabase, 'star_adjustments', 'source_id', knownIds.starAdjustments, current.starAdjustments)
    // Jogador por último: apagar um jogador apaga a presença dele em cascata.
    await deleteRemoved(supabase, 'players', 'id', knownIds.players, current.players)
    return current
  }

  return knownIds
}
