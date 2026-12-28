import type { Metadata } from 'next'
import { PeladaCreateView } from '@/components/pelada/pelada-create-view'

export const metadata: Metadata = {
  title: 'Nova pelada',
  description: 'Escolha quantos times entram em campo, convoque os jogadores e sorteie os times da pelada.',
}

export default function NovaPeladaPage() {
  return <PeladaCreateView />
}
