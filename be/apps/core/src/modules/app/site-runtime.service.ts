import { DbAccessor, runWithDbContext } from '@core/database/database.provider'
import { isValidTimeZone } from '@core/helpers/timezone.helper'
import { SettingService } from '@core/modules/configuration/setting/setting.service'
import { STORAGE_PROVIDERS_SETTING_KEY } from '@core/modules/configuration/setting/storage-provider.constants'
import type { OnModuleDestroy, OnModuleInit } from '@tsuki-hono/common'
import { createLogger } from '@tsuki-hono/common'
import { EventEmitterService } from '@tsuki-hono/event-emitter'
import { sql } from 'drizzle-orm'
import { injectable } from 'tsyringe'

const log = createLogger('SiteRuntime')

const MINIO_PROVIDER_ID = 'minio-local'
const DEFAULT_MINIO_PUBLIC_PORT = '9000'

/**
 * 站点运行时的两项「零环境变量」能力：
 * 1. 对外访问地址（site.url）→ 登录信任来源、MinIO 图片对外地址；
 * 2. 站点时区（site.timezone）→ Node 进程时区（日志 / 本地格式化）与
 *    PostgreSQL 会话时区（`timestamp` 列存的是墙钟，写入值取决于会话时区）。
 *
 * 值都存在站点设置里，安装向导与后台「站点设置」共同读写，改完立刻生效。
 */
@injectable()
export class SiteRuntimeService implements OnModuleInit, OnModuleDestroy {
  private lastAppliedTimezone: string | null = null

  constructor(
    private readonly settingService: SettingService,
    private readonly dbAccessor: DbAccessor,
    private readonly eventEmitter: EventEmitterService,
  ) {}

  async onModuleInit(): Promise<void> {
    this.eventEmitter.on('setting.updated', this.handleSettingMutated)
    this.eventEmitter.on('setting.deleted', this.handleSettingMutated)
  }

  async onModuleDestroy(): Promise<void> {
    this.eventEmitter.off('setting.updated', this.handleSettingMutated)
    this.eventEmitter.off('setting.deleted', this.handleSettingMutated)
  }

  private readonly handleSettingMutated = (event: { tenantId: string, key: string, value?: string }) => {
    const { tenantId, key, value } = event
    if (key === 'site.timezone') {
      // 直接用事件里的新值：请求通常包在租户隔离事务里，换连接读取时事务尚未提交
      if (typeof value === 'string') {
        void this.applyTimezone(value)
      }
      return
    }
    if (key === 'site.url') {
      const siteUrl = typeof value === 'string' ? this.normalizeSiteAddress(value) : null
      // 脱离请求的数据库事务上下文，避免异步任务复用已结束的事务连接
      void runWithDbContext(() => this.syncMinioPublicDomain(tenantId, siteUrl))
    }
  }

  /** 读取数据库里的站点对外地址，不含环境变量兜底 */
  async getSiteAddress(tenantId: string): Promise<string | null> {
    try {
      const value = await this.settingService.get('site.url', { tenantId })
      return this.normalizeSiteAddress(value)
    }
    catch (error) {
      log.warn(`Failed to read site.url: ${String(error)}`)
      return null
    }
  }

  normalizeSiteAddress(value: string | null | undefined): string | null {
    const trimmed = value?.trim()
    if (!trimmed) {
      return null
    }
    try {
      const parsed = new URL(trimmed)
      return `${parsed.protocol}//${parsed.host}`
    }
    catch {
      return null
    }
  }

  /**
   * 浏览器可访问的 MinIO 地址。
   * 显式设置 AFILMORY_MINIO_PUBLIC_ENDPOINT 时以它为准（宿主机 9000 被占用改端口，
   * 或反代暴露独立存储入口）；否则按站点地址的主机名 + 9000 推导。
   */
  resolveMinioPublicEndpoint(siteUrl: string | null): string | null {
    const explicit = process.env.AFILMORY_MINIO_PUBLIC_ENDPOINT?.trim()
    if (explicit) {
      return explicit.replace(/\/+$/, '')
    }

    const candidate = siteUrl?.trim() || process.env.BETTER_AUTH_URL?.trim()
    if (!candidate) {
      return null
    }

    try {
      const parsed = new URL(candidate)
      const port = process.env.AFILMORY_MINIO_PUBLIC_PORT?.trim() || DEFAULT_MINIO_PUBLIC_PORT
      // MinIO 自身不跑 TLS，这里固定 http。若站点是 https，浏览器会拦截混合内容，
      // 需要显式设置 AFILMORY_MINIO_PUBLIC_ENDPOINT 指向一个 https 的存储入口。
      return `http://${parsed.hostname}:${port}`
    }
    catch {
      return null
    }
  }

  /** 同步内置 MinIO 存储提供者的自定义访问域名（照片 URL 前缀） */
  async syncMinioPublicDomain(tenantId: string, siteUrlOverride?: string | null): Promise<void> {
    try {
      const siteUrl = siteUrlOverride !== undefined ? siteUrlOverride : await this.getSiteAddress(tenantId)
      const publicEndpoint = this.resolveMinioPublicEndpoint(siteUrl)
      if (!publicEndpoint) {
        return
      }

      const bucket = process.env.AFILMORY_MINIO_BUCKET?.trim() || 'photos'
      const customDomain = `${publicEndpoint}/${bucket}`
      const providers = await this.settingService.getStorageProvidersRaw({ tenantId })
      const existing = providers.find(provider => provider.id === MINIO_PROVIDER_ID)
      if (!existing || existing.config.customDomain === customDomain) {
        return
      }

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

      await this.settingService.set(STORAGE_PROVIDERS_SETTING_KEY, JSON.stringify(updated), {
        tenantId,
        isSensitive: true,
      })
      log.info(`MinIO public domain updated to ${customDomain}.`)
    }
    catch (error) {
      log.error(`Failed to sync MinIO public domain: ${error instanceof Error ? error.message : String(error)}`)
    }
  }

  async applySiteTimezoneFromSettings(tenantId: string): Promise<void> {
    try {
      const stored = await this.settingService.get('site.timezone', { tenantId })
      if (isValidTimeZone(stored)) {
        await this.applyTimezone(stored)
      }
    }
    catch (error) {
      log.warn(`Failed to read site.timezone: ${String(error)}`)
    }
  }

  /**
   * 应用站点时区：Node 进程（日志、本地时间格式化）+ PostgreSQL
   * （ALTER SYSTEM 持久化到 /data/postgres，重启后仍生效；新连接按会话时区运行）。
   */
  async applyTimezone(timeZone: string): Promise<void> {
    if (!isValidTimeZone(timeZone)) {
      return
    }
    const normalized = timeZone.trim()
    if (this.lastAppliedTimezone === normalized && process.env.TZ === normalized) {
      return
    }

    process.env.TZ = normalized
    const previous = this.lastAppliedTimezone
    this.lastAppliedTimezone = normalized

    try {
      // 独立连接 + 自动提交：ALTER SYSTEM 不能在事务块内执行，也不能复用请求事务的连接
      await runWithDbContext(async () => {
        const db = this.dbAccessor.get()
        // isValidTimeZone 只允许 [A-Za-z0-9_+/-] 字符，不存在注入面
        await db.execute(sql.raw(`ALTER SYSTEM SET timezone TO '${normalized}'`))
        await db.execute(sql`SELECT pg_reload_conf()`)
      })
      log.info(`Site timezone applied: ${normalized}`)
    }
    catch (error) {
      if (this.lastAppliedTimezone === normalized) {
        this.lastAppliedTimezone = previous
      }
      log.error(`Failed to apply PostgreSQL timezone "${normalized}": ${error instanceof Error ? error.message : String(error)}`)
    }
  }
}
