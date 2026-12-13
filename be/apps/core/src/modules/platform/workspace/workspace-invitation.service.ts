import { createHash, randomBytes } from 'node:crypto'

import {
  authAccounts,
  authSessions,
  authUsers,
  generateId,
  tenantMemberships,
  tenants,
  workspaceInvitations,
} from '@afilmory/db'
import { DbAccessor } from '@core/database/database.provider'
import { BizException, ErrorCode } from '@core/errors'
import { hashPassword } from 'better-auth/crypto'
import { and, desc, eq, isNull, lt, sql } from 'drizzle-orm'
import { injectable } from 'tsyringe'

export type InviteRole = 'member' | 'admin'
export type InvitationState = 'valid' | 'expired' | 'accepted' | 'not-found'

export const INVITATION_TTL_DAYS = 7
export const INVITATION_MIN_PASSWORD_LENGTH = 8
/** 邀请链接里的随机 token 字节数；base64url 后 43 个字符，不可猜测 */
const INVITATION_TOKEN_BYTES = 32
const PASSWORD_MAX_LENGTH = 128
// 用 [^\s@.] 排除点号，避免 `a@b.c` 与 `a@b` + `.c` 两种切分方式造成回溯
const EMAIL_PATTERN = /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/
const CREDENTIAL_PROVIDER_ID = 'credential'
const TIMEZONE_SUFFIX_PATTERN = /(?:z|[+-]\d{2}:?\d{2})$/i

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase()
}

function hashInvitationToken(token: string): string {
  return createHash('sha256').update(token).digest('hex')
}

/**
 * `timestamp without time zone` 读回来是 `2026-12-20 12:28:46.652`，没有时区标记，
 * 浏览器按本地时间解析会偏移。expires_at 写入的是 UTC ISO，这里补上 Z 再转成
 * ISO 返回，前端 `new Date()` 才能算对剩余时间。
 */
function toIsoTimestamp(value: string): string {
  const normalized = value.includes('T') ? value : value.replace(' ', 'T')
  const zoned = TIMEZONE_SUFFIX_PATTERN.test(normalized) ? normalized : `${normalized}Z`
  const time = new Date(zoned).getTime()
  return Number.isNaN(time) ? value : new Date(time).toISOString()
}

function addDays(days: number): Date {
  const date = new Date()
  date.setUTCDate(date.getUTCDate() + days)
  return date
}

export interface InvitationSummary {
  id: string
  email: string
  role: InviteRole
  expiresAt: string
  createdAt: string
  invitedByName: string | null
  expired: boolean
}

export interface CreatedInvitation extends InvitationSummary {
  /** 明文 token，只在创建时返回一次，服务端只保留 sha256 */
  token: string
}

export interface InvitationDetail {
  state: InvitationState
  workspaceName: string | null
  workspaceSlug: string | null
  inviterName: string | null
  email: string | null
  role: InviteRole | null
  expiresAt: string | null
  /** 该邮箱是否已有可用的密码账号（有则让对方直接登录，不再设置密码） */
  accountExists: boolean
  /** 是否需要被邀请人设置密码（新账号，或老账号只有第三方登录） */
  requiresPassword: boolean
}

export interface AcceptInvitationInput {
  name?: string | null
  password?: string | null
}

export interface AcceptInvitationResult {
  tenantId: string
  workspaceSlug: string
  workspaceName: string
  /** true 表示账号已存在且已有密码，需要用户自行登录后再访问 */
  requiresSignIn: boolean
  userId: string
  email: string
}

@injectable()
export class WorkspaceInvitationService {
  constructor(private readonly dbAccessor: DbAccessor) {}

  async createInvitation(params: {
    tenantId: string
    inviterUserId: string
    email: string
    role: InviteRole
  }): Promise<CreatedInvitation> {
    const email = normalizeEmail(params.email)
    if (!EMAIL_PATTERN.test(email)) {
      throw new BizException(ErrorCode.COMMON_BAD_REQUEST, { message: '请输入有效的邮箱地址。' })
    }
    if (email.length > 254) {
      throw new BizException(ErrorCode.COMMON_BAD_REQUEST, { message: '邮箱地址过长。' })
    }

    const db = this.dbAccessor.get()

    const [inviter] = await db
      .select({ id: authUsers.id, email: authUsers.email, name: authUsers.name })
      .from(authUsers)
      .where(eq(authUsers.id, params.inviterUserId))
      .limit(1)

    if (!inviter) {
      throw new BizException(ErrorCode.AUTH_UNAUTHORIZED, { message: '登录状态已失效，请重新登录。' })
    }
    if (normalizeEmail(inviter.email) === email) {
      throw new BizException(ErrorCode.COMMON_BAD_REQUEST, { message: '不能邀请自己。' })
    }

    const [targetUser] = await db
      .select({ id: authUsers.id })
      .from(authUsers)
      .where(sql`lower(trim(${authUsers.email})) = ${email}`)
      .limit(1)

    if (targetUser) {
      const [existingMembership] = await db
        .select({ id: tenantMemberships.id, status: tenantMemberships.status })
        .from(tenantMemberships)
        .where(
          and(eq(tenantMemberships.tenantId, params.tenantId), eq(tenantMemberships.userId, targetUser.id)),
        )
        .limit(1)

      if (existingMembership?.status === 'active') {
        throw new BizException(ErrorCode.COMMON_CONFLICT, { message: '该邮箱已是本站成员。' })
      }
    }

    const token = randomBytes(INVITATION_TOKEN_BYTES).toString('base64url')
    const tokenHash = hashInvitationToken(token)
    const expiresAt = addDays(INVITATION_TTL_DAYS).toISOString()

    const created = await db.transaction(async (tx) => {
      // 同租户同邮箱只保留一条待接受邀请：旧链接立即失效
      await tx
        .delete(workspaceInvitations)
        .where(
          and(
            eq(workspaceInvitations.tenantId, params.tenantId),
            eq(workspaceInvitations.email, email),
            isNull(workspaceInvitations.acceptedAt),
          ),
        )

      const [invitation] = await tx
        .insert(workspaceInvitations)
        .values({
          tenantId: params.tenantId,
          email,
          role: params.role,
          tokenHash,
          invitedBy: params.inviterUserId,
          expiresAt,
        })
        .returning()

      if (!invitation) {
        throw new BizException(ErrorCode.COMMON_INTERNAL_SERVER_ERROR, { message: '创建邀请失败，请重试。' })
      }

      return invitation
    })

    return {
      id: created.id,
      email: created.email,
      role: created.role === 'admin' ? 'admin' : 'member',
      expiresAt: toIsoTimestamp(created.expiresAt),
      createdAt: created.createdAt,
      invitedByName: inviter.name,
      expired: false,
      token,
    }
  }

  /**
   * 顺带清理已过期的待接受邀请。
   *
   * 过期记录不删除也不会出错（校验时会判断），但会让成员页一直堆着
   * "7 天前过期"的行，且部分唯一索引会挡住同邮箱的新邀请——所以每次
   * 读列表时顺手清掉。
   */
  async listPendingInvitations(tenantId: string): Promise<InvitationSummary[]> {
    const db = this.dbAccessor.get()

    await db
      .delete(workspaceInvitations)
      .where(
        and(
          eq(workspaceInvitations.tenantId, tenantId),
          isNull(workspaceInvitations.acceptedAt),
          lt(workspaceInvitations.expiresAt, new Date().toISOString()),
        ),
      )

    const rows = await db
      .select({
        invitation: workspaceInvitations,
        inviterName: authUsers.name,
      })
      .from(workspaceInvitations)
      .leftJoin(authUsers, eq(workspaceInvitations.invitedBy, authUsers.id))
      .where(and(eq(workspaceInvitations.tenantId, tenantId), isNull(workspaceInvitations.acceptedAt)))
      .orderBy(desc(workspaceInvitations.createdAt))

    return rows.map(({ invitation, inviterName }) => ({
      id: invitation.id,
      email: invitation.email,
      role: invitation.role === 'admin' ? 'admin' : 'member',
      expiresAt: toIsoTimestamp(invitation.expiresAt),
      createdAt: invitation.createdAt,
      invitedByName: inviterName ?? null,
      expired: new Date(toIsoTimestamp(invitation.expiresAt)).getTime() <= Date.now(),
    }))
  }

  async revokeInvitation(tenantId: string, invitationId: string): Promise<void> {
    const db = this.dbAccessor.get()
    const deleted = await db
      .delete(workspaceInvitations)
      .where(
        and(
          eq(workspaceInvitations.id, invitationId),
          eq(workspaceInvitations.tenantId, tenantId),
          isNull(workspaceInvitations.acceptedAt),
        ),
      )
      .returning({ id: workspaceInvitations.id })

    if (deleted.length === 0) {
      throw new BizException(ErrorCode.COMMON_NOT_FOUND, { message: '该邀请不存在或已被使用。' })
    }
  }

  /**
   * 公开校验：只有持有 token 的人能看到这些信息。
   *
   * 不做租户上下文依赖——邀请链接可能在裸域名 / IP 上打开。
   */
  async resolveInvitation(token: string): Promise<InvitationDetail> {
    const empty: InvitationDetail = {
      state: 'not-found',
      workspaceName: null,
      workspaceSlug: null,
      inviterName: null,
      email: null,
      role: null,
      expiresAt: null,
      accountExists: false,
      requiresPassword: false,
    }

    const trimmed = token?.trim()
    if (!trimmed || trimmed.length > 128) {
      return empty
    }

    const db = this.dbAccessor.get()
    const [row] = await db
      .select({
        invitation: workspaceInvitations,
        workspaceName: tenants.name,
        workspaceSlug: tenants.slug,
        inviterName: authUsers.name,
      })
      .from(workspaceInvitations)
      .innerJoin(tenants, eq(workspaceInvitations.tenantId, tenants.id))
      .leftJoin(authUsers, eq(workspaceInvitations.invitedBy, authUsers.id))
      .where(eq(workspaceInvitations.tokenHash, hashInvitationToken(trimmed)))
      .limit(1)

    if (!row) {
      return empty
    }

    const { invitation } = row
    const account = await this.findAccountState(invitation.email)

    if (invitation.acceptedAt) {
      return {
        ...empty,
        state: 'accepted',
        workspaceName: row.workspaceName,
        workspaceSlug: row.workspaceSlug,
        email: invitation.email,
        role: invitation.role === 'admin' ? 'admin' : 'member',
      }
    }

    if (new Date(invitation.expiresAt).getTime() <= Date.now()) {
      return {
        ...empty,
        state: 'expired',
        workspaceName: row.workspaceName,
        workspaceSlug: row.workspaceSlug,
        email: invitation.email,
        role: invitation.role === 'admin' ? 'admin' : 'member',
        expiresAt: toIsoTimestamp(invitation.expiresAt),
      }
    }

    return {
      state: 'valid',
      workspaceName: row.workspaceName,
      workspaceSlug: row.workspaceSlug,
      inviterName: row.inviterName ?? null,
      email: invitation.email,
      role: invitation.role === 'admin' ? 'admin' : 'member',
      expiresAt: toIsoTimestamp(invitation.expiresAt),
      accountExists: account.exists,
      requiresPassword: !account.hasPassword,
    }
  }

  async acceptInvitation(token: string, input: AcceptInvitationInput): Promise<AcceptInvitationResult> {
    const detail = await this.resolveInvitation(token)
    if (detail.state === 'not-found') {
      throw new BizException(ErrorCode.COMMON_NOT_FOUND, { message: '邀请链接无效，请向管理员确认。' })
    }
    if (detail.state === 'expired') {
      throw new BizException(ErrorCode.COMMON_BAD_REQUEST, { message: '邀请链接已过期，请联系管理员重新邀请。' })
    }
    if (detail.state === 'accepted') {
      throw new BizException(ErrorCode.COMMON_CONFLICT, { message: '该邀请已被使用，请直接登录。' })
    }

    const invitationRow = await this.loadInvitationRow(token)
    if (!invitationRow) {
      throw new BizException(ErrorCode.COMMON_NOT_FOUND, { message: '邀请链接无效，请向管理员确认。' })
    }

    const email = normalizeEmail(invitationRow.email)
    const role: InviteRole = invitationRow.role === 'admin' ? 'admin' : 'member'
    const db = this.dbAccessor.get()
    const account = await this.findAccountState(email)

    // 已有密码的账号不改密码：对方用原密码登录即可，我们无权也不该覆盖
    let passwordHash: string | null = null
    if (!account.hasPassword) {
      const password = input.password ?? ''
      if (password.length < INVITATION_MIN_PASSWORD_LENGTH) {
        throw new BizException(ErrorCode.COMMON_BAD_REQUEST, {
          message: `密码至少需要 ${INVITATION_MIN_PASSWORD_LENGTH} 位。`,
        })
      }
      if (password.length > PASSWORD_MAX_LENGTH) {
        throw new BizException(ErrorCode.COMMON_BAD_REQUEST, { message: '密码过长。' })
      }
      passwordHash = await hashPassword(password)
    }

    const displayName = (input.name?.trim() || email.split('@')[0] || 'member').slice(0, 64)

    const userId = await db.transaction(async (tx) => {
      let resolvedUserId = account.userId

      if (!resolvedUserId) {
        resolvedUserId = generateId()
        await tx.insert(authUsers).values({
          id: resolvedUserId,
          name: displayName,
          email,
          emailVerified: false,
        })
      }

      if (passwordHash) {
        const [existingCredential] = await tx
          .select({ id: authAccounts.id })
          .from(authAccounts)
          .where(and(eq(authAccounts.userId, resolvedUserId), eq(authAccounts.providerId, CREDENTIAL_PROVIDER_ID)))
          .limit(1)

        if (existingCredential) {
          await tx
            .update(authAccounts)
            .set({ password: passwordHash, updatedAt: new Date().toISOString() })
            .where(eq(authAccounts.id, existingCredential.id))
        }
        else {
          await tx.insert(authAccounts).values({
            id: generateId(),
            accountId: resolvedUserId,
            providerId: CREDENTIAL_PROVIDER_ID,
            userId: resolvedUserId,
            password: passwordHash,
          })
        }
      }

      const [existingMembership] = await tx
        .select({ id: tenantMemberships.id })
        .from(tenantMemberships)
        .where(
          and(eq(tenantMemberships.tenantId, invitationRow.tenantId), eq(tenantMemberships.userId, resolvedUserId)),
        )
        .limit(1)

      if (existingMembership) {
        // 曾被移除的成员重新受邀：恢复成员身份并采用新角色
        await tx
          .update(tenantMemberships)
          .set({ role, status: 'active', updatedAt: new Date().toISOString() })
          .where(eq(tenantMemberships.id, existingMembership.id))
      }
      else {
        await tx.insert(tenantMemberships).values({
          tenantId: invitationRow.tenantId,
          userId: resolvedUserId,
          role,
          status: 'active',
        })
      }

      // accepted_at 为空才算成功：两个人同时点开同一链接时，只有一个能落库
      const accepted = await tx
        .update(workspaceInvitations)
        .set({
          acceptedAt: new Date().toISOString(),
          acceptedBy: resolvedUserId,
          updatedAt: new Date().toISOString(),
        })
        .where(and(eq(workspaceInvitations.id, invitationRow.id), isNull(workspaceInvitations.acceptedAt)))
        .returning({ id: workspaceInvitations.id })

      if (accepted.length === 0) {
        throw new BizException(ErrorCode.COMMON_CONFLICT, { message: '该邀请已被使用，请直接登录。' })
      }

      return resolvedUserId
    })

    return {
      tenantId: invitationRow.tenantId,
      workspaceSlug: detail.workspaceSlug ?? '',
      workspaceName: detail.workspaceName ?? '',
      requiresSignIn: !passwordHash,
      userId,
      email,
    }
  }

  /**
   * 登录后把会话的活跃空间指向刚加入的租户。
   *
   * 不这么做的话，被邀请人（尤其是本身已有其它空间的人）登录后会停在
   * 原来的空间，看不到新相册，会以为邀请没生效。
   */
  async pinActiveWorkspace(userId: string, tenantId: string): Promise<void> {
    const db = this.dbAccessor.get()
    await db
      .update(authSessions)
      .set({ activeTenantId: tenantId, updatedAt: new Date().toISOString() })
      .where(eq(authSessions.userId, userId))
  }

  private async loadInvitationRow(token: string) {
    const db = this.dbAccessor.get()
    const [row] = await db
      .select()
      .from(workspaceInvitations)
      .where(eq(workspaceInvitations.tokenHash, hashInvitationToken(token.trim())))
      .limit(1)
    return row ?? null
  }

  private async findAccountState(
    email: string,
  ): Promise<{ userId: string | null, exists: boolean, hasPassword: boolean }> {
    const db = this.dbAccessor.get()
    const [user] = await db
      .select({ id: authUsers.id })
      .from(authUsers)
      .where(sql`lower(trim(${authUsers.email})) = ${normalizeEmail(email)}`)
      .limit(1)

    if (!user) {
      return { userId: null, exists: false, hasPassword: false }
    }

    const [credential] = await db
      .select({ id: authAccounts.id, password: authAccounts.password })
      .from(authAccounts)
      .where(and(eq(authAccounts.userId, user.id), eq(authAccounts.providerId, CREDENTIAL_PROVIDER_ID)))
      .limit(1)

    return {
      userId: user.id,
      exists: true,
      hasPassword: Boolean(credential?.password),
    }
  }
}
