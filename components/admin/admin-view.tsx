'use client'

import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import { useState, type FormEvent } from 'react'
import { Check, Clock3, Eye, EyeOff, Lock, LogOut, ShieldCheck, TriangleAlert, UserRound, UsersRound, X } from 'lucide-react'
import { PageHeader } from '@/components/ui/page-header'
import { PageLoading } from '@/components/ui/page-loading'
import { FIELD_CLASS } from '@/components/roster/player-form-sheet'
import { formatShortDate } from '@/lib/format'
import { ADMIN_MIN_PASSWORD } from '@/lib/admin'
import { MAX_ADMINS, useStats } from '@/lib/store'
import { cn } from '@/lib/utils'

function safeReturn(raw: string | null): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//')) return '/elenco'
  return raw
}

export function AdminView() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const voltar = safeReturn(searchParams.get('voltar'))
  const {
    hydrated,
    adminConfigured,
    isAdmin,
    adminSessionExpiresAt,
    createAdminPassword,
    loginAdmin,
    changeAdminPassword,
    logoutAdmin,
    serverMode,
    syncStatus,
    adminEmail,
    signUpAdmin,
    signInAdmin,
    resetAdminPassword,
    changeServerAdminPassword,
    serverAdminStatus,
    adminRequests,
    adminBootstrapAvailable,
    refreshAdminRequests,
    requestAdmin,
    activateFirstAdmin,
    decideAdminRequest,
  } = useStats()

  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [current, setCurrent] = useState('')
  const [email, setEmail] = useState('')
  const [serverModeForm, setServerModeForm] = useState<'entrar' | 'pedir' | 'recuperar'>('entrar')
  const [notice, setNotice] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [changed, setChanged] = useState(false)

  if (!hydrated) return <PageLoading />

  async function handleServerAuth(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    setNotice('')
    if (serverModeForm === 'recuperar') {
      const problem = await resetAdminPassword(email)
      if (problem) setError(problem)
      else setNotice('Se esse e-mail tiver conta de admin, o link de recuperação foi enviado. Confira a caixa de entrada e o spam.')
      setBusy(false)
      return
    }
    if (serverModeForm === 'pedir' && password !== confirm) {
      setError('As duas senhas não são iguais. Confira e tente de novo.')
      setBusy(false)
      return
    }
    const problem =
      serverModeForm === 'pedir' ? await signUpAdmin(email, password) : await signInAdmin(email, password)
    if (problem) {
      // Conta criada aguardando confirmação por e-mail vem como aviso, não erro.
      if (problem.startsWith('Conta criada')) setNotice(problem)
      else setError(problem)
      setBusy(false)
      return
    }
    const status = await refreshAdminRequests()
    setBusy(false)
    if (status === 'approved' || status === 'legacy') {
      router.push(voltar)
      return
    }
    setNotice(
      status === 'pending'
        ? 'Pedido enviado! Você ainda não é admin: o organizador precisa aprovar aqui nesta tela. Enquanto isso, você já pode ver as estatísticas e confirmar presença.'
        : 'Você entrou com a sua conta. Para virar admin, toque em “Pedir para ser admin” aqui embaixo.',
    )
  }

  async function handleServerChangePassword(event: FormEvent) {
    event.preventDefault()
    if (password.length < ADMIN_MIN_PASSWORD) {
      setError(`A nova senha precisa ter pelo menos ${ADMIN_MIN_PASSWORD} caracteres.`)
      return
    }
    if (password !== confirm) {
      setError('As duas senhas novas não são iguais. Confira e tente de novo.')
      return
    }
    setBusy(true)
    setError('')
    const problem = await changeServerAdminPassword(password)
    if (problem) {
      setError(problem)
    } else {
      setPassword('')
      setConfirm('')
      setChanged(true)
    }
    setBusy(false)
  }

  async function handleCreate(event: FormEvent) {
    event.preventDefault()
    if (password.length < ADMIN_MIN_PASSWORD) {
      setError(`A senha precisa ter pelo menos ${ADMIN_MIN_PASSWORD} caracteres.`)
      return
    }
    if (password !== confirm) {
      setError('As duas senhas não são iguais. Confira e tente de novo.')
      return
    }
    setBusy(true)
    setError('')
    try {
      await createAdminPassword(password)
      router.push(voltar)
    } catch {
      setError('Não foi possível guardar a senha neste navegador. Tente de novo.')
      setBusy(false)
    }
  }

  async function handleLogin(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const ok = await loginAdmin(password)
      if (ok) {
        router.push(voltar)
        return
      }
      setError('Senha incorreta. Confira e tente de novo.')
    } catch {
      setError('Não foi possível conferir a senha neste navegador. Tente de novo.')
    }
    setBusy(false)
  }

  async function handleChange(event: FormEvent) {
    event.preventDefault()
    if (password.length < ADMIN_MIN_PASSWORD) {
      setError(`A nova senha precisa ter pelo menos ${ADMIN_MIN_PASSWORD} caracteres.`)
      return
    }
    if (password !== confirm) {
      setError('As duas senhas novas não são iguais. Confira e tente de novo.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const ok = await changeAdminPassword(current, password)
      if (ok) {
        setCurrent('')
        setPassword('')
        setConfirm('')
        setChanged(true)
      } else {
        setError('A senha atual está incorreta.')
      }
    } catch {
      setError('Não foi possível trocar a senha neste navegador. Tente de novo.')
    }
    setBusy(false)
  }

  const pendingRequests = adminRequests.filter((request) => request.status === 'pending')
  const approvedAdmins = adminRequests.filter((request) => request.status === 'approved')
  const rejectedRequests = adminRequests.filter((request) => request.status === 'rejected')
  const adminLimitReached = approvedAdmins.length >= MAX_ADMINS

  async function runAdminAction(action: () => Promise<string | null>, success: string) {
    setBusy(true)
    setError('')
    setNotice('')
    const problem = await action()
    if (problem) setError(problem)
    else setNotice(success)
    setBusy(false)
  }

  const requestsSection = serverMode && isAdmin && serverAdminStatus === 'approved' ? (
    <section aria-label="Pedidos para ser admin" className="mt-7">
      <h3 className="text-[15px] font-extrabold text-navy">Admins e pedidos</h3>
      <p className="mt-1 text-[12.5px] leading-relaxed text-subtle">
        {approvedAdmins.length} de {MAX_ADMINS} admins aprovados
        {approvedAdmins.length > 0 ? `: ${approvedAdmins.map((admin) => admin.email).join(', ')}` : ''}.
        {adminLimitReached ? ' Limite atingido: para aprovar outro, recuse um admin atual primeiro.' : ''}
      </p>
      {pendingRequests.length === 0 ? (
        <p className="mt-3 rounded-2xl bg-sky/60 px-4 py-3 text-[13px] font-semibold text-navy">
          Nenhum pedido pendente. Quando um amigo pedir para ser admin, ele aparece aqui para você aprovar.
        </p>
      ) : (
        <ul className="mt-3 space-y-2.5">
          {pendingRequests.map((request) => (
            <li key={request.userId} className="rounded-2xl bg-sky/50 p-3.5 ring-1 ring-brand/15">
              <p className="flex items-center gap-2 text-[14px] font-extrabold text-navy">
                <Clock3 className="size-4 shrink-0 text-brand" aria-hidden="true" />
                <span className="min-w-0 truncate">{request.email}</span>
              </p>
              <p className="mt-0.5 text-[12px] font-semibold text-subtle">Pediu para ser admin e aguarda aprovação.</p>
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  disabled={busy || adminLimitReached}
                  onClick={() => runAdminAction(() => decideAdminRequest(request.userId, true), `${request.email} agora é admin.`)}
                  className="gradient-primary flex min-h-12 flex-1 items-center justify-center gap-1.5 rounded-xl text-[13.5px] font-bold text-white transition hover:brightness-110 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-40"
                >
                  <Check className="size-4" strokeWidth={3} aria-hidden="true" />
                  Aprovar
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => runAdminAction(() => decideAdminRequest(request.userId, false), `Pedido de ${request.email} recusado.`)}
                  className="flex min-h-12 flex-1 items-center justify-center gap-1.5 rounded-xl bg-card text-[13.5px] font-bold text-destructive ring-1 ring-border transition hover:bg-destructive/10 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-40"
                >
                  <X className="size-4" strokeWidth={3} aria-hidden="true" />
                  Recusar
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {rejectedRequests.length > 0 ? (
        <ul className="mt-3 space-y-2">
          {rejectedRequests.map((request) => (
            <li key={request.userId} className="flex items-center gap-2 rounded-2xl bg-muted/60 px-3.5 py-2.5">
              <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-subtle">
                {request.email} · recusado
              </span>
              <button
                type="button"
                disabled={busy || adminLimitReached}
                onClick={() => runAdminAction(() => decideAdminRequest(request.userId, true), `${request.email} agora é admin.`)}
                className="min-h-11 shrink-0 rounded-xl bg-card px-3 text-[12.5px] font-bold text-brand ring-1 ring-border transition hover:bg-sky active:scale-95 disabled:pointer-events-none disabled:opacity-40"
              >
                Aprovar mesmo assim
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {notice ? (
        <p role="status" className="mt-3 text-[13px] font-semibold text-brand">{notice}</p>
      ) : null}
      {error ? (
        <p role="alert" className="mt-3 text-[13px] font-semibold text-destructive">{error}</p>
      ) : null}
    </section>
  ) : null

  const passwordField = (
    id: string,
    label: string,
    value: string,
    onChange: (value: string) => void,
    autoComplete: string,
    placeholder: string,
  ) => (
    <div>
      <label
        htmlFor={id}
        className="mb-1.5 block text-[11.5px] font-bold uppercase tracking-[0.14em] text-subtle"
      >
        {label}
      </label>
      <div className="relative">
        <input
          id={id}
          type={showPassword ? 'text' : 'password'}
          value={value}
          onChange={(event) => {
            onChange(event.target.value)
            if (error) setError('')
          }}
          autoComplete={autoComplete}
          placeholder={placeholder}
          className={cn(FIELD_CLASS, 'pr-12')}
        />
        <button
          type="button"
          onClick={() => setShowPassword((value) => !value)}
          aria-label={showPassword ? 'Esconder senha' : 'Mostrar senha'}
          className="absolute right-1.5 top-1/2 grid size-10 -translate-y-1/2 place-items-center rounded-full text-subtle transition hover:bg-sky hover:text-brand"
        >
          {showPassword ? <EyeOff className="size-5" aria-hidden="true" /> : <Eye className="size-5" aria-hidden="true" />}
        </button>
      </div>
    </div>
  )

  return (
    <main className="min-h-dvh pb-16">
      <div className="mx-auto w-full max-w-[720px] px-5">
        <PageHeader
          title="Admin"
          subtitle="Quem cadastra jogadores e mexe nas estrelas"
          backHref="/"
          backLabel="Voltar ao início"
        />

        <section className="gradient-hero relative overflow-hidden rounded-[28px] p-6 text-white shadow-soft">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-16 -top-24 size-60 rounded-full border border-white/10"
          />
          <div className="relative flex items-start gap-4">
            <span className="grid size-13 shrink-0 place-items-center rounded-full bg-white/12 ring-1 ring-white/25">
              {isAdmin ? (
                <ShieldCheck className="size-6" aria-hidden="true" />
              ) : (
                <Lock className="size-6" aria-hidden="true" />
              )}
            </span>
            <div className="min-w-0">
              <h2 className="text-[20px] font-extrabold leading-tight">
                {isAdmin
                  ? 'Você está conectado como admin'
                  : serverMode && adminEmail
                    ? serverAdminStatus === 'pending'
                      ? 'Pedido de admin aguardando aprovação'
                      : serverAdminStatus === 'rejected'
                        ? 'Pedido de admin recusado'
                        : 'Você entrou com a sua conta'
                    : serverMode
                      ? 'Admin: entrar ou pedir para ser'
                      : adminConfigured
                        ? 'Entre como admin para cadastrar'
                        : 'Crie a senha de admin'}
              </h2>
              <p className="mt-1.5 text-[13.5px] leading-relaxed text-[#C7DBFA]">
                {isAdmin
                  ? serverMode
                    ? `Conectado como ${adminEmail ?? 'admin'}. Pode cadastrar, editar e excluir jogadores e trocar as estrelas; tudo sincroniza entre aparelhos.`
                    : `Pode cadastrar, editar e excluir jogadores e trocar as estrelas.${
                        adminSessionExpiresAt
                          ? ` A sessão neste aparelho vale até ${formatShortDate(adminSessionExpiresAt)}.`
                          : ''
                      }`
                  : serverMode && adminEmail
                    ? `Conectado como ${adminEmail}. Conta normal vê as estatísticas e confirma a própria presença; cadastrar jogadores, trocar estrelas e marcar ausência é só para admin aprovado pelo organizador (no máximo ${MAX_ADMINS} admins).`
                    : serverMode
                      ? `Só admin aprovado cadastra, edita e exclui jogadores, troca as estrelas e marca ausência. São no máximo ${MAX_ADMINS} admins. Todo o resto continua aberto: visitante vê tudo e confirma presença pelo link, e conta normal logada vê as estatísticas.`
                    : 'Só o admin cadastra, edita e exclui jogadores e troca as estrelas. Todo o resto do app continua aberto para todo mundo ver e usar.'}
              </p>
            </div>
          </div>
        </section>

        {serverMode && isAdmin ? (
          <div className="mt-4 rounded-[28px] bg-card p-5 shadow-card sm:p-6">
            <Link
              href="/elenco"
              className="gradient-primary flex h-14 w-full items-center justify-center gap-2 rounded-2xl text-[15.5px] font-bold text-white shadow-soft transition hover:brightness-110 active:scale-[0.99]"
            >
              <UsersRound className="size-5" aria-hidden="true" />
              Ir para o elenco e cadastrar
            </Link>
            <p className="mt-3 text-center text-[12.5px] font-semibold text-subtle" role="status">
              {syncStatus === 'synced'
                ? 'Dados sincronizados com o servidor.'
                : syncStatus === 'syncing'
                  ? 'Sincronizando com o servidor…'
                  : syncStatus === 'pending'
                    ? 'Há alterações deste aparelho esperando para subir.'
                    : 'Servidor inacessível agora; o app segue local e sincroniza depois.'}
            </p>

            {requestsSection}

            <form onSubmit={handleServerChangePassword} className="mt-7" noValidate>
              <h3 className="text-[15px] font-extrabold text-navy">Trocar a senha</h3>
              <div className="mt-3 space-y-4">
                {passwordField('admin-server-new', 'Nova senha', password, setPassword, 'new-password', `Mínimo de ${ADMIN_MIN_PASSWORD} caracteres`)}
                {passwordField('admin-server-new-confirm', 'Repita a nova senha', confirm, setConfirm, 'new-password', 'A mesma senha de novo')}
              </div>
              {error ? (
                <p role="alert" className="mt-3 text-[13px] font-semibold text-destructive">
                  {error}
                </p>
              ) : null}
              {changed ? (
                <p role="status" className="mt-3 text-[13px] font-semibold text-brand">
                  Senha trocada no servidor. Vale para todos os aparelhos.
                </p>
              ) : null}
              <button
                type="submit"
                disabled={busy || !password || !confirm}
                className="mt-4 h-13 w-full rounded-2xl bg-card text-[15px] font-bold text-navy shadow-card ring-1 ring-border transition hover:bg-sky active:scale-[0.99] disabled:pointer-events-none disabled:opacity-40"
              >
                {busy ? 'Trocando…' : 'Trocar senha'}
              </button>
            </form>

            <button
              type="button"
              onClick={logoutAdmin}
              className="mt-5 flex h-12 w-full items-center justify-center gap-2 rounded-2xl text-[14px] font-bold text-subtle transition hover:bg-destructive/10 hover:text-destructive active:scale-[0.99]"
            >
              <LogOut className="size-[18px]" aria-hidden="true" />
              Sair do admin neste aparelho
            </button>
          </div>
        ) : serverMode && adminEmail ? (
          <div className="mt-4 rounded-[28px] bg-card p-5 shadow-card sm:p-6">
            {adminBootstrapAvailable ? (
              <div className="rounded-2xl bg-sky/70 p-4">
                <p className="text-[14px] font-extrabold text-navy">Ativar o primeiro admin</p>
                <p className="mt-1 text-[12.5px] leading-relaxed text-subtle">
                  Ainda não há nenhum admin aprovado neste servidor. Se você é o organizador, ative o seu
                  admin agora. Depois disso, ninguém mais se aprova sozinho: novos admins só com a sua aprovação.
                </p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => runAdminAction(activateFirstAdmin, 'Admin ativado! Agora você cadastra jogadores e aprova pedidos.')}
                  className="gradient-primary mt-3 flex min-h-13 w-full items-center justify-center gap-2 rounded-2xl text-[14.5px] font-bold text-white shadow-soft transition hover:brightness-110 active:scale-[0.99] disabled:pointer-events-none disabled:opacity-40"
                >
                  <ShieldCheck className="size-5" aria-hidden="true" />
                  Ativar meu admin
                </button>
              </div>
            ) : null}

            {serverAdminStatus === 'pending' ? (
              <p className="mt-1 flex items-start gap-2 rounded-2xl bg-sky/60 px-4 py-3 text-[13.5px] font-semibold leading-relaxed text-navy">
                <Clock3 className="mt-0.5 size-5 shrink-0 text-brand" aria-hidden="true" />
                Seu pedido para ser admin está aguardando o organizador aprovar. Até lá, sua conta é normal:
                vê as estatísticas e confirma a própria presença, sem cadastrar ninguém.
              </p>
            ) : serverAdminStatus === 'rejected' ? (
              <>
                <p className="mt-1 rounded-2xl bg-muted/70 px-4 py-3 text-[13.5px] font-semibold leading-relaxed text-navy">
                  Seu pedido para ser admin foi recusado. Sua conta continua normal, para ver as estatísticas.
                </p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => runAdminAction(requestAdmin, 'Pedido reenviado! Aguarde a aprovação do organizador.')}
                  className="gradient-primary mt-3 flex min-h-13 w-full items-center justify-center gap-2 rounded-2xl text-[14.5px] font-bold text-white shadow-soft transition hover:brightness-110 active:scale-[0.99] disabled:pointer-events-none disabled:opacity-40"
                >
                  Pedir de novo
                </button>
              </>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => runAdminAction(requestAdmin, 'Pedido enviado! O organizador precisa aprovar aqui nesta tela.')}
                className="gradient-primary mt-1 flex min-h-13 w-full items-center justify-center gap-2 rounded-2xl text-[14.5px] font-bold text-white shadow-soft transition hover:brightness-110 active:scale-[0.99] disabled:pointer-events-none disabled:opacity-40"
              >
                <ShieldCheck className="size-5" aria-hidden="true" />
                Pedir para ser admin
              </button>
            )}

            {notice ? (
              <p role="status" className="mt-3 text-[13px] font-semibold text-brand">{notice}</p>
            ) : null}
            {error ? (
              <p role="alert" className="mt-3 text-[13px] font-semibold text-destructive">{error}</p>
            ) : null}

            <Link
              href="/login"
              className="mt-4 flex h-13 w-full items-center justify-center gap-2 rounded-2xl bg-card text-[14.5px] font-bold text-navy shadow-card ring-1 ring-border transition hover:bg-sky active:scale-[0.99]"
            >
              <UserRound className="size-[18px] text-brand" aria-hidden="true" />
              Ver minhas estatísticas
            </Link>
            <button
              type="button"
              onClick={logoutAdmin}
              className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-2xl text-[14px] font-bold text-subtle transition hover:bg-destructive/10 hover:text-destructive active:scale-[0.99]"
            >
              <LogOut className="size-[18px]" aria-hidden="true" />
              Sair da conta neste aparelho
            </button>
          </div>
        ) : serverMode ? (
          <form onSubmit={handleServerAuth} className="mt-4 rounded-[28px] bg-card p-5 shadow-card sm:p-6" noValidate>
            <div className="space-y-4">
              <div>
                <label
                  htmlFor="admin-email"
                  className="mb-1.5 block text-[11.5px] font-bold uppercase tracking-[0.14em] text-subtle"
                >
                  E-mail do admin
                </label>
                <input
                  id="admin-email"
                  type="email"
                  value={email}
                  onChange={(event) => {
                    setEmail(event.target.value)
                    if (error) setError('')
                  }}
                  autoComplete="email"
                  placeholder="voce@email.com"
                  className={FIELD_CLASS}
                />
              </div>
              {serverModeForm !== 'recuperar'
                ? passwordField(
                    'admin-server-password',
                    'Senha',
                    password,
                    setPassword,
                    serverModeForm === 'pedir' ? 'new-password' : 'current-password',
                    serverModeForm === 'pedir' ? `Mínimo de ${ADMIN_MIN_PASSWORD} caracteres` : 'Digite a senha',
                  )
                : null}
              {serverModeForm === 'pedir'
                ? passwordField('admin-server-confirm', 'Repita a senha', confirm, setConfirm, 'new-password', 'A mesma senha de novo')
                : null}
            </div>
            {error ? (
              <p role="alert" className="mt-3 text-[13px] font-semibold text-destructive">
                {error}
              </p>
            ) : null}
            {notice ? (
              <p role="status" className="mt-3 text-[13px] font-semibold text-brand">
                {notice}
              </p>
            ) : null}
            <button
              type="submit"
              disabled={busy || !email || (serverModeForm !== 'recuperar' && !password)}
              className="gradient-primary mt-5 h-14 w-full rounded-2xl text-[15.5px] font-bold text-white shadow-soft transition hover:brightness-110 active:scale-[0.99] disabled:pointer-events-none disabled:opacity-40"
            >
              {busy
                ? 'Aguarde…'
                : serverModeForm === 'pedir'
                  ? 'Criar conta e pedir para ser admin'
                  : serverModeForm === 'recuperar'
                    ? 'Enviar link de recuperação'
                    : 'Entrar'}
            </button>
            <div className="mt-4 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[13px] font-bold text-brand">
              {serverModeForm !== 'entrar' ? (
                <button type="button" onClick={() => { setServerModeForm('entrar'); setError(''); setNotice('') }} className="py-1">
                  Já tenho conta, entrar
                </button>
              ) : null}
              {serverModeForm !== 'pedir' ? (
                <button type="button" onClick={() => { setServerModeForm('pedir'); setError(''); setNotice('') }} className="py-1">
                  Pedir para ser admin
                </button>
              ) : null}
              {serverModeForm !== 'recuperar' ? (
                <button type="button" onClick={() => { setServerModeForm('recuperar'); setError(''); setNotice('') }} className="py-1">
                  Esqueci a senha
                </button>
              ) : null}
            </div>
            <p className="mt-4 text-[12.5px] leading-relaxed text-subtle">
              Pedir para ser admin cria a sua conta e manda o pedido para o organizador aprovar aqui nesta
              tela; sem aprovação, a conta é normal e não cadastra ninguém. São no máximo {MAX_ADMINS} admins.
              Só quer ver as estatísticas? Use a aba{' '}
              <Link href="/login" className="font-bold text-brand underline-offset-4 hover:underline">
                Login
              </Link>
              , sem pedir admin.
            </p>
          </form>
        ) : isAdmin ? (
          <div className="mt-4 rounded-[28px] bg-card p-5 shadow-card sm:p-6">
            <Link
              href="/elenco"
              className="gradient-primary flex h-14 w-full items-center justify-center gap-2 rounded-2xl text-[15.5px] font-bold text-white shadow-soft transition hover:brightness-110 active:scale-[0.99]"
            >
              <UsersRound className="size-5" aria-hidden="true" />
              Ir para o elenco e cadastrar
            </Link>

            <form onSubmit={handleChange} className="mt-7" noValidate>
              <h3 className="text-[15px] font-extrabold text-navy">Trocar a senha</h3>
              <div className="mt-3 space-y-4">
                {passwordField('admin-current', 'Senha atual', current, setCurrent, 'current-password', 'Sua senha de hoje')}
                {passwordField('admin-new', 'Nova senha', password, setPassword, 'new-password', `Mínimo de ${ADMIN_MIN_PASSWORD} caracteres`)}
                {passwordField('admin-new-confirm', 'Repita a nova senha', confirm, setConfirm, 'new-password', 'A mesma senha de novo')}
              </div>
              {error ? (
                <p role="alert" className="mt-3 text-[13px] font-semibold text-destructive">
                  {error}
                </p>
              ) : null}
              {changed ? (
                <p role="status" className="mt-3 text-[13px] font-semibold text-brand">
                  Senha trocada. Guarde bem a nova: ela não tem recuperação.
                </p>
              ) : null}
              <button
                type="submit"
                disabled={busy || !current || !password || !confirm}
                className="mt-4 h-13 w-full rounded-2xl bg-card text-[15px] font-bold text-navy shadow-card ring-1 ring-border transition hover:bg-sky active:scale-[0.99] disabled:pointer-events-none disabled:opacity-40"
              >
                {busy ? 'Trocando…' : 'Trocar senha'}
              </button>
            </form>

            <button
              type="button"
              onClick={logoutAdmin}
              className="mt-5 flex h-12 w-full items-center justify-center gap-2 rounded-2xl text-[14px] font-bold text-subtle transition hover:bg-destructive/10 hover:text-destructive active:scale-[0.99]"
            >
              <LogOut className="size-[18px]" aria-hidden="true" />
              Sair do admin neste aparelho
            </button>
          </div>
        ) : adminConfigured ? (
          <form onSubmit={handleLogin} className="mt-4 rounded-[28px] bg-card p-5 shadow-card sm:p-6" noValidate>
            {passwordField('admin-password', 'Senha de admin', password, setPassword, 'current-password', 'Digite a senha')}
            {error ? (
              <p role="alert" className="mt-3 text-[13px] font-semibold text-destructive">
                {error}
              </p>
            ) : null}
            <button
              type="submit"
              disabled={busy || !password}
              className="gradient-primary mt-5 h-14 w-full rounded-2xl text-[15.5px] font-bold text-white shadow-soft transition hover:brightness-110 active:scale-[0.99] disabled:pointer-events-none disabled:opacity-40"
            >
              {busy ? 'Entrando…' : 'Entrar como admin'}
            </button>
            <p className="mt-4 text-[12.5px] leading-relaxed text-subtle">
              Esqueceu a senha? Como não há servidor, não existe recuperação: a única saída é apagar os dados
              deste site no navegador, o que apaga também elenco, partidas e histórico deste aparelho.
            </p>
          </form>
        ) : (
          <form onSubmit={handleCreate} className="mt-4 rounded-[28px] bg-card p-5 shadow-card sm:p-6" noValidate>
            <div className="space-y-4">
              {passwordField('admin-create', 'Nova senha de admin', password, setPassword, 'new-password', `Mínimo de ${ADMIN_MIN_PASSWORD} caracteres`)}
              {passwordField('admin-create-confirm', 'Repita a senha', confirm, setConfirm, 'new-password', 'A mesma senha de novo')}
            </div>
            {error ? (
              <p role="alert" className="mt-3 text-[13px] font-semibold text-destructive">
                {error}
              </p>
            ) : null}
            <div className="mt-4 flex gap-2.5 rounded-2xl bg-sky/70 p-4">
              <TriangleAlert className="mt-0.5 size-5 shrink-0 text-brand" aria-hidden="true" />
              <p className="text-[12.5px] leading-relaxed text-navy">
                Guarde bem essa senha: <strong>ela não tem recuperação</strong>, porque não há servidor nem
                e-mail de redefinição. Quem esquecer só volta a cadastrar apagando os dados do site neste
                aparelho, junto com elenco e histórico.
              </p>
            </div>
            <button
              type="submit"
              disabled={busy || !password || !confirm}
              className="gradient-primary mt-5 h-14 w-full rounded-2xl text-[15.5px] font-bold text-white shadow-soft transition hover:brightness-110 active:scale-[0.99] disabled:pointer-events-none disabled:opacity-40"
            >
              {busy ? 'Criando…' : 'Criar senha e entrar'}
            </button>
          </form>
        )}

        <p className="mt-4 px-1 text-[12.5px] leading-relaxed text-subtle">
          {serverMode
            ? 'Com o servidor ligado, elenco, partidas, peladas e presença sincronizam entre aparelhos. A leitura é pública para a galera ver; escrever no elenco, nas partidas, nas estrelas e nas ausências é só para admin aprovado. Conta normal e pedido pendente não escrevem nada disso.'
            : 'Proteção local deste aparelho: a senha fica guardada só como código embaralhado (hash) no navegador, nunca em texto puro, e a sessão dura 7 dias. Como não há servidor, isso evita cadastro e edição por engano ou por quem pega o celular, mas não é segurança de verdade contra quem tem acesso ao aparelho ou aos dados do navegador.'}
        </p>
      </div>
    </main>
  )
}
