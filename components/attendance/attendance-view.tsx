'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useMemo, useState } from 'react'
import {
  CalendarCheck2,
  Check,
  CircleDollarSign,
  Link2,
  Play,
  Trophy,
  UserCheck,
  UserPlus,
  UserX,
  UsersRound,
} from 'lucide-react'
import { EmptyState } from '@/components/ui/empty-state'
import { PageHeader } from '@/components/ui/page-header'
import { PageLoading } from '@/components/ui/page-loading'
import { StickyFooter } from '@/components/ui/sticky-footer'
import { displayName, formatScheduleWhen, initials, plural } from '@/lib/format'
import { useStats } from '@/lib/store'
import { compareByPosition, playerNivel, type AttendanceStatus } from '@/lib/types'
import { cn } from '@/lib/utils'

const STATUS_ORDER: Record<AttendanceStatus, number> = { confirmed: 0, pending: 1, absent: 2 }

export function AttendanceView() {
  const router = useRouter()
  const {
    hydrated,
    players,
    ongoing,
    attendance,
    confirmedIds,
    absentIds,
    payments,
    togglePaid,
    toggleConfirmed,
    setAttendance,
    setAllConfirmed,
    clearAttendance,
    nextSchedule,
    startSetup,
    isAdmin,
    adminEmail,
    linkedPlayerId,
    serverMode,
    syncStatus,
  } = useStats()
  const [linkCopied, setLinkCopied] = useState(false)

  const statusOf = (playerId: string): AttendanceStatus => attendance[playerId] ?? 'pending'

  const roster = useMemo(
    () =>
      [...players].sort((a, b) => {
        const byStatus = STATUS_ORDER[attendance[a.id] ?? 'pending'] - STATUS_ORDER[attendance[b.id] ?? 'pending']
        return byStatus !== 0 ? byStatus : compareByPosition(a, b, displayName(a), displayName(b))
      }),
    [players, attendance],
  )
  const confirmed = useMemo(
    () => roster.filter((player) => confirmedIds.includes(player.id)),
    [roster, confirmedIds],
  )
  const absent = useMemo(() => roster.filter((player) => absentIds.includes(player.id)), [roster, absentIds])
  const pendingCount = players.length - confirmed.length - absent.length
  const paidConfirmed = confirmed.filter((player) => payments[player.id])
  const unpaidConfirmed = confirmed.filter((player) => !payments[player.id])
  const allConfirmed = players.length > 0 && confirmed.length + absent.length === players.length && absent.length === 0
  const hasMarks = confirmed.length > 0 || absent.length > 0 || Object.keys(payments).length > 0

  if (!hydrated) return <PageLoading />

  async function sharePresenceLink() {
    const url = `${window.location.origin}/presenca`
    const text = nextSchedule
      ? `${nextSchedule.name} marcada: ${formatScheduleWhen(nextSchedule.startsAt)}${nextSchedule.location ? `, em ${nextSchedule.location}` : ''}. Confirma presença tocando no seu nome: ${url}`
      : `Confirma presença na próxima pelada tocando no seu nome: ${url}`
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
              ? `${plural(confirmed.length, 'confirmado', 'confirmados')}, ${plural(absent.length, 'ausente', 'ausentes')} e ${pendingCount} sem resposta`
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
            {nextSchedule
              ? `Presença para ${nextSchedule.name}`
              : 'Quem confirmou para a próxima pelada?'}
          </p>
          {nextSchedule ? (
            <p className="mt-1.5 text-[13.5px] font-bold capitalize leading-snug text-ink">
              {formatScheduleWhen(nextSchedule.startsAt)}
              {nextSchedule.location ? ` · ${nextSchedule.location}` : ''}
              {nextSchedule.notes ? (
                <span className="block text-[12.5px] font-medium normal-case text-subtle">{nextSchedule.notes}</span>
              ) : null}
            </p>
          ) : null}
          <p className="mt-1.5 text-[13px] leading-snug text-subtle">
            {serverMode
              ? 'Toque no seu nome para confirmar. A lista sincroniza entre aparelhos: mande o link desta tela no grupo e cada um confirma do próprio celular, sem login. Ao começar uma partida ou criar uma pelada, os confirmados já entram selecionados.'
              : 'Toque em quem confirmou no grupo. É um controle local seu, salvo neste aparelho: ninguém confirma por link. Ao começar uma partida ou criar uma pelada, os confirmados já entram selecionados.'}
          </p>
          <p className="mt-1.5 text-[13px] leading-snug text-subtle">
            {isAdmin
              ? 'Faltou na hora do jogo? Toque em “Faltou” ao lado do nome: quem está ausente não entra na seleção nem no sorteio. Se a pessoa chegar atrasada, toque em “Chegou” para voltar.'
              : 'Quem faltar na hora do jogo pode ser marcado como ausente pelo admin e fica fora do sorteio.'}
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

          {players.length > 0 ? (
            <div className="mt-3 flex flex-wrap gap-2" aria-label="Resumo da presença">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-brand px-3 py-1.5 text-[12px] font-bold text-white">
                <UserCheck className="size-3.5" aria-hidden="true" />
                {plural(confirmed.length, 'confirmado', 'confirmados')}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-red-100 px-3 py-1.5 text-[12px] font-bold text-red-700">
                <UserX className="size-3.5" aria-hidden="true" />
                {plural(absent.length, 'ausente', 'ausentes')}
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-card px-3 py-1.5 text-[12px] font-bold text-subtle ring-1 ring-border">
                {pendingCount} sem resposta
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1.5 text-[12px] font-bold text-emerald-800">
                <CircleDollarSign className="size-3.5" aria-hidden="true" />
                {paidConfirmed.length} de {confirmed.length} pagaram
              </span>
            </div>
          ) : null}

          <p aria-live="polite" className="mt-3 text-[13px] font-bold text-navy">
            {confirmed.length === 0
              ? 'Ninguém confirmado ainda.'
              : `Confirmados: ${confirmed.map((player) => displayName(player)).join(', ')}`}
          </p>
          {absent.length > 0 ? (
            <p aria-live="polite" className="mt-1 text-[13px] font-semibold text-red-700">
              Ausentes: {absent.map((player) => displayName(player)).join(', ')}
            </p>
          ) : null}
          {unpaidConfirmed.length > 0 ? (
            <p aria-live="polite" className="mt-1 text-[13px] font-semibold text-amber-700">
              Confirmaram e ainda não pagaram: {unpaidConfirmed.map((player) => displayName(player)).join(', ')}
            </p>
          ) : confirmed.length > 0 ? (
            <p aria-live="polite" className="mt-1 text-[13px] font-semibold text-emerald-700">
              Todo mundo que confirmou já pagou.
            </p>
          ) : null}
          <p className="mt-1.5 text-[12.5px] leading-snug text-subtle">
            A bolinha ao lado do nome é a conferência de pagamento: verde é pagou, vazia é não pagou.
            {isAdmin ? ' Toque nela para marcar ou desmarcar.' : ' Só o admin marca quem pagou.'}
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
                {hasMarks ? (
                  <button
                    type="button"
                    onClick={clearAttendance}
                    className="rounded-full bg-card px-3.5 py-2 text-[12px] font-bold text-subtle shadow-card ring-1 ring-border transition hover:bg-sky active:scale-95"
                  >
                    Limpar lista
                  </button>
                ) : null}
              </span>
            </div>
            {hasMarks ? (
              <p className="mt-2 text-[12px] font-medium text-subtle">
                “Limpar lista” apaga confirmações, ausências e pagamentos para a próxima pelada.
              </p>
            ) : null}

            <ul className="mt-3 space-y-2.5">
              {roster.map((player) => {
                const status = statusOf(player.id)
                const active = status === 'confirmed'
                const isAbsent = status === 'absent'
                const name = displayName(player)
                return (
                  <li
                    key={player.id}
                    className={cn(
                      'flex items-stretch gap-2 rounded-[20px] p-2 transition',
                      active
                        ? 'gradient-primary text-white shadow-card'
                        : isAbsent
                          ? 'bg-red-50 text-ink opacity-75 shadow-card ring-1 ring-red-200'
                          : 'bg-card text-ink shadow-card ring-1 ring-border/70',
                    )}
                  >
                    <button
                      type="button"
                      aria-pressed={active}
                      aria-label={
                        isAbsent
                          ? `${name} está ausente${isAdmin ? '. Toque em Chegou se ele aparecer' : ''}`
                          : active
                            ? `Desconfirmar ${name}`
                            : `Confirmar ${name}`
                      }
                      disabled={
                        (isAbsent && !isAdmin) ||
                        // Conta vinculada a um jogador só confirma a presença dele mesmo.
                        (Boolean(adminEmail) && Boolean(linkedPlayerId) && !isAdmin && linkedPlayerId !== player.id)
                      }
                      onClick={() => toggleConfirmed(player.id)}
                      className="flex min-h-12 min-w-0 flex-1 items-center gap-3 rounded-2xl px-2 py-1 text-left transition active:scale-[0.99] disabled:cursor-default"
                    >
                      <span
                        className={cn(
                          'grid size-10 shrink-0 place-items-center rounded-full text-[12px] font-extrabold',
                          active ? 'bg-white/20 text-white' : isAbsent ? 'bg-red-100 text-red-700' : 'bg-sky text-brand',
                        )}
                        aria-hidden="true"
                      >
                        {initials(name)}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span
                          className={cn(
                            'block truncate text-[15px] font-extrabold leading-tight',
                            isAbsent && 'line-through decoration-red-400 decoration-2',
                          )}
                        >
                          {name}
                        </span>
                        <span
                          className={cn(
                            'mt-0.5 block text-[12px] font-semibold',
                            active ? 'text-white/75' : isAbsent ? 'text-red-700' : 'text-subtle',
                          )}
                        >
                          {player.posicao ? `${player.posicao} · ` : ''}
                          {playerNivel(player)} {playerNivel(player) === 1 ? 'estrela' : 'estrelas'}
                          {active ? ' · confirmado' : isAbsent ? ' · ausente — faltou' : ' · sem resposta'}
                        </span>
                      </span>
                      <span
                        className={cn(
                          'grid size-7 shrink-0 place-items-center rounded-full border-2 transition-colors',
                          active
                            ? 'border-white bg-white text-brand'
                            : isAbsent
                              ? 'border-red-300 bg-red-100 text-red-700'
                              : 'border-border text-transparent',
                        )}
                        aria-hidden="true"
                      >
                        {isAbsent ? (
                          <UserX className="size-4" strokeWidth={2.5} />
                        ) : (
                          <Check className="size-4" strokeWidth={3.5} />
                        )}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={!isAdmin}
                      onClick={() => togglePaid(player.id)}
                      aria-pressed={Boolean(payments[player.id])}
                      aria-label={
                        payments[player.id]
                          ? `${name} pagou${isAdmin ? '. Toque para desmarcar o pagamento' : ''}`
                          : `${name} não pagou${isAdmin ? '. Toque para marcar como pago' : ''}`
                      }
                      title={payments[player.id] ? 'Pagou' : 'Não pagou'}
                      className={cn(
                        'flex min-h-12 shrink-0 flex-col items-center justify-center gap-0.5 self-center rounded-xl px-2 py-1 transition',
                        isAdmin ? 'active:scale-95' : 'cursor-default',
                      )}
                    >
                      <span
                        className={cn(
                          'grid size-8 place-items-center rounded-full border-2 transition-colors',
                          payments[player.id]
                            ? 'border-emerald-500 bg-emerald-500 text-white'
                            : active
                              ? 'border-white/60 bg-transparent text-transparent'
                              : 'border-border bg-card text-transparent',
                        )}
                        aria-hidden="true"
                      >
                        <Check className="size-4" strokeWidth={3.5} />
                      </span>
                      <span
                        className={cn(
                          'text-[10px] font-bold uppercase tracking-[0.08em]',
                          payments[player.id]
                            ? 'text-emerald-600'
                            : active
                              ? 'text-white/75'
                              : 'text-subtle',
                        )}
                      >
                        {payments[player.id] ? 'Pagou' : 'Não pagou'}
                      </span>
                    </button>

                    {isAdmin ? (
                      isAbsent ? (
                        <span className="flex shrink-0 flex-col justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setAttendance(player.id, 'confirmed')}
                            aria-label={`${name} chegou: voltar para confirmado`}
                            className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl bg-brand px-3 text-[12.5px] font-bold text-white transition hover:brightness-110 active:scale-95"
                          >
                            <UserCheck className="size-4" aria-hidden="true" />
                            Chegou
                          </button>
                          <button
                            type="button"
                            onClick={() => setAttendance(player.id, 'pending')}
                            aria-label={`Tirar ${name} de ausente e deixar sem resposta`}
                            className="flex min-h-9 items-center justify-center rounded-xl bg-card px-3 text-[11.5px] font-bold text-subtle ring-1 ring-border transition hover:bg-sky active:scale-95"
                          >
                            Sem resposta
                          </button>
                        </span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setAttendance(player.id, 'absent')}
                          aria-label={`Marcar ${name} como ausente: faltou`}
                          className={cn(
                            'flex min-h-12 shrink-0 items-center justify-center gap-1.5 self-center rounded-xl px-3 text-[12.5px] font-bold transition active:scale-95',
                            active
                              ? 'bg-white/15 text-white ring-1 ring-white/40 hover:bg-white/25'
                              : 'bg-red-50 text-red-700 ring-1 ring-red-200 hover:bg-red-100',
                          )}
                        >
                          <UserX className="size-4" aria-hidden="true" />
                          Faltou
                        </button>
                      )
                    ) : null}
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
