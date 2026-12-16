import { atom } from 'jotai'

import { createAtomHooks } from '~/lib/jotai'
import type { DashboardSiteConfig } from '~/lib/site-branding'
import { readRuntimeSiteConfig } from '~/lib/site-branding'
import type { SiteSettingEntryInput } from '~/modules/site-settings/types'

const baseSiteConfigAtom = atom<DashboardSiteConfig>(readRuntimeSiteConfig())

export const [siteConfigAtom, useSiteConfig, useSiteConfigValue, useSetSiteConfig, getSiteConfig, setSiteConfig]
  = createAtomHooks(baseSiteConfigAtom)

export function patchSiteConfig(patch: Partial<DashboardSiteConfig>): void {
  const current = getSiteConfig()
  const next: DashboardSiteConfig = {
    ...current,
    ...patch,
    author: {
      ...current.author,
      ...patch.author,
    },
  }

  setSiteConfig(next)

  if (typeof window !== 'undefined') {
    ;(window as typeof window & { __SITE_CONFIG__?: DashboardSiteConfig }).__SITE_CONFIG__ = next
  }
}

/**
 * 保存站点设置后，把变更同步到运行时配置：
 * 头部品牌、浏览器标题、favicon 与 PWA meta 会立即更新，无需刷新页面。
 */
export function applySiteSettingEntries(entries: readonly SiteSettingEntryInput[]): void {
  if (entries.length === 0) {
    return
  }

  const patch: Partial<DashboardSiteConfig> = {}
  const current = getSiteConfig()

  for (const { key, value } of entries) {
    const normalized = value.trim()
    switch (key) {
      case 'site.name':
        patch.name = normalized || current.name
        break
      case 'site.title':
        patch.title = normalized || current.name
        break
      case 'site.description':
        patch.description = value
        break
      case 'site.url':
        patch.url = normalized
        break
      case 'site.logoUrl':
        patch.logo = normalized
        break
      case 'site.accentColor':
        patch.accentColor = normalized || current.accentColor
        break
      default:
        break
    }
  }

  if (Object.keys(patch).length > 0) {
    patchSiteConfig(patch)
  }
}
