import { SITE_MANIFEST_PATH } from '@core/modules/configuration/site-setting/site-asset.service'
import { normalizeSiteLogoUrl } from '@core/modules/configuration/site-setting/site-logo-url'

import type { StaticAssetDocument } from './static-asset.service'

/**
 * 站点图标注入：前台相册页、后台管理页共用同一套规则。
 *
 * 之所以抽成独立模块：同一套图标声明要在四处 HTML 出口生效
 * （首页、照片详情页、首页 OG 注入、`/platform` 壳页），
 * 如果各自维护一份，很容易出现「前台换了图标、后台还是默认」的割裂。
 */

/** 需要整体替换的 link 族：重复注入会让浏览器继续用第一条（旧图标） */
export const FAVICON_LINK_RELS: ReadonlySet<string> = new Set([
  'icon',
  'shortcut icon',
  'apple-touch-icon',
  'apple-touch-icon-precomposed',
  'mask-icon',
  'manifest',
])

const DEFAULT_FAVICON_LINKS: ReadonlyArray<Record<string, string>> = [
  { rel: 'apple-touch-icon', sizes: '180x180', href: '/static/web/apple-touch-icon.png' },
  { rel: 'icon', type: 'image/png', sizes: '32x32', href: '/static/web/favicon-32x32.png' },
  { rel: 'icon', type: 'image/png', sizes: '16x16', href: '/static/web/favicon-16x16.png' },
  { rel: 'manifest', href: '/static/web/site.webmanifest' },
  { rel: 'shortcut icon', href: '/static/web/favicon.ico' },
]

const UPLOADED_LOGO_PATTERN = /^\/site-assets\/logo\/([a-f0-9]{12})\//
const URL_SUFFIX_SEPARATOR = /[?#]/
const HEX_COLOR_PATTERN = /^#(?:[0-9a-f]{3}){1,2}$/i
const DEFAULT_THEME_COLOR = '#0a0a0a'
const DEFAULT_TILE_IMAGE = '/static/web/android-chrome-192x192.png'

const PWA_META_NAMES = [
  'theme-color',
  'msapplication-tilecolor',
  'msapplication-tileimage',
  'application-name',
  'apple-mobile-web-app-title',
]

export interface SiteIconConfig {
  logo?: string | null
  accentColor?: string
  title?: string
  name?: string
}

function guessFaviconType(url: string): string | undefined {
  const pathname = url.split(URL_SUFFIX_SEPARATOR, 1)[0]?.toLowerCase() ?? ''
  if (pathname.endsWith('.png')) {
    return 'image/png'
  }

  if (pathname.endsWith('.ico')) {
    return 'image/x-icon'
  }

  if (pathname.endsWith('.svg')) {
    return 'image/svg+xml'
  }

  if (pathname.endsWith('.jpg') || pathname.endsWith('.jpeg')) {
    return 'image/jpeg'
  }

  if (pathname.endsWith('.webp')) {
    return 'image/webp'
  }

  if (pathname.endsWith('.avif')) {
    return 'image/avif'
  }

  return undefined
}

/**
 * 生成一整套图标声明，覆盖四个消费场景：
 *
 * 1. 浏览器标签页 —— 16 / 32 / 48 的 `icon`（48 给高分屏与部分 Linux 桌面）
 * 2. 老客户端（Windows 收藏夹、旧版抓取器）—— `shortcut icon` 指向 favicon.ico
 * 3. iOS 主屏 / Safari 收藏 —— `apple-touch-icon` 180（必须不透明，系统自己切圆角）
 * 4. PWA 安装与 Android 主屏 —— `manifest`（192 / 512 / maskable 由 manifest 声明）
 *
 * 手填外链无法在服务端派生多尺寸，只能把同一个地址同时用于上述所有 rel，
 * 由浏览器按需缩放；manifest 仍然注入，保证「可以安装」这件事不丢失。
 */
export function buildFaviconLinkEntries(logoUrl?: string | null): ReadonlyArray<Record<string, string>> {
  // 无效地址（含历史脏数据 "false"）按「未配置」处理，避免注入 href="false" 的 404 图标
  const normalized = normalizeSiteLogoUrl(logoUrl)
  if (!normalized) {
    return DEFAULT_FAVICON_LINKS
  }

  const uploaded = UPLOADED_LOGO_PATTERN.exec(normalized)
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

  const type = guessFaviconType(normalized)
  const icon: Record<string, string> = { rel: 'icon', href: normalized }
  if (type) {
    icon.type = type
  }

  return [
    icon,
    { ...icon, rel: 'shortcut icon' },
    { rel: 'apple-touch-icon', href: normalized },
    { rel: 'manifest', href: SITE_MANIFEST_PATH },
  ]
}

/**
 * 替换页面里全部图标 link。
 *
 * 上游实现是「rel 与 href 完全一致才跳过，否则追加」，而构建产物 index.html
 * 里本来就带 `<link rel="icon" href="/static/web/favicon-32x32.png">`。一旦站点
 * 配置了自定义图标，href 不同 → 追加一条新的，浏览器仍取第一条 → 表现为
 * 「后台换了图标但浏览器标签页不变」。所以这里先移除同族 link 再注入。
 */
export function injectSiteIconLinks(document: StaticAssetDocument, logoUrl?: string | null): void {
  const head = document.head
  if (!head) {
    return
  }

  for (const link of Array.from(head.querySelectorAll('link'))) {
    const rel = (link.getAttribute('rel') ?? '').trim().toLowerCase()
    if (FAVICON_LINK_RELS.has(rel)) {
      link.remove()
    }
  }

  for (const linkAttrs of buildFaviconLinkEntries(logoUrl)) {
    const linkElement = document.createElement('link')
    for (const [name, value] of Object.entries(linkAttrs)) {
      linkElement.setAttribute(name, value)
    }
    head.append(linkElement)
  }
}

/**
 * 注入 PWA / 主屏 / 磁贴相关的 meta。
 *
 * 同样是「先删同族再写」：上游 index.html 自带一条
 * `apple-mobile-web-app-title`，如果只追加就会留下两条，浏览器取第一条。
 *
 * `theme-color` 决定 Android Chrome 地址栏与 PWA 状态栏的底色，
 * `msapplication-TileImage` 决定 Windows「固定到开始屏幕」的磁贴图。
 */
export function injectSitePwaMeta(document: StaticAssetDocument, config: SiteIconConfig): void {
  const head = document.head
  if (!head) {
    return
  }

  const configuredAccent = config.accentColor?.trim() ?? ''
  const accent = HEX_COLOR_PATTERN.test(configuredAccent) ? configuredAccent : DEFAULT_THEME_COLOR
  const logo = normalizeSiteLogoUrl(config.logo)
  const uploaded = logo ? UPLOADED_LOGO_PATTERN.exec(logo) : null
  const tileImage = uploaded ? `/site-assets/logo/${uploaded[1]}/192.png` : (logo ?? DEFAULT_TILE_IMAGE)
  const appName = config.title?.trim() || config.name?.trim() || ''

  const entries: Array<[string, string]> = [
    ['theme-color', accent],
    ['msapplication-TileColor', accent],
    ['msapplication-TileImage', tileImage],
  ]

  if (appName) {
    entries.push(['application-name', appName], ['apple-mobile-web-app-title', appName])
  }

  for (const meta of Array.from(head.querySelectorAll('meta'))) {
    const name = (meta.getAttribute('name') ?? '').trim().toLowerCase()
    if (PWA_META_NAMES.includes(name)) {
      meta.remove()
    }
  }

  for (const [name, content] of entries) {
    const element = document.createElement('meta')
    element.setAttribute('name', name)
    element.setAttribute('content', content)
    head.append(element)
  }
}
