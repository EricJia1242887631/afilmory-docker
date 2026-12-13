import { isSecureRequest } from '@core/context/http-context.helper'
import type { HttpContextAuth } from '@core/context/http-context.values'
import { AllowPlaceholderTenant } from '@core/decorators/allow-placeholder.decorator'
import { SkipTenantGuard } from '@core/decorators/skip-tenant.decorator'
import { BizException, ErrorCode } from '@core/errors'
import { TenantRoles } from '@core/guards/roles.decorator'
import { requireTenantContext } from '@core/modules/platform/tenant/tenant.context'
import { Body, ContextParam, Controller, createZodSchemaDto, Delete, Get, HttpContext, Param, Patch, Post } from '@tsuki-hono/common'
import type { Context } from 'hono'
import { z } from 'zod'

import { INVITATION_TTL_DAYS, WorkspaceInvitationService } from './workspace-invitation.service'
import { WorkspaceMemberService } from './workspace-member.service'

const inviteRoleSchema = z.enum(['member', 'admin'])

const createInvitationSchema = z.object({
  email: z.string().trim().min(1, { message: '请输入邮箱地址。' }).max(254),
  role: inviteRoleSchema.default('member'),
})

class CreateInvitationDto extends createZodSchemaDto(createInvitationSchema) {}

const acceptInvitationSchema = z.object({
  name: z.string().trim().max(64).optional(),
  password: z.string().max(128).optional(),
})

class AcceptInvitationDto extends createZodSchemaDto(acceptInvitationSchema) {}

const updateMemberRoleSchema = z.object({
  role: inviteRoleSchema,
})

class UpdateMemberRoleDto extends createZodSchemaDto(updateMemberRoleSchema) {}

function getActorUserId(): string {
  const auth = HttpContext.getValue('auth') as HttpContextAuth | undefined
  const userId = auth?.user?.id
  if (!userId) {
    throw new BizException(ErrorCode.AUTH_UNAUTHORIZED, { message: '登录状态已失效，请重新登录。' })
  }
  return userId
}

/**
 * 用当前请求的 Host 拼邀请链接。
 *
 * 不能用 BETTER_AUTH_URL：内网 IP、自定义端口、反代域名三者经常不一致，
 * 拼出来的链接往往是对方打不开的那个。用请求本身携带的 Host 最贴近
 * 「管理员此刻正在用的地址」，并且 x-forwarded-* 头也已覆盖反代场景。
 */
function resolveRequestOrigin(context: Context): string {
  const forwardedHost = context.req.header('x-forwarded-host')?.split(',')[0]?.trim()
  const host = forwardedHost || context.req.header('host')?.trim()
  const protocol = isSecureRequest(context) ? 'https' : 'http'
  if (host) {
    return `${protocol}://${host}`
  }
  return new URL(context.req.url).origin
}

/** 后台 SPA 挂在 /platform 下（basename），邀请页也在其中 */
const DASHBOARD_BASE_PATH = '/platform'

function buildInviteUrl(origin: string, token: string): string {
  return `${origin}${DASHBOARD_BASE_PATH}/invite/${token}`
}

@Controller('workspace')
export class WorkspaceController {
  constructor(
    private readonly invitations: WorkspaceInvitationService,
    private readonly members: WorkspaceMemberService,
  ) {}

  @Get('/members')
  @TenantRoles('member')
  async listMembers() {
    const tenant = requireTenantContext()
    const [list, pending] = await Promise.all([
      this.members.listMembers(tenant.tenant.id),
      this.invitations.listPendingInvitations(tenant.tenant.id),
    ])
    return { members: list, invitations: pending }
  }

  @Post('/invitations')
  @TenantRoles('admin')
  async createInvitation(@ContextParam() context: Context, @Body() body: CreateInvitationDto) {
    const tenant = requireTenantContext()
    const created = await this.invitations.createInvitation({
      tenantId: tenant.tenant.id,
      inviterUserId: getActorUserId(),
      email: body.email,
      role: body.role,
    })

    return {
      invitation: {
        id: created.id,
        email: created.email,
        role: created.role,
        expiresAt: created.expiresAt,
        createdAt: created.createdAt,
        invitedByName: created.invitedByName,
        expired: created.expired,
      },
      inviteUrl: buildInviteUrl(resolveRequestOrigin(context), created.token),
      expiresInDays: INVITATION_TTL_DAYS,
    }
  }

  @Delete('/invitations/:invitationId')
  @TenantRoles('admin')
  async revokeInvitation(@Param('invitationId') invitationId: string) {
    const tenant = requireTenantContext()
    await this.invitations.revokeInvitation(tenant.tenant.id, invitationId)
    return { revoked: true }
  }

  @Patch('/members/:membershipId')
  @TenantRoles('admin')
  async updateMemberRole(@Param('membershipId') membershipId: string, @Body() body: UpdateMemberRoleDto) {
    const tenant = requireTenantContext()
    const member = await this.members.updateMemberRole({
      tenantId: tenant.tenant.id,
      membershipId,
      role: body.role,
      actorUserId: getActorUserId(),
    })
    return { member }
  }

  @Delete('/members/:membershipId')
  @TenantRoles('admin')
  async removeMember(@Param('membershipId') membershipId: string) {
    const tenant = requireTenantContext()
    const result = await this.members.removeMember({
      tenantId: tenant.tenant.id,
      membershipId,
      actorUserId: getActorUserId(),
    })
    return { removed: true, revokedSessions: result.revokedSessions }
  }
}

/**
 * 邀请链接的公开入口。
 *
 * 单独用 `invite-links` 前缀而不是复用 `invitations`，是为了彻底避开
 * Hono 的路由同层竞争：`:id` 会把 `token` 当成邀请 ID 吞掉。
 *
 * `@SkipTenantGuard` 是必需的：链接经常在裸域名 / IP / 自定义端口上打开，
 * 这些 host 解析不出租户，走默认守卫会直接 401/403，链接永远打不开。
 */
@Controller('workspace/invite-links')
@SkipTenantGuard()
@AllowPlaceholderTenant()
export class WorkspaceInviteLinkController {
  constructor(private readonly invitations: WorkspaceInvitationService) {}

  @Get('/:token')
  async resolve(@Param('token') token: string) {
    return await this.invitations.resolveInvitation(token)
  }

  @Post('/:token/accept')
  async accept(@Param('token') token: string, @Body() body: AcceptInvitationDto) {
    const result = await this.invitations.acceptInvitation(token, body)

    // 接受成功后把会话的活跃空间指向新租户，避免登录后仍停在旧空间
    await this.invitations.pinActiveWorkspace(result.userId, result.tenantId)

    return {
      ok: true,
      requiresSignIn: result.requiresSignIn,
      workspaceSlug: result.workspaceSlug,
      workspaceName: result.workspaceName,
      email: result.email,
    }
  }
}
