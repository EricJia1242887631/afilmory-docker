import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

import { escapeJsonForScript } from '@afilmory/utils/escape-json-for-script'
import { SiteSettingService } from '@core/modules/configuration/site-setting/site-setting.service'
import { injectable } from 'tsyringe'

import { injectSiteIconLinks, injectSitePwaMeta } from './site-favicon'
import type { StaticAssetDocument } from './static-asset.service'
import { StaticAssetService } from './static-asset.service'
import { StaticAssetHostService } from './static-asset-host.service'

const MODULE_DIR = fileURLToPath(new URL('.', import.meta.url))

export const STATIC_DASHBOARD_BASENAME = '/platform'

const STATIC_DASHBOARD_ROUTE_SEGMENT = STATIC_DASHBOARD_BASENAME

const STATIC_DASHBOARD_ROOT_CANDIDATES = Array.from(
  new Set(
    [
      resolve(MODULE_DIR, '../../static/dashboard'),
      resolve(MODULE_DIR, '../../../../dashboard/dist'),
      resolve(process.cwd(), 'dist/static/dashboard'),
      resolve(process.cwd(), '../dist/static/dashboard'),
      resolve(process.cwd(), '../../dist/static/dashboard'),
      resolve(process.cwd(), '../../../dist/static/dashboard'),
      resolve(process.cwd(), 'static/dashboard'),
      resolve(process.cwd(), '../static/dashboard'),
      resolve(process.cwd(), '../../static/dashboard'),
      resolve(process.cwd(), '../../../static/dashboard'),
      resolve(process.cwd(), 'dashboard/dist'),
      resolve(process.cwd(), '../dashboard/dist'),
      resolve(process.cwd(), '../../dashboard/dist'),
      resolve(process.cwd(), '../../../dashboard/dist'),
      resolve(process.cwd(), 'be/apps/dashboard/dist'),
    ].filter((entry): entry is string => typeof entry === 'string' && entry.length > 0),
  ),
)

@injectable()
export class StaticDashboardService extends StaticAssetService {
  constructor(
    private readonly staticAssetHostService: StaticAssetHostService,
    private readonly siteSettingService: SiteSettingService,
  ) {
    super({
      routeSegment: STATIC_DASHBOARD_ROUTE_SEGMENT,
      rootCandidates: STATIC_DASHBOARD_ROOT_CANDIDATES,
      loggerName: 'StaticDashboardService',
      staticAssetHostResolver: (requestHost) => staticAssetHostService.getStaticAssetHost(requestHost),
      devBuildCommand: {
        command: 'pnpm --filter @afilmory/dashboard build',
      },
    })
  }

  protected override async decorateDocument(document: StaticAssetDocument): Promise<void> {
    this.injectBasenameScript(document)

    // 后台标签页 / 书签也用站点自己的图标，避免和前台割裂。
    // 读取配置失败不能连累登录页加载，因此整体降级为「只注入 basename」。
    try {
      const siteConfig = await this.siteSettingService.getSiteConfig()
      this.injectRuntimeSiteConfig(document, siteConfig)
      this.injectDocumentMetadata(document, siteConfig)
      injectSiteIconLinks(document, siteConfig.logo)
      injectSitePwaMeta(document, siteConfig)
    }
    catch (error) {
      this.logger.warn('Failed to inject site branding into dashboard shell', { error })
    }
  }

  private injectRuntimeSiteConfig(
    document: StaticAssetDocument,
    siteConfig: Awaited<ReturnType<SiteSettingService['getSiteConfig']>>,
  ): void {
    const head = document.head ?? document.querySelector('head')
    if (!head) {
      return
    }

    let script = document.querySelector<HTMLScriptElement>('#afilmory-site-config')
    if (!script) {
      script = document.createElement('script')
      script.id = 'afilmory-site-config'
      head.append(script)
    }

    const payload = escapeJsonForScript(JSON.stringify(siteConfig))
    script.textContent = `window.__SITE_CONFIG__ = ${payload};`
  }

  private injectDocumentMetadata(
    document: StaticAssetDocument,
    siteConfig: Awaited<ReturnType<SiteSettingService['getSiteConfig']>>,
  ): void {
    const title = siteConfig.title?.trim() || siteConfig.name?.trim()
    if (title) {
      const titleElement = document.querySelector('title')
      if (titleElement) {
        titleElement.textContent = title
      }
    }

    const description = siteConfig.description?.trim()
    if (!description) {
      return
    }

    const head = document.head ?? document.querySelector('head')
    if (!head) {
      return
    }

    let descriptionMeta = head.querySelector('meta[name="description"]')
    if (!descriptionMeta) {
      descriptionMeta = document.createElement('meta')
      descriptionMeta.setAttribute('name', 'description')
      head.append(descriptionMeta)
    }
    descriptionMeta.setAttribute('content', description)
  }

  private injectBasenameScript(document: StaticAssetDocument): void {
    const head = document.head ?? document.querySelector('head')
    if (!head) {
      return
    }

    const existing = document.querySelector<HTMLScriptElement>('#afilmory-dashboard-basename')
    if (existing) {
      existing.textContent = `window.__AFILMORY_DASHBOARD_BASENAME__ = ${JSON.stringify(STATIC_DASHBOARD_BASENAME)};`
      return
    }

    const script = document.createElement('script')
    script.type = 'text/javascript'
    script.id = 'afilmory-dashboard-basename'
    script.textContent = `window.__AFILMORY_DASHBOARD_BASENAME__ = ${JSON.stringify(STATIC_DASHBOARD_BASENAME)};`
    head.append(script)
  }
}
