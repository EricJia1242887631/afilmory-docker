import { isSecureRequest } from '@core/context/http-context.helper'
import { AllowPlaceholderTenant } from '@core/decorators/allow-placeholder.decorator'
import { SkipTenantGuard } from '@core/decorators/skip-tenant.decorator'
import { Body, ContextParam, Controller, createZodSchemaDto, Get, Post } from '@tsuki-hono/common'
import type { Context } from 'hono'
import { z } from 'zod'

import { SetupService } from './setup.service'

const setupSchema = z.object({
  email: z.string().trim().min(1).max(254),
  username: z.string().trim().min(1).max(32),
  password: z.string().min(1).max(128),
  siteName: z.string().trim().min(1).max(64),
  timezone: z.string().trim().max(64).optional(),
  siteUrl: z.string().trim().max(2048).optional(),
})

class SetupDto extends createZodSchemaDto(setupSchema) {}

/**
 * 用当前请求的 Host 拼出访问地址。
 *
 * 安装向导里「站点访问地址」留空时用它兜底：用户此刻就是这么访问进来的，
 * 反代场景的 x-forwarded-* 头也已经覆盖。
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

/**
 * 首次初始化公开接口。
 *
 * 仅在系统没有任何用户时可用；创建出第一个 superadmin 后立即永久关闭。
 * 与邀请链接接口一样跳过租户守卫：首次启动时访问地址可能是裸 IP / 自定义端口。
 */
@Controller('setup')
@SkipTenantGuard()
@AllowPlaceholderTenant()
export class SetupController {
  constructor(private readonly setupService: SetupService) {}

  @Get('/status')
  async getStatus() {
    return await this.setupService.getStatus()
  }

  @Post('/')
  async create(@ContextParam() context: Context, @Body() body: SetupDto) {
    return await this.setupService.create({
      email: body.email,
      username: body.username,
      password: body.password,
      siteName: body.siteName,
      timezone: body.timezone,
      siteUrl: body.siteUrl || resolveRequestOrigin(context),
    })
  }
}
