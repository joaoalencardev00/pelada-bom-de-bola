import type { Metadata } from 'next'
import { NewMatchFlow } from '@/components/match/new-match-flow'

export const metadata: Metadata = {
  title: 'Nova partida',
  description: 'Escolha os presentes, monte os times e registre os gols ao vivo.',
}

export default function NovaPage() {
  return <NewMatchFlow />
}
