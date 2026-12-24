'use client'

import { endSession, saveSession, storedSession, updateSession } from './session'
import type {
  ChatMessage,
  LobbySnapshot,
  RankingEntry,
  RatingChange,
  SessionUser,
  ShipPlacement,
  ShotResult,
  TableSnapshot,
} from './types'

const TIMEOUT_MS = 15_000
const NO_CONNECTION = 'No hay conexión con el servidor. Revisa tu internet e inténtalo de nuevo.'

const configuredApiBase = process.env.NEXT_PUBLIC_API_BASE?.trim()

function getApiBase() {
  if (configuredApiBase) return configuredApiBase.replace(/\/$/, '')
  if (typeof window !== 'undefined') {
    const { hostname, protocol } = window.location
    if (protocol === 'https:' || hostname !== 'localhost') return ''
  }
  return 'http://localhost:8080'
}

export function realtimeUrl(path = '/ws') {
  const base = getApiBase()
  if (!base) {
    if (typeof window === 'undefined') return path
    return new URL(path, window.location.origin).toString()
  }

  const url = new URL(path, base)
  if (typeof window !== 'undefined' && window.location.protocol === 'https:' && url.protocol === 'http:') {
    url.protocol = 'https:'
  }
  return url.toString()
}

/** Its message can be shown as it is. The status is 0 when the server could not be reached. */
export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message)
  }
}

export function errorText(error: unknown) {
  return error instanceof ApiError ? error.message : 'No se pudo completar la acción. Inténtalo de nuevo.'
}

/** Goes with the stored session unless another token is given; null is for nobody. */
async function request<T>(
  path: string,
  init: RequestInit = {},
  token: string | null = storedSession()?.token ?? null,
): Promise<T> {
  const headers = new Headers(init.headers)
  headers.set('Content-Type', 'application/json')
  if (token) headers.set('X-Session-Token', token)

  let res: Response
  try {
    res = await fetch(getApiBase() + path, {
      signal: AbortSignal.timeout(TIMEOUT_MS),
      ...init,
      headers,
      credentials: 'include',
    })
  } catch {
    throw new ApiError(NO_CONNECTION, 0)
  }
  if (!res.ok) {
    if (res.status === 401 && token) endSession(token, 'Tu sesión terminó. Entra otra vez para seguir jugando.')
    const body = await res.json().catch(() => null) as { message?: string } | null
    throw new ApiError(body?.message || 'El servidor no respondió bien. Inténtalo de nuevo en un momento.', res.status)
  }
  if (res.status === 204) return undefined as T
  try {
    return await res.json() as T
  } catch {
    throw new ApiError(NO_CONNECTION, 0)
  }
}

async function enter(path: string, body: Record<string, unknown>) {
  const session = await request<SessionUser>(path, { method: 'POST', body: JSON.stringify(body) }, null)
  saveSession(session)
  return session
}

export const createGuest = (displayName: string) =>
  enter('/api/session/guest', { displayName: displayName.trim() || undefined })

export const login = (username: string, password: string) =>
  enter('/api/auth/login', { username, password })

export const register = (username: string, password: string, passwordConfirm: string) =>
  enter('/api/auth/register', { username, password, passwordConfirm })

/** Leaves at once. The server frees the seats and ends a running match on its own. */
export function logout() {
  const token = storedSession()?.token
  if (!token) return
  endSession(token)
  request('/api/session/logout', { method: 'POST', keepalive: true }, token).catch(() => {
    // Without an answer, the server notices the absence in a couple of minutes.
  })
}

/** Checks the session with the server and brings its current rating. */
export async function refreshSession() {
  if (storedSession()) updateSession(await request<SessionUser>('/api/session/me'))
}

const post = <T>(path: string, body?: unknown) =>
  request<T>(path, { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) })

export const api = {
  heartbeat: () => post<void>('/api/session/heartbeat'),
  lobby: () => request<LobbySnapshot>('/api/lobby'),
  ranking: () => request<RankingEntry[]>('/api/ranking/historico'),
  /** Empty when the match did not count for the rating. */
  ratingChange: (partidaId: number, jugadorId: number) =>
    request<Partial<RatingChange>>(`/api/ranking/partida/${partidaId}/jugador/${jugadorId}`),
  quickMatch: () => post<TableSnapshot>('/api/quick-match'),
  createTable: (salaId: number) => post<TableSnapshot>(`/api/salas/${salaId}/mesas`, {}),
  table: (mesaId: number) => request<TableSnapshot>(`/api/mesas/${mesaId}`),
  joinTable: (mesaId: number) => post<TableSnapshot>(`/api/mesas/${mesaId}/join`),
  leaveTable: (mesaId: number) => post<TableSnapshot>(`/api/mesas/${mesaId}/leave`),
  sit: (mesaId: number, seat: 'A' | 'B') => post<TableSnapshot>(`/api/mesas/${mesaId}/seat/${seat}/sit`),
  ready: (mesaId: number) => post<TableSnapshot>(`/api/mesas/${mesaId}/ready`),
  ships: (mesaId: number, ships: ShipPlacement[]) => post<TableSnapshot>(`/api/mesas/${mesaId}/ships`, { ships }),
  shot: (mesaId: number, position: string) => post<ShotResult>(`/api/mesas/${mesaId}/shots`, { position }),
  resign: (mesaId: number) => post<TableSnapshot>(`/api/mesas/${mesaId}/resign`),
  rematch: (mesaId: number) => post<TableSnapshot>(`/api/mesas/${mesaId}/rematch`),
  recentChat: (mesaId: number) => request<ChatMessage[]>(`/api/mesas/${mesaId}/chat`, { cache: 'no-store' }),
  chat: (mesaId: number, content: string) => post<ChatMessage>(`/api/mesas/${mesaId}/chat`, { content, type: 'CHAT' }),
}
