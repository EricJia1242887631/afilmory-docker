import { AppStateService } from '@core/modules/app/app-state/app-state.service'
import { STORAGE_ACTIVE_PROVIDER_SETTING_KEY, STORAGE_PROVIDERS_SETTING_KEY } from '@core/modules/configuration/setting/storage-provider.constants'
import { SettingService } from '@core/modules/configuration/setting/setting.service'
import { TenantService } from '@core/modules/platform/tenant/tenant.service'
import type { OnModuleInit } from '@tsuki-hono/common'
import { createLogger } from '@tsuki-hono/common'
import { injectable } from 'tsyringe'

import { RootAccountProvisioner } from '../platform/auth/root-account.service'

const log = createLogger('AppInitialization')
const MINIO_PROVIDER_ID = 'minio-local'

@injectable()
export class AppInitializationProvider implements OnModuleInit {
  constructor(
    private readonly appState: AppStateService,
    private readonly tenantService: TenantService,
    private readonly rootAccountProvisioner: RootAccountProvisioner,
    private readonly settingService: SettingService,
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

  private async ensureMinioStorage(rootTenantId: string): Promise<void> {
    const endpoint = process.env.AFILMORY_MINIO_ENDPOINT?.trim()
    if (!endpoint) {
      return
    }

    const providers = await this.settingService.getStorageProvidersRaw({ tenantId: rootTenantId })
    if (providers.some(provider => provider.id === MINIO_PROVIDER_ID)) {
      return
    }

    const bucket = process.env.AFILMORY_MINIO_BUCKET?.trim() || 'photos'
    const accessKeyId = process.env.AFILMORY_MINIO_ACCESS_KEY?.trim() || 'minioadmin'
    const secretAccessKey = process.env.AFILMORY_MINIO_SECRET_KEY?.trim() || 'minioadmin'
    const region = process.env.AFILMORY_MINIO_REGION?.trim() || 'us-east-1'

    const provider = {
      id: MINIO_PROVIDER_ID,
      name: '本地存储 (MinIO)',
      type: 's3',
      config: { endpoint, bucket, region, accessKeyId, secretAccessKey },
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
}
