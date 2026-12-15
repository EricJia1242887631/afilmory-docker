/**
 * 站点时区校验与常用列表。
 *
 * 数据库列是无时区的 `timestamp`（存的是墙钟），容器默认时区会影响写入值，
 * 因此时区必须来自可校验的 IANA 名称，且最终只落在服务端，不接受任意字符串
 * 直接拼进 `ALTER SYSTEM` 语句。
 */
export const SITE_TIMEZONE_PATTERN = /^[A-Z][A-Za-z0-9_+\-/]*$/
export const DEFAULT_SITE_TIMEZONE = 'Asia/Shanghai'
export const MAX_TIMEZONE_LENGTH = 64

export function isValidTimeZone(value: string | null | undefined): value is string {
  if (typeof value !== 'string') {
    return false
  }
  const trimmed = value.trim()
  if (trimmed.length === 0 || trimmed.length > MAX_TIMEZONE_LENGTH) {
    return false
  }
  if (!SITE_TIMEZONE_PATTERN.test(trimmed)) {
    return false
  }
  try {
    new Intl.DateTimeFormat('en-US', { timeZone: trimmed }).format(new Date())
    return true
  }
  catch {
    return false
  }
}

export function normalizeTimeZone(value: string | null | undefined): string | null {
  if (!isValidTimeZone(value)) {
    return null
  }
  return value.trim()
}

/** 后台下拉与安装向导共用的常用时区列表（同时也是 UI schema 选项） */
export const COMMON_TIME_ZONES = [
  'Asia/Shanghai',
  'Asia/Hong_Kong',
  'Asia/Taipei',
  'Asia/Tokyo',
  'Asia/Seoul',
  'Asia/Singapore',
  'Asia/Bangkok',
  'Asia/Kolkata',
  'Asia/Dubai',
  'Europe/London',
  'Europe/Paris',
  'Europe/Berlin',
  'Europe/Moscow',
  'America/New_York',
  'America/Chicago',
  'America/Denver',
  'America/Los_Angeles',
  'America/Toronto',
  'America/Sao_Paulo',
  'Australia/Sydney',
  'Pacific/Auckland',
  'UTC',
] as const
