import { apiFetch } from './http'

export interface SessionUser {
  id: string
  name?: string | null
  image?: string | null
  role?: string | null
}

export type WorkspaceMembershipRole = 'member' | 'admin' | 'owner'
export type WorkspaceMembershipStatus = 'active' | 'suspended'

export interface SessionMembership {
  id: string
  role: WorkspaceMembershipRole
  status: WorkspaceMembershipStatus
}

export interface SessionPayload {
  user: SessionUser
  session: unknown
  tenant?: unknown
  requestedMembership?: SessionMembership | null
}

export function canAccessDashboard(input: {
  user?: Pick<SessionUser, 'role'> | null
  requestedMembership?: SessionMembership | null
}): boolean {
  if (input.user?.role === 'superadmin') {
    return true
  }

  const membership = input.requestedMembership
  return membership?.status === 'active' && (membership.role === 'admin' || membership.role === 'owner')
}

export interface SocialProvider {
  id: string
  name: string
  icon: string
  callbackPath: string
}

export interface SocialProvidersResponse {
  providers: SocialProvider[]
}

export const authApi = {
  async getSession(): Promise<SessionPayload | null> {
    return await apiFetch<SessionPayload | null>('/api/auth/session')
  },

  async signOut(): Promise<void> {
    await apiFetch('/api/auth/sign-out', {
      method: 'POST',
    })
  },
  async getSocialProviders(): Promise<SocialProvidersResponse> {
    return await apiFetch<SocialProvidersResponse>('/api/auth/social/providers')
  },
  async signInSocial(provider: string): Promise<{ url: string }> {
    return await apiFetch<{ url: string }>('/api/auth/social', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        provider,
        disableRedirect: true,
        callbackURL: window.location.href,
      }),
    })
  },
}

/** 后台管理端在 core 上的挂载路径（见 `STATIC_DASHBOARD_BASENAME`）。 */
const DASHBOARD_BASE_PATH = '/platform'

/**
 * 拼出后台登录页地址，并带上回到当前页的 `redirect`。
 *
 * 相册前台是访客展示站，登录只用于发表评论，因此上游只接了 OAuth。
 * 邮箱密码登录只存在于后台登录页 `/platform/login`，前台必须显式跳过去，
 * 否则未配置 OAuth 时访客会看到一个空荡荡的「选择登录方式」下拉框。
 *
 * 带上 `redirect` 是为了让访客登录完回到原来的照片页，而不是被丢进后台仪表盘。
 */
export function buildDashboardLoginUrl(): string {
  if (typeof window === 'undefined') {
    return `${DASHBOARD_BASE_PATH}/login`
  }

  const { pathname, search } = window.location
  const current = `${pathname}${search}`
  // 只接受站内相对路径，避免 `//evil.com` 这类开放重定向。
  const redirect = current.startsWith('/') && !current.startsWith('//') && !current.includes('\\') ? current : '/'

  return `${DASHBOARD_BASE_PATH}/login?redirect=${encodeURIComponent(redirect)}`
}
