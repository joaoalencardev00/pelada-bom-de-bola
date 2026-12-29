'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useMemo, useState } from 'react'
import { Lock, Pencil, Plus, Search, ShieldCheck, Trash2, UsersRound, X } from 'lucide-react'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { EmptyState } from '@/components/ui/empty-state'
import { PageHeader } from '@/components/ui/page-header'
import { PageLoading } from '@/components/ui/page-loading'
import { StarRating } from '@/components/ui/star-rating'
import { StickyFooter } from '@/components/ui/sticky-footer'
import { displayName, initials, plural } from '@/lib/format'
import { aggregatePlayers } from '@/lib/stats'
import { useStats } from '@/lib/store'
import { compareByPosition, playerNivel, type Player } from '@/lib/types'
import { PlayerFormSheet } from './player-form-sheet'

function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
}

export function RosterView() {
  const router = useRouter()
  const { hydrated, players, matches, addPlayer, updatePlayer, deletePlayer, setPlayerStars, isAdmin } =
    useStats()
  const [query, setQuery] = useState('')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Player | null>(null)
  const [deleting, setDeleting] = useState<Player | null>(null)

  const totals = useMemo(() => aggregatePlayers(players, matches), [players, matches])
  const sorted = useMemo(
    () =>
      [...players].sort((a, b) =>
        compareByPosition(a, b, a.apelido?.trim() || a.nome, b.apelido?.trim() || b.nome),
      ),
    [players],
  )
  const showSearch = players.length >= 4
  const term = showSearch ? normalize(query) : ''
  const filtered = term
    ? sorted.filter((player) => normalize(`${player.nome} ${player.apelido ?? ''}`).includes(term))
    : sorted

  if (!hydrated) return <PageLoading />

  // Cadastrar, editar, excluir e trocar estrelas é só do admin conectado.
  function requireAdmin(): boolean {
    if (isAdmin) return true
    router.push('/admin?voltar=/elenco')
    return false
  }

  function openNew() {
    if (!requireAdmin()) return
    setEditing(null)
    setFormOpen(true)
  }

  function openEdit(player: Player) {
    if (!requireAdmin()) return
    setEditing(player)
    setFormOpen(true)
  }

  function openDelete(player: Player) {
    if (!requireAdmin()) return
    setDeleting(player)
  }

  return (
    <main className="min-h-dvh pb-36">
      <div className="mx-auto w-full max-w-[720px] px-5">
        <PageHeader
          title="Elenco"
          subtitle={
            players.length > 0
              ? plural(players.length, 'jogador cadastrado', 'jogadores cadastrados')
              : 'Cadastre quem costuma jogar'
          }
          backHref="/"
          backLabel="Voltar ao início"
        />

        <div className="mb-4 flex items-center gap-3 rounded-[22px] bg-card px-4 py-3 shadow-card">
          <span
            className={`grid size-10 shrink-0 place-items-center rounded-full ${isAdmin ? 'bg-sky text-brand' : 'bg-muted text-subtle'}`}
          >
            {isAdmin ? (
              <ShieldCheck className="size-5" aria-hidden="true" />
            ) : (
              <Lock className="size-5" aria-hidden="true" />
            )}
          </span>
          <p className="min-w-0 flex-1 text-[12.5px] font-medium leading-snug text-subtle">
            {isAdmin ? (
              <>
                <span className="font-extrabold text-navy">Admin conectado.</span> Toque nas estrelas de um
                jogador para trocar na hora.
              </>
            ) : (
              <>
                <span className="font-extrabold text-navy">Modo visitante.</span> Cadastrar jogadores e trocar
                as estrelas é só do admin.
              </>
            )}
          </p>
          <Link
            href="/admin?voltar=/elenco"
            className="shrink-0 rounded-full bg-sky px-3.5 py-2 text-[12.5px] font-extrabold text-brand transition hover:brightness-95 active:scale-95"
          >
            {isAdmin ? 'Admin' : 'Entrar'}
          </Link>
        </div>

        {showSearch ? (
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-4 top-1/2 size-[18px] -translate-y-1/2 text-subtle"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Buscar jogador"
              aria-label="Buscar jogador pelo nome ou apelido"
              className="h-12 w-full rounded-2xl border border-border bg-card pl-11 pr-11 text-[15px] font-medium text-ink outline-none transition placeholder:text-subtle/70 focus:border-brand focus:ring-4 focus:ring-brand/10 [&::-webkit-search-cancel-button]:appearance-none"
            />
            {query ? (
              <button
                type="button"
                onClick={() => setQuery('')}
                aria-label="Limpar busca"
                className="absolute right-2 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-full text-subtle transition hover:bg-muted"
              >
                <X className="size-4" aria-hidden="true" />
              </button>
            ) : null}
          </div>
        ) : null}

        {players.length === 0 ? (
          <div className="mt-2 rounded-[28px] bg-card shadow-card">
            <EmptyState
              icon={<UsersRound className="size-6" strokeWidth={1.9} />}
              title="Elenco vazio"
              description="Cadastre quem costuma jogar para montar os times em poucos toques."
            />
          </div>
        ) : filtered.length === 0 ? (
          <div className="mt-4 rounded-[28px] bg-card shadow-card">
            <EmptyState
              icon={<Search className="size-6" strokeWidth={1.9} />}
              title="Ninguém encontrado"
              description={`Nenhum jogador com “${query.trim()}” no elenco.`}
            />
          </div>
        ) : (
          <ul className="mt-4 space-y-3">
            {filtered.map((player) => {
              const stats = totals[player.id] ?? { partidas: 0, gols: 0, assistencias: 0, vitorias: 0 }
              const detail = [player.apelido ? `“${player.apelido}”` : null, player.posicao]
                .filter(Boolean)
                .join(' · ')
              const numbers: [string, number][] = [
                ['Partidas', stats.partidas],
                ['Gols', stats.gols],
                ['Assist.', stats.assistencias],
                ['Vitórias', stats.vitorias],
              ]
              return (
                <li key={player.id} className="rounded-[24px] bg-card p-4 shadow-card">
                  <div className="flex items-start gap-3">
                    <span
                      className="grid size-11 shrink-0 place-items-center rounded-full bg-sky text-[13px] font-extrabold text-brand"
                      aria-hidden="true"
                    >
                      {initials(displayName(player))}
                    </span>
                    <div className="min-w-0 flex-1 pt-0.5">
                      <p className="truncate text-[15.5px] font-extrabold leading-tight text-navy">{player.nome}</p>
                      <p className="mt-0.5 truncate text-[12.5px] text-subtle">
                        {detail || 'Sem apelido ou posição'}
                      </p>
                      <div className="-ml-1 mt-0.5 flex items-center gap-1">
                        <StarRating
                          value={playerNivel(player)}
                          label={player.nome}
                          onChange={(nivel) => {
                            if (requireAdmin()) setPlayerStars(player.id, nivel)
                          }}
                        />
                        <span className="text-[11px] font-bold tabular-nums text-subtle">
                          {playerNivel(player)}/5
                        </span>
                      </div>
                    </div>
                    <div className="-mr-1 -mt-1 flex shrink-0 items-center gap-0.5">
                      <button
                        type="button"
                        onClick={() => openEdit(player)}
                        aria-label={`Editar ${player.nome}`}
                        className="grid size-11 place-items-center rounded-full text-subtle transition hover:bg-sky hover:text-brand active:scale-95"
                      >
                        <Pencil className="size-[18px]" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openDelete(player)}
                        aria-label={`Excluir ${player.nome}`}
                        className="grid size-11 place-items-center rounded-full text-subtle transition hover:bg-destructive/10 hover:text-destructive active:scale-95"
                      >
                        <Trash2 className="size-[18px]" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  <div className="mt-3 grid grid-cols-4 gap-1 rounded-2xl bg-background px-2 py-3">
                    {numbers.map(([label, value]) => (
                      <div key={label} className="flex flex-col items-center gap-1 text-center">
                        <span className="text-[16px] font-extrabold leading-none tabular-nums text-navy">{value}</span>
                        <span className="text-[9.5px] font-bold uppercase tracking-[0.1em] text-subtle">{label}</span>
                      </div>
                    ))}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      <StickyFooter>
        <button
          type="button"
          onClick={openNew}
          className="gradient-primary flex h-14 w-full items-center justify-center gap-2 rounded-2xl text-[15.5px] font-bold text-white shadow-soft transition hover:brightness-110 active:scale-[0.99]"
        >
          <Plus className="size-5" strokeWidth={2.5} aria-hidden="true" />
          Adicionar jogador
        </button>
      </StickyFooter>

      <PlayerFormSheet
        open={formOpen}
        player={editing}
        onClose={() => {
          setFormOpen(false)
          setEditing(null)
        }}
        onSubmit={(input) => {
          if (editing) updatePlayer(editing.id, input)
          else addPlayer(input)
          setFormOpen(false)
          setEditing(null)
        }}
      />

      <ConfirmDialog
        open={deleting !== null}
        title={deleting ? `Excluir ${deleting.nome}?` : 'Excluir jogador?'}
        description="Ele sai do elenco e não aparece mais para montar times. As partidas já registradas no histórico continuam iguais."
        confirmLabel="Excluir do elenco"
        destructive
        onClose={() => setDeleting(null)}
        onConfirm={() => {
          if (deleting) deletePlayer(deleting.id)
          setDeleting(null)
        }}
      />
    </main>
  )
}
