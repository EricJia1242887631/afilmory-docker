const SECOND_LEVEL_PUBLIC_SUFFIXES = new Set(['ac', 'co', 'com', 'edu', 'gov', 'net', 'org'])

export function resolveBaseDomain(hostname: string): string {
  const envValue = (import.meta.env as Record<string, unknown> | undefined)?.VITE_APP_TENANT_BASE_DOMAIN
  if (typeof envValue === 'string' && envValue.trim().length > 0) {
    return envValue.trim().replace(/^\./, '').toLowerCase()
  }

  if (!hostname) {
    return ''
  }

  if (hostname === 'localhost' || hostname.endsWith('.localhost')) {
    return 'localhost'
  }

  const parts = hostname.split('.').filter(Boolean)
  if (parts.length <= 2) {
    return hostname
  }

  const tld = parts.at(-1) ?? ''
  const secondLevel = parts.at(-2) ?? ''

  if (tld.length === 2 && SECOND_LEVEL_PUBLIC_SUFFIXES.has(secondLevel) && parts.length >= 3) {
    return parts.slice(-3).join('.').toLowerCase()
  }

  return parts.slice(-2).join('.').toLowerCase()
}

export function getTenantSlugFromHost(hostname: string): string | null {
  if (!hostname) {
    return null
  }

  const baseDomain = resolveBaseDomain(hostname)
  if (!baseDomain) {
    return null
  }

  if (baseDomain === 'localhost') {
    if (!hostname.endsWith('.localhost') || hostname === 'localhost') {
      return null
    }
    const candidate = hostname.slice(0, -'.localhost'.length)
    return candidate || null
  }

  if (hostname === baseDomain) {
    return null
  }

  if (hostname.endsWith(`.${baseDomain}`)) {
    const candidate = hostname.slice(0, -(baseDomain.length + 1))
    return candidate.includes('.') ? null : candidate || null
  }

  return null
}

export function buildTenantUrl(slug: string, path = '/'): string {
  const normalizedSlug = slug?.trim().toLowerCase() ?? ''
  if (!normalizedSlug) {
    throw new Error('Workspace slug is required to build tenant URL.')
  }

  const { protocol, hostname, port } = window.location
  const baseDomain = resolveBaseDomain(hostname)

  if (!baseDomain) {
    throw new Error('Unable to resolve base domain for tenant URL.')
  }

  const shouldAppendPort = Boolean(
    port && (baseDomain === 'localhost' || hostname === baseDomain || hostname.endsWith(`.${baseDomain}`)),
  )

  const portSegment = shouldAppendPort ? `:${port}` : ''
  const scheme = protocol || 'https:'
  const normalizedPath = path.startsWith('/') ? path : `/${path}`

  return `${scheme}//${normalizedSlug}.${baseDomain}${portSegment}${normalizedPath}`
}

export function buildRootTenantUrl(path = '/root-login'): string {
  try {
    return buildTenantUrl('root', path)
  }
  catch {
    return path
  }
}

const IPV4_PATTERN = /^\d{1,3}(?:\.\d{1,3}){3}$/

/**
 * 判断 hostname 是否是 IP 字面量（IPv4 / IPv6）。
 *
 * 自托管场景（群晖、树莓派、内网 VPS）几乎都用 `http://192.168.x.x:端口` 访问，
 * 此时任何 `*.子域` 拼装都是死路：`192.168.1.3` 会被 `resolveBaseDomain`
 * 截成 `1.3`，最终拼出 `http://root.1.3:1843` 这种根本不存在的域名。
 */
export function isIpHost(hostname: string): boolean {
  if (!hostname) {
    return false
  }

  const host = hostname.trim().replace(/^\[|\]$/g, '')
  if (!host) {
    return false
  }

  if (IPV4_PATTERN.test(host)) {
    return host.split('.').every(segment => Number(segment) <= 255)
  }

  // IPv6 字面量一定带冒号（含 ::1 这类压缩写法）
  return host.includes(':')
}

/**
 * 当前访问地址是否真的能用 `root.` 子域登录控制台。
 *
 * 上游把 root 控制台设计成独立子域，但单机部署根本没有子域解析能力。
 * 判定条件刻意保守——返回 false 时调用方应在当前地址直接渲染表单：
 *
 * - IP 访问 → false（子域无从谈起）
 * - `localhost` / `*.localhost` → true（浏览器保证解析到回环）
 * - 裸域名（`nas.local`、`photos.example.com`）→ false
 *   （无法确认通配 DNS 存在，跳过去就是白屏）
 * - 子域形式（`a.example.com` 且 base 是 `example.com`）→ true
 */
export function canUseRootSubdomain(hostname: string): boolean {
  if (!hostname || isIpHost(hostname)) {
    return false
  }

  if (hostname === 'localhost' || hostname.endsWith('.localhost')) {
    return true
  }

  const baseDomain = resolveBaseDomain(hostname)
  if (!baseDomain || baseDomain === 'localhost') {
    return false
  }

  // 裸域名说明部署方没有启用多租户子域，拼接 `root.` 只会得到不可解析的地址
  if (hostname === baseDomain) {
    return false
  }

  return hostname.endsWith(`.${baseDomain}`)
}
