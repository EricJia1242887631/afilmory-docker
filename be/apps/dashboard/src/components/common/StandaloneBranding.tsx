import { useAtomValue } from 'jotai'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'

import { siteConfigAtom } from '~/atoms/site-config'
import { applySiteBranding, resolveSiteTitle } from '~/lib/site-branding'

/**
 * 独立状态页（tenant-missing / restricted / suspended）同样跟随站点品牌与界面语言：
 * 浏览器标题、html lang 与 favicon 在客户端保持一致。
 */
export function StandaloneBranding({ titleKey }: { titleKey: I18nKeys }) {
  const siteConfig = useAtomValue(siteConfigAtom)
  const { t, i18n } = useTranslation()
  const language = i18n.resolvedLanguage || i18n.language || 'en'
  const siteTitle = resolveSiteTitle(siteConfig)

  useEffect(() => {
    document.documentElement.lang = language
  }, [language])

  useEffect(() => {
    applySiteBranding(siteConfig, siteTitle)
  }, [siteConfig, siteTitle])

  useEffect(() => {
    const pageTitle = t(titleKey)
    document.title = pageTitle ? `${pageTitle} · ${siteTitle}` : siteTitle
  }, [language, siteTitle, t, titleKey])

  return null
}
