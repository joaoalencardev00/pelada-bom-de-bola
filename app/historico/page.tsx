import type { Metadata } from 'next'
import { HistoryView } from '@/components/history/history-view'

export const metadata: Metadata = {
  title: 'Histórico',
  description: 'Todas as partidas encerradas, com placares, gols e o ranking geral de artilharia e assistências.',
}

export default function HistoricoPage() {
  return <HistoryView />
}
