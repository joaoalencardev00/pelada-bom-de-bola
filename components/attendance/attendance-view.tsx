'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useMemo, useState } from 'react'
import { CalendarCheck2, Check, Link2, Play, Trophy, UserPlus, UsersRound } from 'lucide-react'
import { EmptyState } from '@/components/ui/empty-state'
import { PageHeader } from '@/components/ui/page-header'
import { PageLoading } from '@/components/ui/page-loading'
import { StickyFooter } from '@/components/ui/sticky-footer'
import { displayName, initials, plural } from '@/lib/format'
import { useStats } from '@/lib/store'
import { playerNivel } from '@/lib/types'
import { cn } from '@/lib/utils'

export function AttendanceView() {
  const router = useRouter()
  const {
    hydrated,
    players,
    ongoing,
    confirmedIds,
    toggleConfirmed,
    setAllConfirmed,
    clearConfirmed,
    startSetup,
    serverMode,
    syncStatus,
  } = useStats()
  const [linkCopied, setLinkCopied] = useState(false)

  const roster = useMemo(
    () =>
      [...players].sort((a, b) =>
        displayName(a).localeCompare(displayName(b), 'pt-BR', { sensitivity: 'base' }),
      ),
    [players],
  )
  const confirmed = useMemo(
    () => roster.filter((player) => confirmedIds.includes(player.id)),
    [roster, confirmedIds],
  )
  const allConfirmed = roster.length > 0 && confirmed.length === roster.length

  if (!hydrated) return <PageLoading />

  async function sharePresenceLink() {
    const url = `${window.location.origin}/presenca`
    const text = `Confirma presença na próxima pelada tocando no seu nome: ${url}`
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Presença — Pelada Bom de Bola!', text, url })
        return
      } catch {
        // Compartilhamento cancelado: cai para copiar o link.
      }
    }
    try {
      await navigator.clipboard.writeText(text)
      setLinkCopied(true)
      setTimeout(() => setLinkCopied(false), 2500)
    } catch {
      window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener')
    }
  }

  function startWithConfirmed() {
    if (ongoing) {
      router.push('/nova')
      return
    }
    startSetup()
    router.push('/nova')
  }

  return (
    <main className="min-h-dvh pb-44">
      <div className="mx-auto w-full max-w-[720px] px-5">
        <PageHeader
          title="Presença"
          subtitle={
            players.length > 0
              ? `${plural(confirmed.length, 'confirmado', 'confirmados')} de ${plural(players.length, 'jogador', 'jogadores')} do elenco`
              : 'Quem vai na próxima pelada?'
          }
          backHref="/"
          backLabel="Voltar ao início"
        />

        <section
          aria-label="Como funciona a lista de presença"
          className="rounded-[24px] bg-sky/50 p-4 ring-1 ring-brand/15 sm:p-5"
        >
          <p className="flex items-center gap-2 text-[15px] font-extrabold leading-tight text-navy">
            <CalendarCheck2 className="size-5 shrink-0 text-brand" aria-hidden="true" />
            Quem confirmou para a próxima pelada?
          </p>
          <p className="mt-1.5 text-[13px] leading-snug text-subtle">
            {serverMode
              ? 'Toque no seu nome para confirmar. A lista sincroniza entre aparelhos: mande o link desta tela no grupo e cada um confirma do próprio celular, sem login. Ao começar uma partida ou criar uma pelada, os confirmados já entram selecionados.'
              : 'Toque em quem confirmou no grupo. É um controle local seu, salvo neste aparelho: ninguém confirma por link. Ao começar uma partida ou criar uma pelada, os confirmados já entram selecionados.'}
          </p>
          {serverMode ? (
            <>
              <button
                type="button"
                onClick={sharePresenceLink}
                className="gradient-primary mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-2xl text-[14.5px] font-bold text-white shadow-card transition hover:brightness-110 active:scale-[0.99]"
              >
                <Link2 className="size-[18px]" aria-hidden="true" />
                {linkCopied ? 'Link copiado! Cola no grupo' : 'Mandar o link de presença no grupo'}
              </button>
              <p className="mt-2 text-[12px] font-semibold text-subtle" role="status">
                {syncStatus === 'synced'
                  ? 'Lista sincronizada com o servidor.'
                  : syncStatus === 'syncing'
                    ? 'Sincronizando…'
                    : syncStatus === 'offline'
                      ? 'Servidor inacessível agora: sua confirmação fica neste aparelho e sobe depois.'
                      : 'Confirmações sobem para o servidor automaticamente.'}
              </p>
            </>
          ) : null}
          <p aria-live="polite" className="mt-3 text-[13px] font-bold text-navy">
            {confirmed.length === 0
              ? 'Ninguém confirmado ainda.'
              : `${plural(confirmed.length, 'confirmado', 'confirmados')}: ${confirmed
                  .map((player) => displayName(player))
                  .join(', ')}`}
          </p>
        </section>

        {players.length === 0 ? (
          <div className="mt-4 rounded-[28px] bg-card shadow-card">
            <EmptyState
              icon={<UsersRound className="size-6" strokeWidth={1.9} />}
              title="Elenco vazio"
              description="Cadastre quem costuma jogar para montar a lista de presença."
            >
              <Link
                href="/elenco"
                className="gradient-primary flex h-13 items-center justify-center gap-2 rounded-2xl text-[15px] font-bold text-white shadow-card"
              >
                <UserPlus className="size-[18px]" aria-hidden="true" />
                Cadastrar no elenco
              </Link>
            </EmptyState>
          </div>
        ) : (
          <>
            <div className="mt-5 flex items-center justify-between gap-3">
              <span className="text-[11px] font-bold uppercase tracking-[0.18em] text-subtle">
                Elenco
              </span>
              <span className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAllConfirmed(!allConfirmed)}
                  className="rounded-full bg-card px-3.5 py-2 text-[12px] font-bold text-brand shadow-card ring-1 ring-border transition hover:bg-sky active:scale-95"
                >
                  {allConfirmed ? 'Desmarcar todos' : 'Confirmar todos'}
                </button>
                {confirmed.length > 0 ? (
                  <button
                    type="button"
                    onClick={clearConfirmed}
                    className="rounded-full bg-card px-3.5 py-2 text-[12px] font-bold text-subtle shadow-card ring-1 ring-border transition hover:bg-sky active:scale-95"
                  >
                    Limpar lista
                  </button>
                ) : null}
              </span>
            </div>

            <ul className="mt-3 space-y-2.5">
              {roster.map((player) => {
                const active = confirmedIds.includes(player.id)
                return (
                  <li key={player.id}>
                    <button
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleConfirmed(player.id)}
                      className={cn(
                        'flex min-h-14 w-full items-center gap-3 rounded-[20px] px-4 py-2.5 text-left transition active:scale-[0.99]',
                        active
                          ? 'gradient-primary text-white shadow-card'
                          : 'bg-card text-ink shadow-card ring-1 ring-border/70 hover:bg-sky/60',
                      )}
                    >
                      <span
                        className={cn(
                          'grid size-10 shrink-0 place-items-center rounded-full text-[12px] font-extrabold',
                          active ? 'bg-white/20 text-white' : 'bg-sky text-brand',
                        )}
                        aria-hidden="true"
                      >
                        {initials(displayName(player))}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[15px] font-extrabold leading-tight">
                          {displayName(player)}
                        </span>
                        <span
                          className={cn(
                            'mt-0.5 block text-[12px] font-semibold',
                            active ? 'text-white/75' : 'text-subtle',
                          )}
                        >
                          {player.posicao ? `${player.posicao} · ` : ''}
                          {playerNivel(player)} {playerNivel(player) === 1 ? 'estrela' : 'estrelas'}
                          {active ? ' · confirmado' : ''}
                        </span>
                      </span>
                      <span
                        className={cn(
                          'grid size-7 shrink-0 place-items-center rounded-full border-2 transition-colors',
                          active
                            ? 'border-white bg-white text-brand'
                            : 'border-border text-transparent',
                        )}
                        aria-hidden="true"
                      >
                        <Check className="size-4" strokeWidth={3.5} />
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </>
        )}
      </div>

      {players.length > 0 ? (
        <StickyFooter>
          {confirmed.length < 2 && !ongoing ? (
            <p className="mb-2 text-center text-[12.5px] font-medium text-subtle">
              Confirme pelo menos 2 jogadores para começar com a lista pronta.
            </p>
          ) : null}
          <button
            type="button"
            disabled={confirmed.length < 2 && !ongoing}
            onClick={startWithConfirmed}
            className="gradient-primary flex h-14 w-full items-center justify-center gap-2 rounded-2xl text-[15.5px] font-bold text-white shadow-soft transition hover:brightness-110 active:scale-[0.99] disabled:pointer-events-none disabled:opacity-40"
          >
            <Play className="size-5" fill="currentColor" aria-hidden="true" />
            {ongoing ? 'Continuar partida em andamento' : 'Nova partida com os confirmados'}
          </button>
          <Link
            href="/peladas/novo"
            className="mt-2.5 flex h-13 w-full items-center justify-center gap-2 rounded-2xl bg-card text-[14.5px] font-bold text-navy shadow-card ring-1 ring-border transition hover:bg-sky active:scale-[0.99]"
          >
            <Trophy className="size-[18px] text-brand" aria-hidden="true" />
            Criar pelada com os confirmados
          </Link>
        </StickyFooter>
      ) : null}
    </main>
  )
}
