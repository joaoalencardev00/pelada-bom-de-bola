'use client'

import Link from 'next/link'
import { Volleyball } from 'lucide-react'
import { EmptyState } from '@/components/ui/empty-state'
import { PageHeader } from '@/components/ui/page-header'
import { PageLoading } from '@/components/ui/page-loading'
import { useStats } from '@/lib/store'
import { LiveStep } from './live-step'
import { SelectStep } from './select-step'
import { TeamsStep } from './teams-step'

export function NewMatchFlow() {
  const { hydrated, ongoing } = useStats()

  if (!hydrated) return <PageLoading />

  if (!ongoing) {
    return (
      <main className="min-h-dvh">
        <div className="mx-auto w-full max-w-[720px] px-5">
          <PageHeader title="Nova partida" backHref="/" backLabel="Voltar ao início" />
          <div className="mt-4 rounded-[28px] bg-card shadow-card">
            <EmptyState
              icon={<Volleyball className="size-6" strokeWidth={1.9} />}
              title="Nenhuma partida em andamento"
              description="Comece uma nova pela tela inicial e monte os times em poucos toques."
            >
              <Link
                href="/"
                className="gradient-primary flex h-13 items-center justify-center rounded-2xl text-[15px] font-bold text-white shadow-card transition hover:brightness-110"
              >
                Voltar ao início
              </Link>
            </EmptyState>
          </div>
        </div>
      </main>
    )
  }

  return (
    <main className="min-h-dvh">
      <div className="mx-auto w-full max-w-[720px] px-5">
        {ongoing.phase === 'live' ? (
          <LiveStep />
        ) : ongoing.setupStep === 'teams' ? (
          <TeamsStep />
        ) : (
          <SelectStep />
        )}
      </div>
    </main>
  )
}
