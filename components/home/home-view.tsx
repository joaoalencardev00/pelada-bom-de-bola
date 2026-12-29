'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useMemo, useState } from 'react'
import { CalendarCheck2, CalendarDays, ChevronRight, Lock, Medal, Play, Plus, ShieldCheck, UserRound } from 'lucide-react'
import { ConfirmDialog } from '@/components/ui/confirm-dialog'
import { EmptyState } from '@/components/ui/empty-state'
import { SectionLabel } from '@/components/ui/section-label'
import { useStats } from '@/lib/store'
import { buildSeasonRanking, eventScore, teamLabel } from '@/lib/stats'
import { plural } from '@/lib/format'
import { ScheduleSection } from '@/components/pelada/schedule-section'
import { formatScheduleWhen } from '@/lib/format'
import { PeladaSpotlight } from './pelada-spotlight'
import { RecentMatchRow } from './recent-matches'
import { RecordsCard } from './records-card'

export function HomeView() {
  const { hydrated, players, matches, ongoing, confirmedIds, absentIds, nextSchedule, startSetup, isAdmin, serverMode, syncStatus } =
    useStats()
  const router = useRouter()
  const [confirmNew, setConfirmNew] = useState(false)

  const ended = useMemo(() => [...matches].sort((a, b) => b.endedAt - a.endedAt), [matches])
  const confirmedCount = useMemo(
    () => players.filter((player) => confirmedIds.includes(player.id)).length,
    [players, confirmedIds],
  )
  const absentCount = useMemo(
    () => players.filter((player) => absentIds.includes(player.id)).length,
    [players, absentIds],
  )
  const seasonLeader = useMemo(() => buildSeasonRanking(matches)[0] ?? null, [matches])

  const ongoingPelada = ongoing?.pelada ?? null
  let actionTitle = 'Nova partida'
  let actionSubtitle = 'Comece agora e registre tudo ao vivo'
  if (ongoing) {
    actionTitle = ongoingPelada ? 'Continuar jogo da pelada' : 'Continuar partida'
    if (ongoing.phase === 'live') {
      const score = eventScore(ongoing.events)
      actionSubtitle = `${teamLabel(ongoing.teams[0])} ${score.a} x ${score.b} ${teamLabel(ongoing.teams[1])} · ao vivo`
      if (ongoingPelada) actionSubtitle += ` · ${ongoingPelada.peladaName}`
    } else {
      actionSubtitle =
        ongoing.setupStep === 'teams' ? 'Times em montagem — falta pouco' : 'Escolha quem vai jogar e monte os times'
    }
  }

  function handleMainAction() {
    if (ongoing) {
      router.push('/nova')
      return
    }
    startSetup()
    router.push('/nova')
  }

  return (
    <main className="min-h-dvh pb-14">
      <header className="gradient-hero relative overflow-hidden text-white">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-24 -top-28 size-[300px] rounded-full border border-white/10"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-44 -top-48 size-[540px] rounded-full border border-white/10"
        />

        <div className="relative mx-auto w-full max-w-[720px] px-5 pb-24 pt-5 sm:pt-7">
          <div className="animate-rise flex flex-wrap items-center justify-between gap-x-2 gap-y-2.5">
            <Link href="/" aria-label="Pelada Bom de Bola! — início" className="flex items-center gap-2.5">
              <Image
                src="/logo.jpg"
                alt=""
                width={88}
                height={88}
                priority
                className="size-11 shrink-0 rounded-2xl object-cover ring-1 ring-white/35 sm:size-12"
              />
              <span className="flex flex-col leading-none">
                <span className="text-[13.5px] font-extrabold tracking-[0.14em] sm:text-[14.5px] sm:tracking-[0.16em]">
                  PELADA
                </span>
                <span className="mt-1 text-[9px] font-bold tracking-[0.26em] text-white/65 sm:text-[9.5px] sm:tracking-[0.3em]">
                  BOM DE BOLA!
                </span>
              </span>
            </Link>

            <nav aria-label="Atalhos" className="ml-auto flex items-center gap-1.5 sm:gap-2">
              <Link
                href="/elenco"
                className="relative inline-flex h-11 items-center rounded-full border border-white/35 bg-white/10 px-3.5 text-[13px] font-bold text-white backdrop-blur-sm transition after:absolute after:inset-x-0 after:-inset-y-1 after:content-[''] hover:bg-white/20 active:scale-95 sm:px-4 sm:text-[13.5px]"
              >
                Elenco
              </Link>
              <Link
                href="/login"
                className="relative inline-flex h-11 items-center gap-1.5 rounded-full border border-white/35 bg-white/10 px-3.5 text-[13px] font-bold text-white backdrop-blur-sm transition after:absolute after:inset-x-0 after:-inset-y-1 after:content-[''] hover:bg-white/20 active:scale-95 sm:px-4 sm:text-[13.5px]"
              >
                <UserRound className="size-4" aria-hidden="true" />
                Login
              </Link>
              <Link
                href="/admin"
                aria-label={isAdmin ? 'Admin conectado' : 'Entrar como admin'}
                className="relative inline-flex h-11 items-center gap-1.5 rounded-full border border-white/35 bg-white/10 px-3.5 text-[13px] font-bold text-white backdrop-blur-sm transition after:absolute after:inset-x-0 after:-inset-y-1 after:content-[''] hover:bg-white/20 active:scale-95 sm:px-4 sm:text-[13.5px]"
              >
                {isAdmin ? (
                  <ShieldCheck className="size-4" aria-hidden="true" />
                ) : (
                  <Lock className="size-4" aria-hidden="true" />
                )}
                Admin
              </Link>
              <Link
                href="/historico"
                className="relative inline-flex h-11 items-center rounded-full border border-white/35 bg-white/10 px-3.5 text-[13px] font-bold text-white backdrop-blur-sm transition after:absolute after:inset-x-0 after:-inset-y-1 after:content-[''] hover:bg-white/20 active:scale-95 sm:px-4 sm:text-[13.5px]"
              >
                Histórico
              </Link>
            </nav>
          </div>

          <div className="animate-rise mt-10 sm:mt-14" style={{ animationDelay: '90ms' }}>
            <p className="flex items-center gap-2.5 text-[11px] font-bold uppercase tracking-[0.22em] text-white/70">
              <span aria-hidden="true" className="h-px w-6 bg-white/50" />
              Pelada entre amigos
            </p>
            <h1 className="mt-4 max-w-[15ch] text-[35px] font-extrabold leading-[1.04] tracking-[-0.025em] text-balance sm:max-w-[17ch] sm:text-[52px]">
              Toda pelada merece estatística de verdade.
            </h1>
            <p className="mt-4 max-w-[46ch] text-[15px] leading-relaxed text-[#C7DBFA] sm:text-[16.5px]">
              Monte os times, registre gols e assistências em poucos toques e descubra o artilheiro, o garçom e o
              melhor time do dia.
            </p>
            {serverMode ? (
              <p className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-white/25 bg-white/10 px-3 py-1 text-[11.5px] font-bold text-white/85" role="status">
                <span
                  aria-hidden="true"
                  className={`size-1.5 rounded-full ${syncStatus === 'synced' ? 'bg-emerald-300' : syncStatus === 'offline' ? 'bg-amber-300' : 'bg-sky-200'}`}
                />
                {syncStatus === 'synced'
                  ? 'Sincronizado entre aparelhos'
                  : syncStatus === 'syncing'
                    ? 'Sincronizando…'
                    : syncStatus === 'pending'
                      ? 'Alterações esperando o admin entrar'
                      : 'Servidor inacessível — modo local por enquanto'}
              </p>
            ) : null}
          </div>
        </div>
      </header>

      <div className="mx-auto w-full max-w-[720px] px-5">
        <div className="animate-rise relative z-10 -mt-14" style={{ animationDelay: '180ms' }}>
          <button
            type="button"
            onClick={handleMainAction}
            className="group block w-full rounded-[28px] bg-card p-2 text-left shadow-soft transition-transform duration-200 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand/40 active:translate-y-0 active:scale-[0.99]"
          >
            <span className="gradient-primary flex items-center justify-between gap-4 rounded-[22px] px-5 py-5 sm:px-6">
              <span className="min-w-0">
                <span className="block text-[19px] font-extrabold leading-tight text-white">{actionTitle}</span>
                <span className="mt-1 block text-[13.5px] font-medium leading-snug text-[#C7DBFA]">
                  {actionSubtitle}
                </span>
              </span>
              <span className="grid size-13 shrink-0 place-items-center rounded-full bg-white/15 text-white ring-1 ring-white/25 transition-transform duration-200 group-hover:scale-105 group-active:scale-95">
                {ongoing ? (
                  <Play className="size-6 translate-x-px" fill="currentColor" aria-hidden="true" />
                ) : (
                  <Plus className="size-7" strokeWidth={2.5} aria-hidden="true" />
                )}
              </span>
            </span>
          </button>

          {ongoing ? (
            <button
              type="button"
              onClick={() => setConfirmNew(true)}
              className="mx-auto mt-3 block px-4 text-[13px] font-semibold text-subtle underline-offset-4 transition hover:text-brand hover:underline"
            >
              {ongoingPelada ? 'Descartar jogo e começar outra' : 'Descartar e começar outra'}
            </button>
          ) : null}
        </div>

        <ScheduleSection variant="home" />

        <section className="mt-7" aria-label="Presença e ranking">
          <div className="grid gap-3 sm:grid-cols-2">
            <Link
              href="/presenca"
              className="group flex items-center gap-3.5 rounded-[24px] bg-card p-4 shadow-card transition hover:-translate-y-0.5 hover:shadow-soft active:translate-y-0"
            >
              <span className="grid size-12 shrink-0 place-items-center rounded-full bg-sky text-brand">
                <CalendarCheck2 className="size-6" strokeWidth={1.9} aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15.5px] font-extrabold leading-tight text-navy">
                  Presença
                </span>
                <span className="mt-0.5 block truncate text-[12.5px] font-medium text-subtle">
                  {!hydrated
                    ? 'Quem vai na próxima pelada?'
                    : nextSchedule
                      ? `${nextSchedule.name} · ${formatScheduleWhen(nextSchedule.startsAt)}${confirmedCount > 0 ? ` · ${plural(confirmedCount, 'confirmado', 'confirmados')}` : ''}`
                      : confirmedCount > 0
                        ? `${plural(confirmedCount, 'confirmado', 'confirmados')}${absentCount > 0 ? ` · ${plural(absentCount, 'ausente', 'ausentes')}` : ''} para a próxima pelada`
                        : 'Marque quem confirmou para a próxima'}
                </span>
              </span>
              <ChevronRight
                className="size-5 shrink-0 text-subtle/70 transition group-hover:translate-x-0.5 group-hover:text-brand"
                aria-hidden="true"
              />
            </Link>

            <Link
              href="/historico?aba=ranking"
              className="group flex items-center gap-3.5 rounded-[24px] bg-card p-4 shadow-card transition hover:-translate-y-0.5 hover:shadow-soft active:translate-y-0"
            >
              <span className="grid size-12 shrink-0 place-items-center rounded-full bg-sky text-brand">
                <Medal className="size-6" strokeWidth={1.9} aria-hidden="true" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[15.5px] font-extrabold leading-tight text-navy">
                  Ranking da temporada
                </span>
                <span className="mt-0.5 block truncate text-[12.5px] font-medium text-subtle">
                  {!hydrated
                    ? 'Pontos por gol, assistência e vitória'
                    : seasonLeader
                      ? `Líder: ${seasonLeader.name} · ${plural(seasonLeader.pontos, 'ponto', 'pontos')}`
                      : 'Pontos por gol, assistência e vitória'}
                </span>
              </span>
              <ChevronRight
                className="size-5 shrink-0 text-subtle/70 transition group-hover:translate-x-0.5 group-hover:text-brand"
                aria-hidden="true"
              />
            </Link>
          </div>
        </section>

        <section className="mt-7" aria-label="Pelada">
          <div className="mb-3 flex items-center justify-between gap-3">
            <SectionLabel>Pelada</SectionLabel>
            <Link
              href="/peladas"
              className="text-[12.5px] font-bold text-brand underline-offset-4 transition hover:underline"
            >
              Ver todas
            </Link>
          </div>
          <PeladaSpotlight />
        </section>

        <section className="mt-9" aria-labelledby="recordes-titulo">
          <SectionLabel className="mb-3">Recordes gerais</SectionLabel>
          {hydrated ? (
            <RecordsCard matches={ended} />
          ) : (
            <div className="h-48 animate-pulse rounded-[28px] bg-card shadow-card" />
          )}
        </section>

        <section className="mt-9">
          <SectionLabel className="mb-3">Partidas anteriores</SectionLabel>
          {!hydrated ? (
            <div className="h-40 animate-pulse rounded-[28px] bg-card shadow-card" />
          ) : ended.length === 0 ? (
            <div className="rounded-[28px] bg-card shadow-card">
              <EmptyState
                icon={<CalendarDays className="size-6" strokeWidth={1.9} />}
                title="Nenhuma partida encerrada"
                description="O histórico aparece aqui depois que você encerrar a primeira partida."
              />
            </div>
          ) : (
            <div className="overflow-hidden rounded-[28px] bg-card shadow-card">
              <ul className="divide-y divide-border">
                {ended.slice(0, 5).map((match) => (
                  <RecentMatchRow key={match.id} match={match} />
                ))}
              </ul>
              {ended.length > 5 ? (
                <Link
                  href="/historico"
                  className="flex h-13 items-center justify-center gap-1.5 border-t border-border text-[13.5px] font-bold text-brand transition hover:bg-sky/60"
                >
                  Ver todas as partidas
                  <ChevronRight className="size-4" aria-hidden="true" />
                </Link>
              ) : null}
            </div>
          )}
        </section>
      </div>

      <ConfirmDialog
        open={confirmNew}
        title="Começar outra partida?"
        description={
          ongoingPelada
            ? 'O jogo em andamento será descartado e não entra na tabela da pelada nem no histórico.'
            : 'A partida em andamento será descartada e não vai para o histórico.'
        }
        confirmLabel="Descartar e começar"
        cancelLabel="Voltar"
        destructive
        onClose={() => setConfirmNew(false)}
        onConfirm={() => {
          setConfirmNew(false)
          startSetup()
          router.push('/nova')
        }}
      />
    </main>
  )
}
