import type { Metadata } from 'next'
import { MatchSummaryView } from '@/components/match/match-summary-view'

export const metadata: Metadata = {
  title: 'Destaques do dia',
  description: 'Artilheiro, garçom, melhor time e placar final da partida.',
}

export default async function ResumoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return <MatchSummaryView matchId={id} />
}
