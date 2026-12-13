import { useMutation, useQueryClient } from '@tanstack/react-query'
import { FetchError } from 'ofetch'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { useSetAuthUser } from '~/atoms/auth'
import { ROUTE_PATHS } from '~/constants/routes'
import { AUTH_SESSION_QUERY_KEY, fetchSession } from '~/modules/auth/api/session'
import { buildRootTenantUrl, buildTenantUrl, canUseRootSubdomain, getTenantSlugFromHost } from '~/modules/auth/utils/domain'

import { signInAuth } from '../auth-client'

/**
 * 读取登录页的 `?redirect=` 参数（例如相册前台跳转过来时带上的来源页）。
 *
 * 只接受站内相对路径：`//evil.com` 与反斜杠写法会被浏览器当成协议相对地址，
 * 直接拒绝，避免登录页变成开放重定向跳板。
 */
function readSafeRedirect(): string | null {
  try {
    const value = new URLSearchParams(window.location.search).get('redirect')
    if (!value) {
      return null
    }
    const trimmed = value.trim()
    if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.includes('\\')) {
      return null
    }
    return trimmed
  }
  catch {
    return null
  }
}

export interface LoginRequest {
  email: string
  password: string
  rememberMe?: boolean
  requireRootDomain?: boolean
}

export function useLogin() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const setAuthUser = useSetAuthUser()
  const { t } = useTranslation()
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const loginMutation = useMutation({
    mutationFn: async (data: LoginRequest) => {
      if (data.requireRootDomain) {
        const slug = getTenantSlugFromHost(window.location.hostname)
        // IP / 裸域名部署没有子域可跳，直接在当前位置登录即可。
        if (slug !== 'root' && canUseRootSubdomain(window.location.hostname)) {
          const rootUrl = buildRootTenantUrl('/root-login')
          window.location.replace(rootUrl)
          throw new Error('Please use the root portal for superadmin login.')
        }
      }

      const rememberMe = data.rememberMe ?? true

      await signInAuth.email({
        email: data.email,
        password: data.password,
        rememberMe,
      })

      const session = await queryClient.fetchQuery({
        queryKey: AUTH_SESSION_QUERY_KEY,
        queryFn: fetchSession,
      })
      if (!session) {
        throw new Error('Sign-in completed without an active session.')
      }
      return session
    },
    onSuccess: (session) => {
      // Update cache and atom
      queryClient.setQueryData(AUTH_SESSION_QUERY_KEY, session)
      setAuthUser(session.user)
      setErrorMessage(null)

      // 从相册前台跳过来的访客登录完要回原页面，而不是被留在后台仪表盘。
      // 整页跳转而非路由跳转：目标地址属于前台 SPA，后台路由表里没有它。
      const redirectTo = readSafeRedirect()
      if (redirectTo) {
        window.location.assign(redirectTo)
        return
      }

      const isSuperAdmin = session.user.role === 'superadmin'

      if (isSuperAdmin) {
        // 自托管（IP / 裸域名访问，无租户子域）时，超管即站点所有者，直接进入相册管理后台；
        // 多租户 SaaS（存在租户子域）时仍进入平台控制台。
        const hostSlug = getTenantSlugFromHost(window.location.hostname)
        navigate(hostSlug ? '/superadmin/settings' : '/', { replace: true })
        return
      }

      const { activeWorkspace, requestedMembership, requestedWorkspace } = session
      if (requestedWorkspace?.isPlaceholder) {
        navigate(ROUTE_PATHS.WELCOME, { replace: true })
        return
      }

      const canManageRequestedWorkspace
        = requestedMembership?.status === 'active'
          && (requestedMembership.role === 'admin' || requestedMembership.role === 'owner')
      if (requestedWorkspace && !canManageRequestedWorkspace) {
        navigate(ROUTE_PATHS.NO_ACCESS, { replace: true })
        return
      }

      if (requestedWorkspace) {
        navigate('/', { replace: true })
        return
      }

      if (activeWorkspace?.slug) {
        try {
          window.location.replace(buildTenantUrl(activeWorkspace.slug, '/'))
          return
        }
        catch (redirectError) {
          console.error('Failed to redirect to the active workspace after login:', redirectError)
        }
      }

      navigate(ROUTE_PATHS.WELCOME, { replace: true })
    },
    onError: (error: Error) => {
      if (error instanceof FetchError) {
        const status = error.statusCode ?? error.response?.status
        const serverMessage = (error.data as { message?: string } | undefined)?.message
        switch (status) {
          case 401: {
            setErrorMessage(serverMessage || t('auth.login.error.invalid-credentials'))
            break
          }
          case 403: {
            setErrorMessage(serverMessage || t('auth.login.error.access-denied'))
            break
          }
          case 429: {
            setErrorMessage(t('auth.login.error.too-many'))
            break
          }
          default: {
            setErrorMessage(serverMessage || error.message || t('auth.login.error.failed'))
          }
        }
      }
      else {
        console.error('error', error)
        setErrorMessage(t('auth.login.error.unexpected'))
      }
    },
  })

  const clearError = () => setErrorMessage(null)

  return {
    login: loginMutation.mutate,
    isLoading: loginMutation.isPending,
    error: errorMessage,
    clearError,
  }
}
