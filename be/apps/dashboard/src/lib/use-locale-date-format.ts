import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'

/**
 * 按当前界面语言格式化日期时间，避免英文界面下混入中文日期格式。
 */
export function useLocaleDateFormat() {
  const { i18n } = useTranslation()
  const locale = i18n.resolvedLanguage || i18n.language || 'en'

  return useMemo(() => {
    const formatter = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeStyle: 'short' })
    return (value: string | number | Date | null | undefined): string => {
      if (value === null || value === undefined || value === '') {
        return '—'
      }
      const date = value instanceof Date ? value : new Date(value)
      return Number.isNaN(date.getTime()) ? '—' : formatter.format(date)
    }
  }, [locale])
}
