import { generateId, authAccounts, authUsers, tenantMemberships } from '@afilmory/db'
import { DbAccessor } from '@core/database/database.provider'
import { BizException, ErrorCode } from '@core/errors'
import { DEFAULT_SITE_TIMEZONE, normalizeTimeZone } from '@core/helpers/timezone.helper'
import { AppStateService } from '@core/modules/app/app-state/app-state.service'
import { SiteRuntimeService } from '@core/modules/app/site-runtime.service'
import { SettingService } from '@core/modules/configuration/setting/setting.service'
import { TenantService } from '@core/modules/platform/tenant/tenant.service'
import { createLogger } from '@tsuki-hono/common'
import { hashPassword } from 'better-auth/crypto'
import { sql } from 'drizzle-orm'
import { injectable } from 'tsyringe'

const log = createLogger('Setup')

// 用固定 advisory lock 串行化并发初始化请求，避免两个请求同时通过「无用户」校验
const SETUP_ADVISORY_LOCK_KEY = 2026121512
const EMAIL_PATTERN = /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/
const USERNAME_PATTERN = /^[\w-]+$/
const MIN_PASSWORD_LENGTH = 8
const MAX_PASSWORD_LENGTH = 128
const CREDENTIAL_PROVIDER_ID = 'credential'

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase()
}

export interface SetupInput {
  email: string
  username: string
  password: string
  siteName: string
  timezone?: string | null
  siteUrl: string
}

export interface SetupResult {
  ok: boolean
  email: string
  username: string
  siteUrl: string
  timezone: string
}

export interface SetupStatus {
  initialized: boolean
}

@injectable()
export class SetupService {
  private initializedCache: boolean | null = null

  constructor(
    private readonly dbAccessor: DbAccessor,
    private readonly tenantService: TenantService,
    private readonly settingService: SettingService,
    private readonly appState: AppStateService,
    private readonly siteRuntime: SiteRuntimeService,
  ) {}

  async isInitialized(): Promise<boolean> {
    if (this.initializedCache !== null) {
      return this.initializedCache
    }
    const initialized = await this.hasAnyUser()
    this.initializedCache = initialized
    return initialized
  }

  async getStatus(): Promise<SetupStatus> {
    return { initialized: await this.isInitialized() }
  }

  private async hasAnyUser(): Promise<boolean> {
    const db = this.dbAccessor.get()
    const [row] = await db.select({ id: authUsers.id }).from(authUsers).limit(1)
    return Boolean(row)
  }

  async create(input: SetupInput): Promise<SetupResult> {
    const email = normalizeEmail(input.email)
    if (!EMAIL_PATTERN.test(email) || email.length > 254) {
      throw new BizException(ErrorCode.COMMON_BAD_REQUEST, { message: '请输入有效的邮箱地址。' })
    }

    const username = input.username.trim()
    if (!username || username.length > 32 || !USERNAME_PATTERN.test(username)) {
      throw new BizException(ErrorCode.COMMON_BAD_REQUEST, { message: '用户名只能包含字母、数字、下划线和短横线，且不超过 32 位。' })
    }

    const password = input.password ?? ''
    if (password.length < MIN_PASSWORD_LENGTH) {
      throw new BizException(ErrorCode.COMMON_BAD_REQUEST, { message: `密码至少需要 ${MIN_PASSWORD_LENGTH} 位。` })
    }
    if (password.length > MAX_PASSWORD_LENGTH) {
      throw new BizException(ErrorCode.COMMON_BAD_REQUEST, { message: '密码过长。' })
    }

    const siteName = input.siteName.trim()
    if (!siteName || siteName.length > 64) {
      throw new BizException(ErrorCode.COMMON_BAD_REQUEST, { message: '请输入不超过 64 个字符的站点名称。' })
    }

    const siteUrl = this.siteRuntime.normalizeSiteAddress(input.siteUrl)
    if (!siteUrl) {
      throw new BizException(ErrorCode.COMMON_BAD_REQUEST, { message: '请输入有效的站点访问地址（http:// 或 https://）。' })
    }
    if (!/^https?:\/\//i.test(siteUrl)) {
      throw new BizException(ErrorCode.COMMON_BAD_REQUEST, { message: '站点访问地址只支持 http 或 https 协议。' })
    }

    const timezoneInput = input.timezone?.trim() || DEFAULT_SITE_TIMEZONE
    const timezone = normalizeTimeZone(timezoneInput)
    if (!timezone) {
      throw new BizException(ErrorCode.COMMON_BAD_REQUEST, { message: '请选择有效的时区。' })
    }

    const rootTenant = await this.tenantService.ensureRootTenant()
    const tenantId = rootTenant.tenant.id
    const userId = generateId()
    const passwordHash = await hashPassword(password)
    const now = new Date().toISOString()
    const db = this.dbAccessor.get()

    await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(${SETUP_ADVISORY_LOCK_KEY})`)
      const [existing] = await tx.select({ id: authUsers.id }).from(authUsers).limit(1)
      if (existing) {
        throw new BizException(ErrorCode.COMMON_CONFLICT, { message: '站点已完成初始化，请直接登录。' })
      }

      await tx.insert(authUsers).values({
        id: userId,
        name: username,
        email,
        emailVerified: false,
        role: 'superadmin',
        username,
        displayUsername: username,
        createdAt: now,
        updatedAt: now,
      })

      await tx.insert(authAccounts).values({
        id: generateId(),
        accountId: userId,
        providerId: CREDENTIAL_PROVIDER_ID,
        userId,
        password: passwordHash,
        createdAt: now,
        updatedAt: now,
      })

      await tx.insert(tenantMemberships).values({
        tenantId,
        userId,
        role: 'owner',
        status: 'active',
        createdAt: now,
        updatedAt: now,
      })
    })

    await this.settingService.set('site.name', siteName, { tenantId })
    await this.settingService.set('site.title', siteName, { tenantId })
    await this.settingService.set('site.description', `A curated photo gallery by ${username} on Afilmory.`, { tenantId })
    await this.settingService.set('site.url', siteUrl, { tenantId })
    await this.settingService.set('site.timezone', timezone, { tenantId })
    await this.settingService.set('site.accentColor', '#86c9ae', { tenantId })

    await this.siteRuntime.applyTimezone(timezone)
    await this.siteRuntime.syncMinioPublicDomain(tenantId)
    await this.appState.markInitialized()

    this.initializedCache = true
    log.info(`Initial administrator account created (${email}); setup is now closed.`)

    return {
      ok: true,
      email,
      username,
      siteUrl,
      timezone,
    }
  }
}
