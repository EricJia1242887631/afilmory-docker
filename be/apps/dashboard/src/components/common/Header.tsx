import { clsxm } from '@afilmory/utils'
import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { NavLink, useNavigate } from 'react-router'

import { useAuthUserValue } from '~/atoms/auth'
import type { SessionResponse } from '~/modules/auth/api/session'
import { AUTH_SESSION_QUERY_KEY } from '~/modules/auth/api/session'
import { useTenantPlanQuery } from '~/modules/billing'

import { LanguageSwitcher } from './LanguageSwitcher'
import { UserMenu } from './UserMenu'
import { WorkspaceSwitcher } from './WorkspaceSwitcher'

const navigationTabs = [
  { labelKey: 'nav.overview', path: '/' },
  { labelKey: 'nav.photos', path: '/photos' },
  { labelKey: 'nav.comments', path: '/comments' },
  { labelKey: 'nav.analytics', path: '/analytics' },
  { labelKey: 'nav.settings', path: '/settings' },
] as const satisfies readonly { labelKey: I18nKeys, path: string }[]

export function Header() {
  const user = useAuthUserValue()
  // `/billing/plan` 只对 owner 开放（后端 BillingController 是 @TenantRoles('owner')）。
  // admin / member 请求它必然 403，而 coreApi 的 403 处理器会把整个后台判成无权限，
  // 直接被弹到 /no-access。这里只在真正有权限时才发请求；enabled: false 只读缓存。
  const sessionQuery = useQuery<SessionResponse | null>({
    queryKey: AUTH_SESSION_QUERY_KEY,
    enabled: false,
  })
  const canSeeBilling
    = user?.role === 'superadmin' || sessionQuery.data?.requestedMembership?.role === 'owner'
  const planQuery = useTenantPlanQuery({ enabled: Boolean(user) && canSeeBilling })
  const planLabel = planQuery.data?.plan?.name ?? planQuery.data?.plan?.planId ?? null
  const navigate = useNavigate()
  const { t } = useTranslation()

  return (
    <header className="bg-background relative shrink-0 border-b border-fill-tertiary/50 pt-[env(safe-area-inset-top)]">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 px-3 py-2 sm:h-14 sm:flex-nowrap sm:px-6 sm:py-0">
        {/* Logo/Brand */}
        <a href="/" className="text-text mr-1 shrink-0 text-sm font-semibold tracking-tight sm:mr-8 sm:text-base">
          Afilmory
        </a>

        {/* Navigation Tabs */}
        <nav className="order-3 flex w-full min-w-0 items-center gap-0.5 overflow-x-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none] sm:order-none sm:w-auto sm:flex-1 sm:gap-1">
          {navigationTabs.map(tab => (
            <NavLink key={tab.path} to={tab.path} end={tab.path === '/'}>
              {({ isActive }) => (
                <div
                  className={clsxm(
                    'relative rounded-lg px-2 sm:px-4 py-1.5 sm:py-2 text-xs sm:text-sm font-medium transition-all duration-200 whitespace-nowrap',
                    'hover:bg-fill/30',
                    isActive ? 'bg-accent/10 text-accent' : 'text-text-secondary hover:text-text',
                  )}
                >
                  {t(tab.labelKey)}
                </div>
              )}
            </NavLink>
          ))}
        </nav>

        {/* Right side - User Menu */}
        <div className="ml-auto flex shrink-0 items-center gap-1 sm:ml-0 sm:gap-3 sm:border-l sm:border-fill-tertiary/50 sm:pl-4">
          <LanguageSwitcher />
          {user && (
            <>
              <WorkspaceSwitcher />
              <div className="hidden md:block">
                <PlanBadge
                  label={planLabel}
                  isLoading={planQuery.isLoading}
                  onClick={() => navigate('/plan')}
                  labelKey="header.plan.badge"
                />
              </div>
              <UserMenu
                user={user}
                planLabel={planLabel}
                planLabelKey="header.plan.badge"
                planLoading={planQuery.isLoading}
              />
            </>
          )}
        </div>
      </div>
    </header>
  )
}

function PlanBadge({
  label,
  isLoading,
  onClick,
  labelKey,
}: {
  label: string | null
  isLoading: boolean
  onClick: () => void
  labelKey: I18nKeys
}) {
  const { t } = useTranslation()
  if (isLoading && !label) {
    return <div className="bg-fill/30 h-6 w-24 animate-pulse rounded-lg border border-fill-tertiary/30" />
  }

  if (!label) {
    return null
  }

  return (
    <button
      type="button"
      onClick={onClick}
      className="bg-fill/30 text-text-secondary hover:bg-fill/50 flex items-center gap-1.5 rounded border border-fill-tertiary/30 px-2.5 py-1 text-xs font-medium transition sm:text-[13px]"
    >
      <span className="text-text-tertiary text-[11px] sm:text-xs font-medium uppercase tracking-wide">
        {t(labelKey)}
      </span>
      <span className="h-1 w-1 rounded-full bg-text-tertiary/40" aria-hidden="true" />
      <span className="text-text font-semibold capitalize">{label}</span>
    </button>
  )
}
