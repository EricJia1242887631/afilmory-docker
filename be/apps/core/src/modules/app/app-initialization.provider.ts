import { authUsers } from '@afilmory/db'
import { DbAccessor } from '@core/database/database.provider'
import { isValidTimeZone } from '@core/helpers/timezone.helper'
import { AppStateService } from '@core/modules/app/app-state/app-state.service'
import { STORAGE_ACTIVE_PROVIDER_SETTING_KEY, STORAGE_PROVIDERS_SETTING_KEY } from '@core/modules/configuration/setting/storage-provider.constants'
import { SettingService } from '@core/modules/configuration/setting/setting.service'
import { TenantService } from '@core/modules/platform/tenant/tenant.service'
import type { OnModuleInit } from '@tsuki-hono/common'
import { createLogger } from '@tsuki-hono/common'
import { sql } from 'drizzle-orm'
import { injectable } from 'tsyringe'

import { SiteRuntimeService } from './site-runtime.service'

const log = createLogger('AppInitialization')
const MINIO_PROVIDER_ID = 'minio-local'
const LEGACY_MINIO_ENDPOINT = 'http://127.0.0.1:9000'

@injectable()
export class AppInitializationProvider implements OnModuleInit {
  constructor(
    private readonly appState: AppStateService,
    private readonly tenantService: TenantService,
    private readonly settingService: SettingService,
    private readonly dbAccessor: DbAccessor,
    private readonly siteRuntime: SiteRuntimeService,
  ) {}

  async onModuleInit(): Promise<void> {
    const rootTenant = await this.tenantService.ensureRootTenant()
    const rootTenantId = rootTenant.tenant.id

    // 从旧版本环境变量迁移：站点地址（BETTER_AUTH_URL）与时区（TZ）。
    // 新部署不再需要这两个变量，值完全来自安装向导 / 后台设置。
    await this.migrateLegacyEnvSettings(rootTenantId)
    await this.ensureMinioStorage(rootTenantId)
    await this.siteRuntime.applySiteTimezoneFromSettings(rootTenantId)

    const hasUsers = await this.hasAnyUser()
    if (hasUsers) {
      // 老部署兼容：已存在账号即视为已完成初始化，补齐历史版本可能缺失的标记
      await this.appState.markInitialized()
      log.info('Existing accounts detected; setup wizard stays disabled.')
    }
    else {
      log.info(
        `No account exists yet. Open ${this.resolveSetupUrl()}/platform/setup to create the administrator account.`,
      )
    }

    if (process.env.AFILMORY_ADMIN_EMAIL || process.env.AFILMORY_ADMIN_PASSWORD || process.env.AFILMORY_ADMIN_USERNAME) {
      log.warn('AFILMORY_ADMIN_* variables are deprecated and ignored. Create the first account via /platform/setup.')
    }
  }

  private async hasAnyUser(): Promise<boolean> {
    const db = this.dbAccessor.get()
    const [row] = await db.select({ id: authUsers.id }).from(authUsers).limit(1)
    return Boolean(row)
  }

  private resolveSetupUrl(): string {
    const configured = process.env.BETTER_AUTH_URL?.trim()
    if (configured) {
      return configured.replace(/\/+$/, '')
    }
    const port = process.env.PORT?.trim() || '1841'
    return `http://localhost:${port}`
  }

  private async migrateLegacyEnvSettings(tenantId: string): Promise<void> {
    const [siteUrl, siteTimezone] = await Promise.all([
      this.settingService.get('site.url', { tenantId }),
      this.settingService.get('site.timezone', { tenantId }),
    ])

    const legacyUrl = process.env.BETTER_AUTH_URL?.trim()
    if (!siteUrl && legacyUrl) {
      const normalized = this.siteRuntime.normalizeSiteAddress(legacyUrl)
      if (normalized) {
        await this.settingService.set('site.url', normalized, { tenantId })
        log.info(`Migrated BETTER_AUTH_URL to site.url (${normalized}); the env var is no longer required.`)
      }
    }

    const legacyTimezone = process.env.TZ?.trim()
    if (!siteTimezone && isValidTimeZone(legacyTimezone)) {
      await this.settingService.set('site.timezone', legacyTimezone, { tenantId })
      log.info(`Migrated TZ to site.timezone (${legacyTimezone}); the env var is no longer required.`)
    }
  }

  private async ensureMinioStorage(rootTenantId: string): Promise<void> {
    const endpoint = process.env.AFILMORY_MINIO_ENDPOINT?.trim()
    if (!endpoint) {
      return
    }

    const bucket = process.env.AFILMORY_MINIO_BUCKET?.trim() || 'photos'
    const accessKeyId = process.env.AFILMORY_MINIO_ACCESS_KEY?.trim() || 'minioadmin'
    const secretAccessKey = process.env.AFILMORY_MINIO_SECRET_KEY?.trim() || 'minioadmin'
    const region = process.env.AFILMORY_MINIO_REGION?.trim() || 'us-east-1'
    const siteUrl = await this.siteRuntime.getSiteAddress(rootTenantId)
    const publicEndpoint = this.siteRuntime.resolveMinioPublicEndpoint(siteUrl)
    // customDomain 的分支是 `${customDomain}/${key}`，不含 bucket，所以这里要把 bucket 带上，
    // 才能拼出与 endpoint 分支一致的 http://host:9000/photos/xxx。
    const customDomain = publicEndpoint ? `${publicEndpoint}/${bucket}` : undefined

    const providers = await this.settingService.getStorageProvidersRaw({ tenantId: rootTenantId })
    const existing = providers.find(provider => provider.id === MINIO_PROVIDER_ID)

    if (existing) {
      if (customDomain && existing.config.customDomain !== customDomain) {
        // 只补自定义访问域名，保留用户可能已经改过的其它字段（如 access key）。
        const updated = providers.map((provider) => {
          if (provider.id !== MINIO_PROVIDER_ID) {
            return provider
          }
          return {
            ...provider,
            config: { ...provider.config, customDomain },
            updatedAt: new Date().toISOString(),
          }
        })

        await this.settingService.set(
          STORAGE_PROVIDERS_SETTING_KEY,
          JSON.stringify(updated),
          { tenantId: rootTenantId, isSensitive: true },
        )

        log.info(`MinIO public domain updated to ${customDomain}.`)
      }

      // 幂等：历史 manifest 里残留的 127.0.0.1 每次启动都尝试修一遍。
      if (publicEndpoint) {
        await this.rewriteLegacyStorageUrls(rootTenantId, publicEndpoint)
      }

      return
    }

    const provider = {
      id: MINIO_PROVIDER_ID,
      name: '本地存储 (MinIO)',
      type: 's3',
      config: {
        endpoint,
        bucket,
        accessKeyId,
        secretAccessKey,
        region,
        ...(customDomain ? { customDomain } : {}),
      },
    }

    await this.settingService.set(
      STORAGE_PROVIDERS_SETTING_KEY,
      JSON.stringify([...providers, provider]),
      { tenantId: rootTenantId, isSensitive: true },
    )

    const activeProviderId = await this.settingService.get(STORAGE_ACTIVE_PROVIDER_SETTING_KEY, { tenantId: rootTenantId })
    if (!activeProviderId || ![...providers, provider].some(item => item.id === activeProviderId)) {
      await this.settingService.set(
        STORAGE_ACTIVE_PROVIDER_SETTING_KEY,
        MINIO_PROVIDER_ID,
        { tenantId: rootTenantId, isSensitive: false },
      )
    }

    log.info(`MinIO storage provider (${MINIO_PROVIDER_ID}) configured for root tenant.`)
  }

  /**
   * 旧版本把容器内部的 http://127.0.0.1:9000 写进了每张照片的 manifest，
   * 前端优先读 manifest.thumbnailUrl，光换 provider 配置不会让这些历史记录变好。
   * 这里做一次幂等的前缀替换，避免用户重新上传已有照片。
   */
  private async rewriteLegacyStorageUrls(tenantId: string, publicEndpoint: string): Promise<void> {
    if (publicEndpoint.startsWith(LEGACY_MINIO_ENDPOINT)) {
      return
    }

    try {
      const db = this.dbAccessor.get()
      await db.execute(sql`
        update "photo_asset"
        set "manifest" = replace("manifest"::text, ${LEGACY_MINIO_ENDPOINT}, ${publicEndpoint})::jsonb
        where "tenant_id" = ${tenantId}
          and "manifest"::text like ${`%${LEGACY_MINIO_ENDPOINT}%`}
      `)
      log.info(`Rewrote legacy ${LEGACY_MINIO_ENDPOINT} URLs in photo manifests.`)
    }
    catch (error) {
      log.error(`Failed to rewrite legacy MinIO URLs: ${error instanceof Error ? error.message : String(error)}`)
    }
  }
}
