const JUST_NOW_LABELS: Record<string, string> = {
  zh: '刚刚',
  en: 'just now',
  ja: 'たった今',
  ko: '방금',
  fr: 'à l\'instant',
  de: 'gerade eben',
  es: 'ahora mismo',
  ru: 'только что',
}

/**
 * 「刚刚」兜底文案。
 *
 * 之所以不能交给 `Intl.RelativeTimeFormat`：它对 0 的输出是「现在 / now」，
 * 语义偏「当前这一刻」，而评论区需要的是「刚才发生」。
 */
function formatJustNow(locale: string): string {
  const language = (locale || 'en').toLowerCase().split(/[-_]/)[0] ?? 'en'
  return JUST_NOW_LABELS[language] ?? JUST_NOW_LABELS.en
}

export function formatRelativeTime(iso: string, locale: string): string {
  const date = new Date(iso)
  const timestamp = date.getTime()
  if (Number.isNaN(timestamp)) {
    return ''
  }

  const rawDiff = Math.floor((Date.now() - timestamp) / 1000)

  // 服务端时钟比访客浏览器快 1-3 秒是常态（NTP 同步间隔、请求往返）。
  // 此时 rawDiff 是极小负数，`Intl.RelativeTimeFormat` 会老老实实输出
  // 「2 秒后 / in 2 seconds」，看起来像时间倒流。一分钟以内的偏差一律
  // 归一到「刚刚」。
  if (Math.abs(rawDiff) < 60) {
    return formatJustNow(locale)
  }

  const diffSeconds = Math.min(Math.max(rawDiff, -2_592_000), 2_592_000)

  const divisions: Array<[number, Intl.RelativeTimeFormatUnit]> = [
    [60, 'seconds'],
    [60, 'minutes'],
    [24, 'hours'],
    [7, 'days'],
    [4.34524, 'weeks'],
    [12, 'months'],
    [Number.POSITIVE_INFINITY, 'years'],
  ]

  let unit: Intl.RelativeTimeFormatUnit = 'seconds'
  let value = diffSeconds

  for (const [amount, nextUnit] of divisions) {
    if (Math.abs(value) < amount) {
      unit = nextUnit
      break
    }
    value /= amount
  }

  const formatter = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' })
  return formatter.format(Math.round(-value), unit)
}
