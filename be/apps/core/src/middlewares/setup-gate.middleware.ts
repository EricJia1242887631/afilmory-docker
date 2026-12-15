import { SetupService } from '@core/modules/setup/setup.service'
import type { HttpMiddleware } from '@tsuki-hono/common'
import { Middleware } from '@tsuki-hono/common'
import type { Context, Next } from 'hono'
import { injectable } from 'tsyringe'

const SETUP_PATH = '/api/setup'
const HEALTH_PATH = '/api/health'

function isAllowedPath(path: string): boolean {
  if (path === SETUP_PATH || path.startsWith(`${SETUP_PATH}/`)) {
    return true
  }
  if (path === HEALTH_PATH || path.startsWith(`${HEALTH_PATH}/`)) {
    return true
  }
  return false
}

/**
 * 未完成初始化前，除 setup / 健康检查 / 静态资源外的 API 全部拒绝。
 *
 * 关键目标是堵住 `/api/auth/sign-up/email`（默认允许自助注册）：如果不拦，
 * 别人可以在管理员创建账号前先用普通接口抢注一个账号，随后「首启向导」
 * 因库里已有用户而永久关闭，站点等于被占用。
 */
@Middleware({ priority: -3 })
@injectable()
export class SetupGateMiddleware implements HttpMiddleware {
  constructor(private readonly setupService: SetupService) {}

  async use(context: Context, next: Next): Promise<Response | void> {
    const path = context.req.path
    const method = context.req.method

    if (method === 'OPTIONS' || !path.startsWith('/api/') || isAllowedPath(path)) {
      return await next()
    }

    if (await this.setupService.isInitialized()) {
      return await next()
    }

    return context.json(
      {
        ok: false,
        code: 503,
        message: '站点尚未完成初始化，请先打开 /platform/setup 创建管理员账号。',
      },
      503,
    )
  }
}
