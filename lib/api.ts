import { auth } from './auth'
import { NETWORK } from './config'
import { applyPass, applyReport } from './hazard-store'
import type { Hazard, HazardReport, PassReport } from './types'

export type DataSource = 'server' | 'mock'

export interface ApiResult<T> {
  data: T
  source: DataSource
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message)
  }
}

class NetworkError extends Error {}

/** Local copy used when the server cannot be reached, so the app keeps working on the road. */
const mock = {
  hazards: [] as Hazard[],
  passes: [] as PassReport[],
}

let forcedOffline = false
export function setForcedOffline(value: boolean) {
  forcedOffline = value
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  if (forcedOffline) throw new NetworkError('offline')
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), NETWORK.timeoutMs)
  let res: Response
  try {
    const authHeader = await auth.header()
    res = await fetch(path, {
      ...init,
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json', ...authHeader, ...init?.headers },
    })
  } catch {
    throw new NetworkError('unreachable')
  } finally {
    clearTimeout(timer)
  }
  if (res.status >= 500) throw new NetworkError(`server ${res.status}`)
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string }
    throw new ApiError(body.error ?? 'Request failed', res.status)
  }
  return (await res.json()) as T
}

async function withFallback<T>(live: () => Promise<T>, fallback: () => T): Promise<ApiResult<T>> {
  try {
    return { data: await live(), source: 'server' }
  } catch (err) {
    if (err instanceof NetworkError) return { data: fallback(), source: 'mock' }
    throw err
  }
}

export const api = {
  getReports: () =>
    withFallback(
      async () => (await request<{ hazards: Hazard[] }>('/api/reports')).hazards,
      () => mock.hazards,
    ),

  postReport: (report: HazardReport) =>
    withFallback(
      // hazard is null when the report was stored but not counted (rider not signed in).
      async () =>
        (await request<{ hazard?: Hazard }>('/api/reports', { method: 'POST', body: JSON.stringify(report) })).hazard ?? null,
      () => {
        const result = applyReport(mock.hazards, report)
        mock.hazards = result.hazards
        return result.hazard
      },
    ),

  getPasses: () =>
    withFallback(
      async () => (await request<{ passes: PassReport[] }>('/api/passes')).passes,
      () => mock.passes,
    ),

  postPass: (pass: PassReport) =>
    withFallback(
      async () => (await request<{ hazard?: Hazard }>('/api/passes', { method: 'POST', body: JSON.stringify(pass) })).hazard ?? null,
      () => {
        const result = applyPass(mock.hazards, pass)
        mock.hazards = result.hazards
        mock.passes.push(pass)
        if (!result.hazard) throw new ApiError('Hazard not found', 404)
        return result.hazard
      },
    ),
}
