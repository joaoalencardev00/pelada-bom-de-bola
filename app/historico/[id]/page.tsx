import type { Metadata } from 'next'
import { MatchDetailView } from '@/components/history/match-detail-view'

export const metadata: Metadata = {
  title: 'Detalhes da partida',
  description: 'Times, gols, assistências e destaques de uma partida encerrada.',
}

export default async function HistoricoDetalhePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return <MatchDetailView matchId={id} />
}
