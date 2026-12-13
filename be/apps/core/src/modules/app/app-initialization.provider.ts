import { DbAccessor } from '@core/database/database.provider'
import { AppStateService } from '@core/modules/app/app-state/app-state.service'
import { STORAGE_ACTIVE_PROVIDER_SETTING_KEY, STORAGE_PROVIDERS_SETTING_KEY } from '@core/modules/configuration/setting/storage-provider.constants'
import { SettingService } from '@core/modules/configuration/setting/setting.service'
import { TenantService } from '@core/modules/platform/tenant/tenant.service'
import type { OnModuleInit } from '@tsuki-hono/common'
import { createLogger } from '@tsuki-hono/common'
import { sql } from 'drizzle-orm'
import { injectable } from 'tsyringe'

import { RootAccountProvisioner } from '../platform/auth/root-account.service'

const log = createLogger('AppInitialization')
const MINIO_PROVIDER_ID = 'minio-local'
const DEFAULT_MINIO_PUBLIC_PORT = '9000'
const LEGACY_MINIO_ENDPOINT = 'http://127.0.0.1:9000'

@injectable()
export class AppInitializationProvider implements OnModuleInit {
  constructor(
    private readonly appState: AppStateService,
    private readonly tenantService: TenantService,
    private readonly rootAccountProvisioner: RootAccountProvisioner,
    private readonly settingService: SettingService,
    private readonly dbAccessor: DbAccessor,
  ) {}

  async onModuleInit(): Promise<void> {
    const rootTenant = await this.tenantService.ensureRootTenant()
    await this.ensureMinioStorage(rootTenant.tenant.id)
    const initialized = await this.appState.isInitialized()

    if (!initialized) {
      log.info('Application not initialized. Provisioning root tenant and superadmin account...')
      await this.rootAccountProvisioner.ensureRootAccount(rootTenant.tenant.id)
      await this.appState.markInitialized()
      log.info('Application initialization completed.')
      return
    }

    await this.rootAccountProvisioner.ensureRootAccount(rootTenant.tenant.id)
  }

  /**
   * 推导浏览器可访问的 MinIO 地址。
   *
   * S3 SDK 走的是容器内部 endpoint（127.0.0.1:9000），但同一个 endpoint 也被用来
   * 拼接照片的公网 URL。若不做区分，前端会拿到 http://127.0.0.1:9000/photos/xxx，
   * 浏览器请求的是用户自己的电脑，图片和直方图必然加载失败。
   */
  private resolveMinioPublicEndpoint(): string | null {
    const explicit = process.env.AFILMORY_MINIO_PUBLIC_ENDPOINT?.trim()
    if (explicit) {
      return explicit.replace(/\/+$/, '')
    }

    const siteUrl = process.env.BETTER_AUTH_URL?.trim()
    if (!siteUrl) {
      return null
    }

    try {
      const parsed = new URL(siteUrl)
      const port = process.env.AFILMORY_MINIO_PUBLIC_PORT?.trim() || DEFAULT_MINIO_PUBLIC_PORT
      // MinIO 自身不跑 TLS，这里固定 http。若站点是 https，浏览器会拦截混合内容，
      // 需要显式设置 AFILMORY_MINIO_PUBLIC_ENDPOINT 指向一个 https 的存储入口。
      return `http://${parsed.hostname}:${port}`
    }
    catch {
      return null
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
    const publicEndpoint = this.resolveMinioPublicEndpoint()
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
        region,
        accessKeyId,
        secretAccessKey,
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
