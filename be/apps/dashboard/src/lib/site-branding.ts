export const DEFAULT_SITE_LOGO_URL = 'https://cdn.jsdelivr.net/gh/Innei/static@master/avatar.png'

const DEFAULT_SITE_TITLE = 'Afilmory'
const DEFAULT_SITE_DESCRIPTION = 'A modern photo gallery website.'
const DEFAULT_SITE_ACCENT = '#86c9ae'
const DEFAULT_THEME_COLOR = '#0a0a0a'
const SITE_MANIFEST_PATH = '/site-assets/site.webmanifest'

const UNSAFE_SCHEME_PATTERN = /^(?:javascript|data|vbscript|file):/i
const SITE_RELATIVE_PATTERN = /^\/(?!\/)\S*$/
const PROTOCOL_RELATIVE_PATTERN = /^\/\/[^/\s]\S*$/
const ABSOLUTE_HTTP_PATTERN = /^https?:\/\/[^/\s]\S*$/i
const UPLOADED_LOGO_PATTERN = /^\/site-assets\/logo\/([a-f0-9]{12})\//
const URL_SUFFIX_SEPARATOR = /[?#]/
const HEX_COLOR_PATTERN = /^#(?:[0-9a-f]{3}){1,2}$/i

const FAVICON_LINK_RELS = new Set([
  'icon',
  'shortcut icon',
  'apple-touch-icon',
  'apple-touch-icon-precomposed',
  'mask-icon',
  'manifest',
])

const PWA_META_NAMES = [
  'theme-color',
  'msapplication-tilecolor',
  'msapplication-tileimage',
  'application-name',
  'apple-mobile-web-app-title',
]

export interface DashboardSiteAuthor {
  name?: string
  url?: string
  avatar?: string
}

export interface DashboardSiteConfig {
  name: string
  title: string
  description: string
  url: string
  accentColor: string
  logo?: string
  author?: DashboardSiteAuthor
}

export function normalizeSiteLogoUrl(value: unknown): string | null {
  if (typeof value !== 'string') {
    return null
  }

  const normalized = value.trim()
  if (normalized.length === 0 || normalized.length > 2048) {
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

function normalizeString(value: unknown, fallback: string): string {
  if (typeof value !== 'string') {
    return fallback
  }
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : fallback
}

export function readRuntimeSiteConfig(): DashboardSiteConfig {
  const raw = typeof window !== 'undefined'
    ? (window as typeof window & { __SITE_CONFIG__?: Partial<DashboardSiteConfig> }).__SITE_CONFIG__
    : undefined

  const author = raw?.author ?? {}

  return {
    name: normalizeString(raw?.name, DEFAULT_SITE_TITLE),
    title: normalizeString(raw?.title, normalizeString(raw?.name, DEFAULT_SITE_TITLE)),
    description: normalizeString(raw?.description, DEFAULT_SITE_DESCRIPTION),
    url: typeof raw?.url === 'string' ? raw.url : '',
    accentColor: normalizeString(raw?.accentColor, DEFAULT_SITE_ACCENT),
    logo: typeof raw?.logo === 'string' ? raw.logo : undefined,
    author: {
      name: typeof author.name === 'string' ? author.name : '',
      url: typeof author.url === 'string' ? author.url : undefined,
      avatar: typeof author.avatar === 'string' ? author.avatar : undefined,
    },
  }
}

export function resolveSiteTitle(config: DashboardSiteConfig): string {
  return config.title?.trim() || config.name?.trim() || DEFAULT_SITE_TITLE
}

/**
 * 与后端 getSiteConfig 的默认逻辑保持一致：
 * 自定义图标 → 作者头像 → 作者给定的默认头像。
 */
export function resolveSiteLogo(config: DashboardSiteConfig): string {
  const customLogo = normalizeSiteLogoUrl(config.logo)
  if (customLogo) {
    return customLogo
  }

  const authorAvatar = normalizeSiteLogoUrl(config.author?.avatar)
  return authorAvatar ?? DEFAULT_SITE_LOGO_URL
}

function guessFaviconType(url: string): string | undefined {
  const pathname = url.split(URL_SUFFIX_SEPARATOR, 1)[0]?.toLowerCase() ?? ''
  if (pathname.endsWith('.png')) return 'image/png'
  if (pathname.endsWith('.ico')) return 'image/x-icon'
  if (pathname.endsWith('.svg')) return 'image/svg+xml'
  if (pathname.endsWith('.jpg') || pathname.endsWith('.jpeg')) return 'image/jpeg'
  if (pathname.endsWith('.webp')) return 'image/webp'
  if (pathname.endsWith('.avif')) return 'image/avif'
  return undefined
}

interface FaviconLinkEntry {
  rel: string
  href: string
  type?: string
  sizes?: string
}

function buildFaviconLinkEntries(logoUrl: string | null): FaviconLinkEntry[] {
  if (!logoUrl) {
    return [
      { rel: 'apple-touch-icon', sizes: '180x180', href: '/static/web/apple-touch-icon.png' },
      { rel: 'icon', type: 'image/png', sizes: '32x32', href: '/static/web/favicon-32x32.png' },
      { rel: 'icon', type: 'image/png', sizes: '16x16', href: '/static/web/favicon-16x16.png' },
      { rel: 'manifest', href: '/static/web/site.webmanifest' },
      { rel: 'shortcut icon', href: '/static/web/favicon.ico' },
    ]
  }

  const uploaded = UPLOADED_LOGO_PATTERN.exec(logoUrl)
  if (uploaded) {
    const base = `/site-assets/logo/${uploaded[1]}`
    return [
      { rel: 'icon', type: 'image/png', sizes: '32x32', href: `${base}/32.png` },
      { rel: 'icon', type: 'image/png', sizes: '16x16', href: `${base}/16.png` },
      { rel: 'icon', type: 'image/png', sizes: '48x48', href: `${base}/48.png` },
      { rel: 'shortcut icon', type: 'image/x-icon', href: `${base}/favicon.ico` },
      { rel: 'apple-touch-icon', sizes: '180x180', href: `${base}/180.png` },
      { rel: 'manifest', href: SITE_MANIFEST_PATH },
    ]
  }

  const type = guessFaviconType(logoUrl)
  const icon: FaviconLinkEntry = { rel: 'icon', href: logoUrl }
  if (type) {
    icon.type = type
  }

  return [
    icon,
    { ...icon, rel: 'shortcut icon' },
    { rel: 'apple-touch-icon', href: logoUrl },
    { rel: 'manifest', href: SITE_MANIFEST_PATH },
  ]
}

function upsertMetaContent(name: string, content: string): void {
  const head = document.head
  if (!head) {
    return
  }

  let meta = head.querySelector<HTMLMetaElement>(`meta[name="${name}"]`)
  if (!meta) {
    meta = document.createElement('meta')
    meta.setAttribute('name', name)
    head.append(meta)
  }
  meta.setAttribute('content', content)
}

/**
 * 将站点品牌（favicon / PWA meta / 描述）实时应用到当前后台文档。
 * 服务端已经注入过一次，这里负责保存设置后无需刷新即可同步，
 * 以及在 SPA 内导航时保持一致。
 */
export function applySiteBranding(config: DashboardSiteConfig, siteTitle: string): void {
  if (typeof document === 'undefined') {
    return
  }

  const head = document.head
  if (!head) {
    return
  }

  const logo = resolveSiteLogo(config)

  for (const link of Array.from(head.querySelectorAll('link'))) {
    const rel = (link.getAttribute('rel') ?? '').trim().toLowerCase()
    if (FAVICON_LINK_RELS.has(rel)) {
      link.remove()
    }
  }

  for (const entry of buildFaviconLinkEntries(logo)) {
    const link = document.createElement('link')
    link.setAttribute('rel', entry.rel)
    link.setAttribute('href', entry.href)
    if (entry.type) link.setAttribute('type', entry.type)
    if (entry.sizes) link.setAttribute('sizes', entry.sizes)
    head.append(link)
  }

  for (const meta of Array.from(head.querySelectorAll('meta'))) {
    const name = (meta.getAttribute('name') ?? '').trim().toLowerCase()
    if (PWA_META_NAMES.includes(name)) {
      meta.remove()
    }
  }

  const accent = HEX_COLOR_PATTERN.test(config.accentColor?.trim() ?? '')
    ? config.accentColor.trim()
    : DEFAULT_THEME_COLOR
  const uploaded = UPLOADED_LOGO_PATTERN.exec(logo)
  const tileImage = uploaded ? `/site-assets/logo/${uploaded[1]}/192.png` : logo

  upsertMetaContent('theme-color', accent)
  upsertMetaContent('msapplication-TileColor', accent)
  upsertMetaContent('msapplication-TileImage', tileImage)
  upsertMetaContent('application-name', siteTitle)
  upsertMetaContent('apple-mobile-web-app-title', siteTitle)

  if (config.description?.trim()) {
    upsertMetaContent('description', config.description.trim())
  }
}
