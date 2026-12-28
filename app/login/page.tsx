import type { Metadata } from 'next'
import { LoginView } from '@/components/auth/login-view'

export const metadata: Metadata = {
  title: 'Login',
  description: 'Entre com a sua conta para ver suas estatísticas da pelada e confirmar presença.',
}

export default function LoginPage() {
  return <LoginView />
}
