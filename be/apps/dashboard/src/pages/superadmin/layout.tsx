import { ScrollArea } from '@afilmory/ui'
import { clsxm } from '@afilmory/utils'
import { useTranslation } from 'react-i18next'
import { Navigate, NavLink, Outlet } from 'react-router'

import { useAuthUserValue, useIsSuperAdmin } from '~/atoms/auth'
import { LanguageSwitcher } from '~/components/common/LanguageSwitcher'
import { SiteBrand } from '~/components/common/SiteBrand'
import { UserMenu } from '~/components/common/UserMenu'

export function Component() {
  const { t } = useTranslation()
  const user = useAuthUserValue()
  const isSuperAdmin = useIsSuperAdmin()
  const navItems = [
    { to: '/superadmin/settings', labelKey: 'superadmin.nav.settings', end: true },
    { to: '/superadmin/plans', labelKey: 'superadmin.nav.plans', end: true },
    { to: '/superadmin/tenants', labelKey: 'superadmin.nav.tenants', end: true },
    { to: '/superadmin/users', labelKey: 'superadmin.nav.users', end: false },
    { to: '/superadmin/audit', labelKey: 'superadmin.nav.audit', end: true },
    {
      labelKey: 'superadmin.nav.builder',
      to: '/superadmin/builder',
      end: true,
    },
    { to: '/superadmin/debug', labelKey: 'superadmin.nav.builder-debug', end: false },
  ] as const

  if (user && !isSuperAdmin) {
    return <Navigate to="/" replace />
  }

  return (
    <div className="flex h-dvh flex-col">
      <header className="bg-background relative shrink-0 border-b border-fill-tertiary/50 pt-[env(safe-area-inset-top)]">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 px-3 py-2 sm:h-14 sm:flex-nowrap sm:px-6 sm:py-0">
          {/* Logo/Brand */}
          <SiteBrand
            suffix={t('superadmin.brand-suffix')}
            className="mr-1 max-w-[calc(100vw-8.5rem)] sm:mr-8 sm:max-w-none"
          />

          {/* Navigation Tabs */}
          <nav className="order-3 flex w-full min-w-0 items-center gap-0.5 overflow-x-auto [&::-webkit-scrollbar]:hidden [-ms-overflow-style:none] [scrollbar-width:none] sm:order-none sm:w-auto sm:flex-1 sm:gap-1">
            {navItems.map(tab => (
              <NavLink key={tab.to} to={tab.to} end={tab.end}>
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
          {user && (
            <div className="border-fill-tertiary/50 ml-auto flex shrink-0 items-center gap-1 border-l pl-2 sm:gap-3 sm:pl-4">
              <LanguageSwitcher />
              <UserMenu user={user} />
            </div>
          )}
        </div>
      </header>

      <main className="bg-background min-h-0 flex-1 overflow-hidden">
        <ScrollArea rootClassName="h-full min-h-0" viewportClassName="h-full">
          <div className="mx-auto max-w-5xl px-3 pt-4 pb-[calc(1rem+env(safe-area-inset-bottom))] sm:px-6 sm:py-6">
            <Outlet />
          </div>
        </ScrollArea>
      </main>
    </div>
  )
}
