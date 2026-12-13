import { creemClient } from '@creem_io/better-auth/client'
import { createCreemAuthClient } from '@creem_io/better-auth/create-creem-auth-client'
import { FetchError } from 'ofetch'

const apiBase = import.meta.env.VITE_APP_CORE_API_URL?.replace(/\/$/, '') || '/api'

const authBase = resolveUrl(`${apiBase}/auth`)

const commonOptions = {
  fetchOptions: {
    credentials: 'include' as const,
  },
}

export const authClient = createCreemAuthClient({
  baseURL: authBase,
  plugins: [creemClient()],
  ...commonOptions,
})

const { useSession } = authClient
const { signIn, signOut } = authClient

export { useSession }

export const signInAuth = signIn
export const signOutAuth = signOut

export interface SocialSignInOptions {
  provider: string
  requestSignUp?: boolean
  callbackURL?: string
  errorCallbackURL?: string
  newUserCallbackURL?: string
  disableRedirect?: boolean
}

export async function signInSocial(options: SocialSignInOptions): Promise<unknown> {
  const socialSignIn = (signIn as unknown as { social?: (opts: SocialSignInOptions) => Promise<unknown> }).social
  if (!socialSignIn) {
    throw new Error('Social sign-in is not available in this build.')
  }
  return await socialSignIn(options)
}

export interface ChangePasswordInput {
  currentPassword: string
  newPassword: string
  /** 改密后是否踢掉其它设备上的会话，默认 true */
  revokeOtherSessions?: boolean
}

/**
 * 修改当前登录账号的密码。
 *
 * 走 better-auth 自带的 `POST /api/auth/change-password`（服务端
 * `emailAndPassword.enabled = true` 时默认开启），不需要新增后端接口。
 * better-auth 会先校验 currentPassword，再按内置规则校验新密码长度。
 */
export async function changePassword(input: ChangePasswordInput): Promise<unknown> {
  const change = (authClient as unknown as { changePassword?: (opts: ChangePasswordInput) => Promise<unknown> })
    .changePassword
  if (!change) {
    throw new Error('Password change is not available in this build.')
  }
  return await change.call(authClient, input)
}

export async function signOutBySource() {
  try {
    await signOutAuth()
  }
  catch (error) {
    if (error instanceof FetchError) {
      const status = error.statusCode ?? error.response?.status ?? null
      const recoverableStatuses = new Set([401, 403, 404])
      if (status && recoverableStatuses.has(status)) {
        return
      }
    }
    throw error
  }
}

function resolveUrl(url: string): string {
  if (url.startsWith('/')) {
    const { origin } = window.location
    return `${origin}${url}`
  }
  return url
}
