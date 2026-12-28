/**
 * Login de admin local, sem backend.
 *
 * A senha nunca é guardada em texto puro: fica só um hash SHA-256 com salt
 * aleatório no localStorage deste aparelho. É uma proteção de conveniência
 * para evitar cadastro/edição por engano ou por quem pega o celular — não é
 * segurança de verdade contra quem tem acesso ao aparelho ou aos dados do
 * navegador (essa pessoa pode apagar ou editar o localStorage).
 */

export interface AdminRecord {
  salt: string
  hash: string
  createdAt: number
}

export interface AdminSession {
  expiresAt: number
}

/** A sessão de admin dura 7 dias neste aparelho; depois pede a senha de novo. */
export const ADMIN_SESSION_MS = 7 * 24 * 60 * 60 * 1000

export const ADMIN_MIN_PASSWORD = 6

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('')
}

function randomSalt(): string {
  const bytes = new Uint8Array(16)
  crypto.getRandomValues(bytes)
  return toHex(bytes)
}

async function hashPassword(password: string, salt: string): Promise<string> {
  if (!crypto?.subtle) {
    throw new Error('Este navegador não oferece criptografia segura (Web Crypto) para guardar a senha.')
  }
  const data = new TextEncoder().encode(`${salt}:${password}`)
  const digest = await crypto.subtle.digest('SHA-256', data)
  return toHex(new Uint8Array(digest))
}

/** Cria o registro do admin (salt + hash). A senha em si não é guardada. */
export async function createAdminRecord(password: string): Promise<AdminRecord> {
  const salt = randomSalt()
  return { salt, hash: await hashPassword(password, salt), createdAt: Date.now() }
}

export async function verifyAdminPassword(record: AdminRecord, password: string): Promise<boolean> {
  const hash = await hashPassword(password, record.salt)
  // Comparação simples: o hash já está no aparelho, não há canal para vazar tempo de resposta.
  return hash === record.hash
}

export function newAdminSession(now: number = Date.now()): AdminSession {
  return { expiresAt: now + ADMIN_SESSION_MS }
}

export function isSessionValid(session: AdminSession | null, now: number = Date.now()): boolean {
  return session != null && session.expiresAt > now
}
