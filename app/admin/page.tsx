import type { Metadata } from 'next'
import { Suspense } from 'react'
import { AdminView } from '@/components/admin/admin-view'
import { PageLoading } from '@/components/ui/page-loading'

export const metadata: Metadata = {
  title: 'Admin',
  description: 'Entre como admin para cadastrar jogadores e trocar as estrelas.',
}

export default function AdminPage() {
  return (
    <Suspense fallback={<PageLoading />}>
      <AdminView />
    </Suspense>
  )
}
