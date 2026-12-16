import { clsxm } from '@afilmory/utils'
import { useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { useSiteConfigValue } from '~/atoms/site-config'
import { resolveSiteLogo, resolveSiteTitle } from '~/lib/site-branding'

const FALLBACK_SITE_LOGO_URL = 'https://cdn.jsdelivr.net/gh/Innei/static@master/avatar.png'

interface SiteBrandProps {
  suffix?: string
  className?: string
}

/**
 * 前台 / 后台 / 超管共用的站点品牌块：
 * 默认图标使用作者给定的头像，站点名读取「站点设置 → 首页标题 / 站点名称」。
 * 自定义图标加载失败时按「作者头像 → 默认头像」逐级回退，与前台保持一致。
 */
export function SiteBrand({ suffix, className }: SiteBrandProps) {
  const siteConfig = useSiteConfigValue()
  const { t } = useTranslation()
  const siteTitle = resolveSiteTitle(siteConfig)
  const configuredLogo = resolveSiteLogo(siteConfig)
  const [failedLogoUrls, setFailedLogoUrls] = useState<string[]>([])

  useEffect(() => {
    setFailedLogoUrls([])
  }, [configuredLogo])

  const candidates = useMemo(
    () =>
      Array.from(
        new Set(
          [configuredLogo, siteConfig.author?.avatar?.trim() || '', FALLBACK_SITE_LOGO_URL].filter(
            (value): value is string => Boolean(value),
          ),
        ),
      ),
    [configuredLogo, siteConfig.author?.avatar],
  )
  const logoSrc = candidates.find(candidate => !failedLogoUrls.includes(candidate))

  return (
    <a
      href="/"
      title={siteTitle}
      className={clsxm('flex min-w-0 items-center gap-2 transition-opacity hover:opacity-90', className)}
    >
      {logoSrc ? (
        <img
          src={logoSrc}
          alt={siteConfig.name || t('common.site-logo-alt')}
          className="size-7 shrink-0 rounded-lg object-contain lg:size-8"
          onError={() => setFailedLogoUrls(prev => (prev.includes(logoSrc) ? prev : [...prev, logoSrc]))}
        />
      ) : (
        <span className="bg-background-tertiary border-fill-tertiary/30 size-7 shrink-0 rounded-lg border lg:size-8" aria-hidden="true" />
      )}
      <span className="text-text min-w-0 truncate text-sm font-semibold tracking-tight sm:text-base">
        {siteTitle}
      </span>
      {suffix ? (
        <span className="text-text-tertiary hidden shrink-0 text-xs font-medium sm:inline">
          ·
          {' '}
          {suffix}
        </span>
      ) : null}
    </a>
  )
}
