import { Button, Input, Label, LinearBorderContainer } from '@afilmory/ui'
import { CircleAlert } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'

import { useLogin } from '~/modules/auth/hooks/useLogin'
import { buildRootTenantUrl, canUseRootSubdomain, getTenantSlugFromHost } from '~/modules/auth/utils/domain'

export function Component() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [isRedirecting, setIsRedirecting] = useState(false)
  // `?inline=1` 是逃生出口：通配 DNS 没配好时，跳转到 `root.xxx` 只会白屏，
  // 允许用户留在当前地址直接登录。
  const [forceInline, setForceInline] = useState(() => {
    try {
      return new URLSearchParams(window.location.search).get('inline') === '1'
    }
    catch {
      return false
    }
  })
  const { login, isLoading, error, clearError } = useLogin()

  useEffect(() => {
    console.error('error', error)
  }, [error])

  const tenantSlug = useMemo(() => {
    return getTenantSlugFromHost(window.location.hostname)
  }, [])
  const rootLoginHref = useMemo(() => {
    try {
      return buildRootTenantUrl('/root-login')
    }
    catch {
      return '/root-login'
    }
  }, [])

  // IP / 裸域名（群晖、单机 VPS）下不存在 `root.` 子域，跳过去必定 DNS 解析失败。
  // 这种情况下直接在当前地址渲染表单。
  const subdomainAvailable = useMemo(() => canUseRootSubdomain(window.location.hostname), [])
  const shouldRedirect = !forceInline && subdomainAvailable && tenantSlug !== 'root'

  useEffect(() => {
    if (!shouldRedirect) {
      setIsRedirecting(false)
      return
    }

    let targetUrl: string
    try {
      targetUrl = buildRootTenantUrl('/root-login')
    }
    catch {
      setIsRedirecting(false)
      return
    }

    if (window.location.href === targetUrl) {
      return
    }

    setIsRedirecting(true)
    window.location.replace(targetUrl)
  }, [shouldRedirect])

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!email.trim() || !password.trim()) {
      return
    }
    login({ email: email.trim(), password, requireRootDomain: !forceInline && subdomainAvailable })
  }

  const handleEmailChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setEmail(event.target.value)
    if (error) {
      clearError()
    }
  }

  const handlePasswordChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    setPassword(event.target.value)
    if (error) {
      clearError()
    }
  }

  if (shouldRedirect) {
    return (
      <div className="relative flex min-h-dvh flex-1 flex-col">
        <div className="bg-background flex flex-1 items-center justify-center px-4 py-8">
          <LinearBorderContainer className="w-full max-w-[600px]">
            <div className="bg-background-tertiary w-full p-6 sm:p-10">
              <div className="space-y-5">
                <h1 className="text-text text-2xl font-semibold">Redirecting to the root portal</h1>
                <p className="text-text-secondary text-sm">
                  The root administrator interface is only available on the dedicated
                  {' '}
                  <code>root.</code>
                  {' '}
                  subdomain.
                  We&apos;re sending you there now.
                </p>
                <div className="text-text-tertiary text-xs">
                  {isRedirecting ? 'Redirecting…' : 'If nothing happens, use the button below.'}
                </div>
                <Button
                  type="button"
                  size="md"
                  variant="primary"
                  className="w-full"
                  onClick={() => {
                    window.location.href = rootLoginHref
                  }}
                >
                  Go to root portal
                </Button>
                <Button
                  type="button"
                  size="md"
                  variant="ghost"
                  className="w-full"
                  onClick={() => {
                    setForceInline(true)
                    try {
                      const url = new URL(window.location.href)
                      url.searchParams.set('inline', '1')
                      window.history.replaceState(null, '', url.toString())
                    }
                    catch {
                      // 地址栏不可写时忽略，仅本次会话内生效
                    }
                  }}
                >
                  Stay on this address
                </Button>
              </div>
            </div>
          </LinearBorderContainer>
        </div>
      </div>
    )
  }

  return (
    <div className="relative flex min-h-dvh flex-1 flex-col">
      <div className="bg-background flex flex-1 items-center justify-center px-4 py-8">
        <LinearBorderContainer className="w-full max-w-[600px]">
          <form onSubmit={handleSubmit} className="bg-background-tertiary relative w-full">
            <div className="space-y-8 p-6 sm:p-10">
              <header className="space-y-2">
                <h1 className="text-text text-2xl font-bold sm:text-3xl">Root Administrator Login</h1>
                <p className="text-text-secondary text-sm">
                  Use the credentials that were generated during the first deployment to manage global system settings
                  and infrastructure.
                </p>
              </header>

              {error && (
                <div className="border-red/60 bg-red/10 rounded-lg border px-4 py-3.5">
                  <div className="flex items-start gap-3">
                    <CircleAlert className="text-red mt-0.5 size-4" />
                    <p className="text-red flex-1 text-sm">{error}</p>
                  </div>
                </div>
              )}

              <div className="space-y-2">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="root@example.com"
                  value={email}
                  onChange={handleEmailChange}
                  disabled={isLoading}
                  error={!!error}
                  autoComplete="email"
                  autoFocus
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="password">Password</Label>
                <Input
                  id="password"
                  type="password"
                  placeholder="Enter your password"
                  value={password}
                  onChange={handlePasswordChange}
                  disabled={isLoading}
                  error={!!error}
                  autoComplete="current-password"
                />
              </div>

              <Button
                type="submit"
                variant="primary"
                size="md"
                className="w-full"
                disabled={!email.trim() || !password.trim()}
                isLoading={isLoading}
                loadingText="Signing in..."
              >
                Sign In
              </Button>

              <p className="text-text-tertiary text-xs">
                Lost access to the root credentials? An operator with server access can rotate them without rebuilding
                the container:
              </p>

              <pre className="bg-background text-text-tertiary overflow-x-auto rounded p-3 text-[11px] leading-relaxed">
                {`docker exec -it afilmory sh -c 'source /data/secret/env && \\
  DATABASE_URL="postgresql://afilmory:\${PG_PASSWORD}@127.0.0.1:5432/afilmory" \\
  REDIS_URL="redis://127.0.0.1:6379/0" \\
  node /app/dist/main.js reset-superadmin-password \\
  --email you@example.com --password "NEW_PASSWORD"'`}
              </pre>

              <p className="text-text-tertiary text-xs">
                Tenant administrators should continue to use the regular
                {' '}
                <Link to="/login" className="text-accent underline-offset-4 hover:underline">
                  workspace login page
                </Link>
                .
              </p>
            </div>
          </form>
        </LinearBorderContainer>
      </div>
    </div>
  )
}
