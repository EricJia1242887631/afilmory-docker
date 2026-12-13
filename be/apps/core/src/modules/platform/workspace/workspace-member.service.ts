import { authSessions, authUsers, tenantMemberships } from '@afilmory/db'
import { DbAccessor } from '@core/database/database.provider'
import { BizException, ErrorCode } from '@core/errors'
import { and, asc, eq } from 'drizzle-orm'
import { injectable } from 'tsyringe'

import type { InviteRole } from './workspace-invitation.service'

export interface WorkspaceMemberSummary {
  id: string
  userId: string
  name: string
  email: string
  image: string | null
  role: 'member' | 'admin' | 'owner'
  status: 'active' | 'suspended'
  joinedAt: string
}

@injectable()
export class WorkspaceMemberService {
  constructor(private readonly dbAccessor: DbAccessor) {}

  async listMembers(tenantId: string): Promise<WorkspaceMemberSummary[]> {
    const db = this.dbAccessor.get()
    const rows = await db
      .select({
        id: tenantMemberships.id,
        userId: tenantMemberships.userId,
        role: tenantMemberships.role,
        status: tenantMemberships.status,
        joinedAt: tenantMemberships.createdAt,
        name: authUsers.name,
        email: authUsers.email,
        image: authUsers.image,
      })
      .from(tenantMemberships)
      .innerJoin(authUsers, eq(tenantMemberships.userId, authUsers.id))
      .where(eq(tenantMemberships.tenantId, tenantId))
      .orderBy(asc(tenantMemberships.createdAt))

    return rows
  }

  async updateMemberRole(params: {
    tenantId: string
    membershipId: string
    role: InviteRole
    actorUserId: string
  }): Promise<WorkspaceMemberSummary> {
    const membership = await this.getMembershipOrThrow(params.tenantId, params.membershipId)

    // 所有权的转移必须是显式操作：这里只允许在 admin / member 之间调整，
    // 既不能把 owner 降级，也不能凭空造出第二个 owner（会撞唯一索引）。
    if (membership.role === 'owner') {
      throw new BizException(ErrorCode.COMMON_FORBIDDEN, { message: '不能修改空间所有者的角色。' })
    }
    if (membership.userId === params.actorUserId) {
      throw new BizException(ErrorCode.COMMON_BAD_REQUEST, { message: '不能修改自己的角色。' })
    }

    const db = this.dbAccessor.get()
    const [updated] = await db
      .update(tenantMemberships)
      .set({ role: params.role, updatedAt: new Date().toISOString() })
      .where(eq(tenantMemberships.id, membership.id))
      .returning({ id: tenantMemberships.id })

    if (!updated) {
      throw new BizException(ErrorCode.COMMON_NOT_FOUND, { message: '该成员不存在。' })
    }

    const members = await this.listMembers(params.tenantId)
    const result = members.find(member => member.id === membership.id)
    if (!result) {
      throw new BizException(ErrorCode.COMMON_INTERNAL_SERVER_ERROR, { message: '更新成员角色后读取失败。' })
    }
    return result
  }

  /**
   * 移除成员并立刻让其会话失效。
   *
   * 只删 membership 是不够的：对方浏览器里那枚 cookie 仍然有效，能继续
   * 读写这个空间。所以同时清掉「活跃空间指向本租户」的会话，强制其重新登录。
   */
  async removeMember(params: {
    tenantId: string
    membershipId: string
    actorUserId: string
  }): Promise<{ revokedSessions: number }> {
    const membership = await this.getMembershipOrThrow(params.tenantId, params.membershipId)

    if (membership.role === 'owner') {
      throw new BizException(ErrorCode.COMMON_FORBIDDEN, { message: '不能移除空间所有者。' })
    }
    if (membership.userId === params.actorUserId) {
      throw new BizException(ErrorCode.COMMON_BAD_REQUEST, { message: '不能移除自己。' })
    }

    const db = this.dbAccessor.get()
    return await db.transaction(async (tx) => {
      await tx.delete(tenantMemberships).where(eq(tenantMemberships.id, membership.id))

      const revoked = await tx
        .delete(authSessions)
        .where(and(eq(authSessions.userId, membership.userId), eq(authSessions.activeTenantId, params.tenantId)))
        .returning({ id: authSessions.id })

      return { revokedSessions: revoked.length }
    })
  }

  private async getMembershipOrThrow(tenantId: string, membershipId: string) {
    const db = this.dbAccessor.get()
    const [membership] = await db
      .select({
        id: tenantMemberships.id,
        userId: tenantMemberships.userId,
        role: tenantMemberships.role,
      })
      .from(tenantMemberships)
      .where(and(eq(tenantMemberships.id, membershipId), eq(tenantMemberships.tenantId, tenantId)))
      .limit(1)

    if (!membership) {
      throw new BizException(ErrorCode.COMMON_NOT_FOUND, { message: '该成员不存在。' })
    }

    return membership
  }
}
