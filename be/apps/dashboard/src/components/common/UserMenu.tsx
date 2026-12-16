import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@afilmory/ui'
import { clsxm } from '@afilmory/utils'
import { ChevronDown, Images, LogOut, Settings, ShieldCheck, User as UserIcon } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { GALLERY_HOME_HREF } from '~/constants/routes'
import { usePageRedirect } from '~/hooks/usePageRedirect'
import type { BetterAuthUser } from '~/modules/auth/types'

interface UserMenuProps {
  user: BetterAuthUser
  planLabel?: string | null
  planLabelKey?: I18nKeys
  planLoading?: boolean
}

const KNOWN_ROLES = ['superadmin', 'owner', 'admin', 'member', 'user'] as const

function resolveRoleLabel(role: string | null | undefined, t: (key: I18nKeys) => string): string {
  if (role && (KNOWN_ROLES as readonly string[]).includes(role)) {
    return t(`common.role.${role}` as I18nKeys)
  }
  return role ?? ''
}

/**
 * 后台 / 超管统一账号菜单。
 * 弹出框使用与前台一致的 DropdownMenuContent 默认玻璃拟态样式，
 * 所有文案都走 i18n，避免中英文混排与缺键。
 */
export function UserMenu({ user, planLabel, planLabelKey = 'header.plan.badge', planLoading }: UserMenuProps) {
  const { logout } = usePageRedirect()
  const [isLoggingOut, setIsLoggingOut] = useState(false)
  const [isOpen, setIsOpen] = useState(false)
  const { t } = useTranslation()

  const displayName = user.name || user.email
  const roleLabel = resolveRoleLabel(user.role, t)

  const handleLogout = async () => {
    if (isLoggingOut) {
      return
    }

    setIsLoggingOut(true)
    try {
      await logout()
    }
    catch (error) {
      console.error('Logout failed:', error)
      setIsLoggingOut(false)
    }
  }

  return (
    <DropdownMenu open={isOpen} onOpenChange={setIsOpen}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className={clsxm(
            'flex h-8 items-center gap-2 rounded-lg px-2',
            'transition-colors duration-200',
            'hover:bg-fill/50',
            'focus:outline-none focus:ring-2 focus:ring-accent/40',
          )}
        >
          <div className="relative shrink-0">
            {user.image ? (
              <img src={user.image} alt={displayName} className="size-6 rounded-full object-cover" />
            ) : (
              <div className="bg-accent/20 text-accent flex size-6 items-center justify-center rounded-full text-xs font-medium">
                {displayName.charAt(0).toUpperCase()}
              </div>
            )}
          </div>

          <div className="hidden min-w-0 text-left sm:block">
            <div className="text-text max-w-32 truncate text-[13px] leading-tight font-medium">{displayName}</div>
            <div className="text-text-tertiary text-[11px] leading-tight">{roleLabel}</div>
          </div>

          <ChevronDown
            className={clsxm(
              'text-text-tertiary size-3.5 shrink-0 transition-transform duration-200',
              isOpen && 'rotate-180',
            )}
          />
        </button>
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="w-56 min-w-[200px]">
        <DropdownMenuLabel>
          <div className="flex min-w-0 flex-col space-y-1">
            <p className="text-text truncate text-sm font-medium">{displayName}</p>
            <p className="text-text-tertiary truncate text-xs">{user.email}</p>
          </div>
        </DropdownMenuLabel>

        <DropdownMenuSeparator />

        {planLoading && (
          <DropdownMenuItem className="md:hidden" disabled>
            <div className="text-text-tertiary flex w-full items-center justify-between text-xs">
              <span className="font-medium tracking-wide uppercase">{t(planLabelKey)}</span>
              <span className="bg-fill/30 h-4 w-12 animate-pulse rounded" aria-hidden="true" />
            </div>
          </DropdownMenuItem>
        )}

        {!planLoading && planLabel && (
          <DropdownMenuItem className="md:hidden">
            <Link to="/plan" className="flex w-full items-center justify-between text-xs">
              <span className="text-text-tertiary font-medium tracking-wide uppercase">{t(planLabelKey)}</span>
              <span className="text-text font-semibold capitalize">{planLabel}</span>
            </Link>
          </DropdownMenuItem>
        )}

        {(planLoading || planLabel) && <DropdownMenuSeparator className="md:hidden" />}

        <DropdownMenuItem icon={<UserIcon className="size-4" />}>
          <Link to="/settings/account" className="w-full">
            {t('header.menu.account')}
          </Link>
        </DropdownMenuItem>

        <DropdownMenuItem icon={<Settings className="size-4" />}>
          <Link to="/settings/site" className="w-full">
            {t('header.menu.site-settings')}
          </Link>
        </DropdownMenuItem>

        <DropdownMenuItem icon={<Images className="size-4" />}>
          {/* 必须用原生 <a>：后台 SPA 的 basename 是 `/platform`，Link to="/" 只是 SPA 内部路由 */}
          <a href={GALLERY_HOME_HREF} className="w-full">
            {t('header.menu.visit-gallery')}
          </a>
        </DropdownMenuItem>

        {user.role === 'superadmin' && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem icon={<ShieldCheck className="size-4" />}>
              <Link to="/superadmin/settings" className="w-full">
                {t('nav.platform-console')}
              </Link>
            </DropdownMenuItem>
          </>
        )}

        <DropdownMenuSeparator />

        <DropdownMenuItem onClick={handleLogout} disabled={isLoggingOut} icon={<LogOut className="text-red size-4" />}>
          <span className="text-red">
            {isLoggingOut ? t('header.menu.logging-out') : t('header.menu.logout')}
          </span>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
