import { coreApi } from '~/lib/api-client'
import { camelCaseKeys } from '~/lib/case'

export interface SetupStatus {
  initialized: boolean
}

export interface SetupPayload {
  email: string
  username: string
  password: string
  siteName: string
  timezone: string
  siteUrl: string
}

export interface SetupResponse {
  ok: boolean
  email: string
  username: string
  siteUrl: string
  timezone: string
}

export const SETUP_STATUS_QUERY_KEY = ['setup', 'status'] as const

export async function fetchSetupStatus(): Promise<SetupStatus> {
  return await coreApi<SetupStatus>('/setup/status', { method: 'GET' })
}

export async function submitSetup(payload: SetupPayload): Promise<SetupResponse> {
  const result = await coreApi<SetupResponse>('/setup', { method: 'POST', body: payload })
  return camelCaseKeys<SetupResponse>(result)
}
