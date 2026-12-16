import { useAtomValue } from 'jotai'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation } from 'react-router'

import { siteConfigAtom } from '~/atoms/site-config'
import { applySiteBranding, resolveSiteTitle } from '~/lib/site-branding'

function resolveRouteTitleKey(pathname: string): I18nKeys | null {
  if (pathname === '/') {
    return 'dashboard.overview.page.title'
  }

  if (pathname === '/login') {
    return 'auth.login.title'
  }
  if (pathname === '/root-login') {
    return 'auth.root-login.title'
  }
  if (pathname === '/setup') {
    return 'setup.title'
  }
  if (pathname === '/no-access') {
    return 'access-denied.default-reason'
  }
  if (pathname === '/tenant-missing' || pathname === '/tenant-restricted') {
    return 'welcome.tenant-missing.title'
  }
  if (pathname.startsWith('/invite/')) {
    return 'invite.eyebrow'
  }

  if (pathname.startsWith('/photos')) {
    return 'nav.photos'
  }
  if (pathname.startsWith('/comments')) {
    return 'nav.comments'
  }
  if (pathname.startsWith('/analytics')) {
    return 'analytics.page.title'
  }
  if (pathname.startsWith('/plan')) {
    return 'plan.page.title'
  }
  if (pathname === '/settings' || pathname === '/settings/') {
    return 'nav.settings'
  }
  if (pathname.startsWith('/settings/site')) {
    return 'settings.site.title'
  }
  if (pathname.startsWith('/settings/domain')) {
    return 'settings.domain.title'
  }
  if (pathname.startsWith('/settings/members')) {
    return 'settings.members.title'
  }
  if (pathname.startsWith('/settings/account') || pathname.startsWith('/settings/user')) {
    return 'settings.account.title'
  }
  if (pathname.startsWith('/settings/data')) {
    return 'settings.data.title'
  }

  if (pathname === '/superadmin' || pathname === '/superadmin/') {
    return 'superadmin.settings.title'
  }
  if (pathname.startsWith('/superadmin/settings')) {
    return 'superadmin.settings.title'
  }
  if (pathname.startsWith('/superadmin/plans')) {
    return 'superadmin.plans.title'
  }
  if (pathname.startsWith('/superadmin/tenants')) {
    return 'superadmin.tenants.title'
  }
  if (pathname.startsWith('/superadmin/users')) {
    return 'superadmin.users.title'
  }
  if (pathname.startsWith('/superadmin/audit')) {
    return 'superadmin.audit.title'
  }
  if (pathname.startsWith('/superadmin/builder')) {
    return 'superadmin.builder.title'
  }
  if (pathname.startsWith('/superadmin/debug')) {
    return 'superadmin.builder-debug.title'
  }

  return null
}

/**
 * 统一管理后台 / 超管页面的浏览器标题、语言标记与站点品牌：
 * 标题始终使用当前界面语言 + 站点标题，避免中英文混用；
 * 保存站点设置后 favicon 与标题立即更新，不需要刷新或重启。
 */
export function SiteBrandingManager() {
  const siteConfig = useAtomValue(siteConfigAtom)
  const { t, i18n } = useTranslation()
  const location = useLocation()
  const language = i18n.resolvedLanguage || i18n.language || 'en'
  const siteTitle = resolveSiteTitle(siteConfig)

  useEffect(() => {
    document.documentElement.lang = language
  }, [language])

  useEffect(() => {
    applySiteBranding(siteConfig, siteTitle)
  }, [siteConfig, siteTitle])

  useEffect(() => {
    const titleKey = resolveRouteTitleKey(location.pathname)
    const pageTitle = titleKey ? t(titleKey) : ''
    document.title = pageTitle ? `${pageTitle} · ${siteTitle}` : siteTitle
  }, [language, location.pathname, siteTitle, t])

  return null
}
