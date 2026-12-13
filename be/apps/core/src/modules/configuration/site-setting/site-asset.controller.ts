import { Buffer } from 'node:buffer'

import { AllowPlaceholderTenant } from '@core/decorators/allow-placeholder.decorator'
import { SkipTenantGuard } from '@core/decorators/skip-tenant.decorator'
import { BizException, ErrorCode } from '@core/errors'
import { TenantRoles } from '@core/guards/roles.decorator'
import { ContextParam, Controller, createLogger, Get, Param, Post } from '@tsuki-hono/common'
import type { Context } from 'hono'
import { inject } from 'tsyringe'

import { SITE_LOGO_MAX_BYTES, SITE_LOGO_ROUTE_PREFIX, SiteAssetService } from './site-asset.service'
import { SiteSettingService } from './site-setting.service'

/** 允许的 multipart 额外开销（boundary、字段名等） */
const MULTIPART_OVERHEAD_BYTES = 256 * 1024

const IMMUTABLE_CACHE = 'public, max-age=31536000, immutable'
const MANIFEST_FILE_NAME = 'site.webmanifest'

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
   * 只保留一个动态段路由。
   *
   * manifest 也走这里：如果为它单独注册一条 `:hash/site.webmanifest`，
   * 会与 `:hash/:file` 形成同层竞争，谁生效取决于路由器注册顺序。
   *
   * 另注：本控制器依赖「业务路由先于 StaticWebModule 的 `/*` 注册」这一前提
   * （index.module.ts 里 StaticWebModule 被显式放在最后，注释为 "This must be last"）。
   * Hono 的路由是**按注册顺序**匹配的，若哪天调整了模块顺序，`/site-assets/*`
   * 会被静态资源通配拦成 404。
   */
  @Get(`${SITE_LOGO_ROUTE_PREFIX}/:hash/:file`)
  async getAsset(@ContextParam() context: Context, @Param('hash') hash: string, @Param('file') file: string) {
    if (file === MANIFEST_FILE_NAME) {
      return await this.buildManifest(context, hash)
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

  private async buildManifest(context: Context, hash: string): Promise<Response> {
    if (!this.siteAssetService.hasGeneratedVariants(hash)) {
      return notFoundResponse()
    }

    const config = await this.siteSettingService.getSiteConfig()
    const iconBase = `${SITE_LOGO_ROUTE_PREFIX}/${hash}`

    const manifest = {
      name: config.title || config.name || 'Gallery',
      short_name: config.name || config.title || 'Gallery',
      start_url: '/',
      display: 'standalone',
      background_color: '#000000',
      theme_color: config.accentColor || '#000000',
      icons: [
        { src: `${iconBase}/192.png`, sizes: '192x192', type: 'image/png' },
        { src: `${iconBase}/512.png`, sizes: '512x512', type: 'image/png' },
        { src: `${iconBase}/maskable-512.png`, sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ],
    }

    return new Response(JSON.stringify(manifest), {
      status: 200,
      headers: {
        'Content-Type': 'application/manifest+json; charset=utf-8',
        'Cache-Control': 'public, max-age=300',
      },
    })
  }
}
