import { Buffer } from 'node:buffer'

import { AllowPlaceholderTenant } from '@core/decorators/allow-placeholder.decorator'
import { SkipTenantGuard } from '@core/decorators/skip-tenant.decorator'
import { BizException, ErrorCode } from '@core/errors'
import { TenantRoles } from '@core/guards/roles.decorator'
import { ContextParam, Controller, createLogger, Get, Param, Post } from '@tsuki-hono/common'
import type { Context } from 'hono'
import { inject } from 'tsyringe'

import {
  SITE_LOGO_MAX_BYTES,
  SITE_LOGO_ROUTE_PREFIX,
  SITE_MANIFEST_PATH,
  SiteAssetService,
} from './site-asset.service'
import { normalizeSiteLogoUrl } from './site-logo-url'
import { SiteSettingService } from './site-setting.service'

/** 允许的 multipart 额外开销（boundary、字段名等） */
const MULTIPART_OVERHEAD_BYTES = 256 * 1024

const IMMUTABLE_CACHE = 'public, max-age=31536000, immutable'
const MANIFEST_FILE_NAME = 'site.webmanifest'
const UPLOADED_LOGO_PATTERN = /^\/site-assets\/logo\/([a-f0-9]{12})\//
const HEX_COLOR_PATTERN = /^#(?:[0-9a-f]{3}){1,2}$/i
const URL_SUFFIX_SEPARATOR = /[?#]/
const DEFAULT_THEME_COLOR = '#0a0a0a'

/** 未配置站点图标时，manifest 里退回随包分发的默认图标 */
const DEFAULT_MANIFEST_ICONS = [
  { src: '/static/web/android-chrome-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
  { src: '/static/web/android-chrome-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
] as const

function resolveThemeColor(input: string | undefined): string {
  const value = input?.trim() ?? ''
  return HEX_COLOR_PATTERN.test(value) ? value : DEFAULT_THEME_COLOR
}

function guessImageMimeType(url: string): string | undefined {
  const pathname = url.split(URL_SUFFIX_SEPARATOR, 1)[0]?.toLowerCase() ?? ''
  if (pathname.endsWith('.png')) {
    return 'image/png'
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

  if (pathname.endsWith('.svg')) {
    return 'image/svg+xml'
  }

  return undefined
}

/**
 * 生成 PWA manifest。
 *
 * - `id` 与 `scope` 显式写死根路径：缺省时 Chrome 会用 start_url 推断，
 *   一旦以后 start_url 带查询串，同一站点会被识别成两个应用。
 * - 上传的图标能派生多尺寸，因此给出 192 / 512 / maskable 三档；
 *   手填外链无法派生，只能声明 `sizes: "any"` 让系统自己缩放。
 */
export function buildManifestPayload(config: {
  name?: string
  title?: string
  description?: string
  accentColor?: string
  logo?: string
}): Record<string, unknown> {
  const title = config.title?.trim() || config.name?.trim() || 'Gallery'
  const shortName = config.name?.trim() || title
  const description = config.description?.trim() || ''
  const logo = normalizeSiteLogoUrl(config.logo)
  const uploaded = logo ? UPLOADED_LOGO_PATTERN.exec(logo) : null

  let icons: ReadonlyArray<Record<string, string>>
  if (uploaded) {
    const base = `${SITE_LOGO_ROUTE_PREFIX}/${uploaded[1]}`
    icons = [
      { src: `${base}/192.png`, sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: `${base}/512.png`, sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: `${base}/maskable-512.png`, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ]
  }
  else if (logo) {
    const type = guessImageMimeType(logo)
    icons = [{ src: logo, sizes: 'any', ...(type ? { type } : {}) }]
  }
  else {
    icons = DEFAULT_MANIFEST_ICONS
  }

  return {
    id: '/',
    name: title,
    short_name: shortName,
    description: description || undefined,
    start_url: '/',
    scope: '/',
    display: 'standalone',
    display_override: ['standalone', 'minimal-ui'],
    orientation: 'any',
    background_color: DEFAULT_THEME_COLOR,
    theme_color: resolveThemeColor(config.accentColor),
    icons,
  }
}

function isBlobLike(value: unknown): value is { arrayBuffer: () => Promise<ArrayBuffer> } {
  return (
    typeof value === 'object'
    && value !== null
    && typeof (value as { arrayBuffer?: unknown }).arrayBuffer === 'function'
  )
}

function notFoundResponse(): Response {
  return new Response('Not Found', { status: 404, headers: { 'Content-Type': 'text/plain; charset=utf-8' } })
}

@Controller('site/logo')
@TenantRoles('admin')
export class SiteLogoUploadController {
  private readonly logger = createLogger(this.constructor.name)

  constructor(
    @inject(SiteAssetService) private readonly siteAssetService: SiteAssetService,
    @inject(SiteSettingService) private readonly siteSettingService: SiteSettingService,
  ) {}

  @Post('/')
  async upload(@ContextParam() context: Context) {
    const declaredLength = Number(context.req.header('content-length') ?? '0')
    if (Number.isFinite(declaredLength) && declaredLength > SITE_LOGO_MAX_BYTES + MULTIPART_OVERHEAD_BYTES) {
      throw new BizException(ErrorCode.COMMON_BAD_REQUEST, {
        message: `图标文件不能超过 ${Math.round(SITE_LOGO_MAX_BYTES / 1024 / 1024)} MB`,
      })
    }

    let form: FormData
    try {
      form = await context.req.raw.formData()
    }
    catch {
      throw new BizException(ErrorCode.COMMON_BAD_REQUEST, { message: '请求格式不正确，需要 multipart/form-data' })
    }

    const file = form.get('logo') ?? form.get('file')
    if (!isBlobLike(file)) {
      throw new BizException(ErrorCode.COMMON_BAD_REQUEST, { message: '未找到上传的图片文件' })
    }

    const buffer = Buffer.from(await file.arrayBuffer())
    const config = await this.siteSettingService.getSiteConfig()
    const result = await this.siteAssetService.saveLogo(buffer, {
      // apple-touch-icon / maskable 必须不透明，用站点主题色铺底观感更一致
      background: config.accentColor || '#ffffff',
    })

    this.logger.info('Site logo generated', {
      hash: result.hash,
      width: result.width,
      height: result.height,
    })

    return result
  }
}

@Controller({ bypassGlobalPrefix: true })
@SkipTenantGuard()
@AllowPlaceholderTenant()
export class SiteLogoServeController {
  constructor(
    @inject(SiteAssetService) private readonly siteAssetService: SiteAssetService,
    @inject(SiteSettingService) private readonly siteSettingService: SiteSettingService,
  ) {}

  /**
   * 固定地址的 PWA manifest。
   *
   * 不用 `:hash` 拼进 URL：图标换了以后旧 HTML 缓存里的 manifest 地址会失效，
   * 而 manifest 内容本来就是跟着当前配置走的，URL 稳定更利于浏览器缓存复用。
   */
  @Get(SITE_MANIFEST_PATH)
  async getManifest() {
    const config = await this.siteSettingService.getSiteConfig()
    return new Response(JSON.stringify(buildManifestPayload(config)), {
      status: 200,
      headers: {
        'Content-Type': 'application/manifest+json; charset=utf-8',
        'Cache-Control': 'public, max-age=300',
      },
    })
  }

  /**
   * 只保留一个动态段路由。
   *
   * 兼容旧版本注入的 `${base}/site.webmanifest`：内容同样按当前配置生成，
   * 因此滚动升级期间不会出现「旧页面拿旧图标」。
   *
   * 另注：本控制器依赖「业务路由先于 StaticWebModule 的 `/*` 注册」这一前提
   * （index.module.ts 里 StaticWebModule 被显式放在最后，注释为 "This must be last"）。
   * Hono 的路由是**按注册顺序**匹配的，若哪天调整了模块顺序，`/site-assets/*`
   * 会被静态资源通配拦成 404。
   */
  @Get(`${SITE_LOGO_ROUTE_PREFIX}/:hash/:file`)
  async getAsset(@Param('hash') hash: string, @Param('file') file: string) {
    if (file === MANIFEST_FILE_NAME) {
      return await this.getManifest()
    }

    const asset = await this.siteAssetService.readAsset(hash, file)
    if (!asset) {
      return notFoundResponse()
    }

    return new Response(new Uint8Array(asset.buffer), {
      status: 200,
      headers: {
        'Content-Type': asset.contentType,
        'Content-Length': String(asset.buffer.byteLength),
        'Cache-Control': IMMUTABLE_CACHE,
      },
    })
  }
}
