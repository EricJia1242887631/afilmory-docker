/**
 * 站点图标地址归一化。
 *
 * `site.logoUrl` 是自由字符串：既可能是上传产物的 `/site-assets/logo/...` 相对路径，
 * 也可能是手填外链。历史数据里还出现过把布尔值误存成 `"false"` 的情况——直接拿去
 * 拼 `<link rel="icon">` 或 `<img src>` 会得到一张坏图和一次 404。
 *
 * 因此所有消费方（前台图标、favicon 注入、后台预览）都先过一遍这里：
 * 只有「站内绝对路径 / http(s) / 协议相对」三类算有效，其余一律视为「未配置」，
 * 让调用方回落到默认图标。
 */
export const SITE_LOGO_URL_MAX_LENGTH = 2048

/** 作者给定的默认站点图标（相册左上角、favicon、后台品牌统一使用） */
export const DEFAULT_SITE_LOGO_URL = 'https://cdn.jsdelivr.net/gh/Innei/static@master/avatar.png'

const UNSAFE_SCHEME_PATTERN = /^(?:javascript|data|vbscript|file):/i
const SITE_RELATIVE_PATTERN = /^\/(?!\/)\S*$/
const PROTOCOL_RELATIVE_PATTERN = /^\/\/[^/\s]\S*$/
const ABSOLUTE_HTTP_PATTERN = /^https?:\/\/[^/\s]\S*$/i

export function normalizeSiteLogoUrl(value: string | null | undefined): string | null {
  if (typeof value !== 'string') {
    return null
  }

  const normalized = value.trim()
  if (normalized.length === 0 || normalized.length > SITE_LOGO_URL_MAX_LENGTH) {
    return null
  }

  if (UNSAFE_SCHEME_PATTERN.test(normalized)) {
    return null
  }

  if (
    SITE_RELATIVE_PATTERN.test(normalized)
    || PROTOCOL_RELATIVE_PATTERN.test(normalized)
    || ABSOLUTE_HTTP_PATTERN.test(normalized)
  ) {
    return normalized
  }

  return null
}
