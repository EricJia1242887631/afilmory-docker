import { isTenantSlugReserved } from '@afilmory/utils'
import { BizException, ErrorCode } from '@core/errors'
import { ROOT_TENANT_SLUG } from '@core/modules/platform/tenant/tenant.constants'
import { getTenantContext, isPlaceholderTenantContext } from '@core/modules/platform/tenant/tenant.context'

import type { StaticDashboardService } from './static-dashboard.service'
import { STATIC_DASHBOARD_BASENAME } from './static-dashboard.service'

const TENANT_MISSING_ENTRY_PATH = `${STATIC_DASHBOARD_BASENAME}/tenant-missing.html`
const TENANT_RESTRICTED_ENTRY_PATH = `${STATIC_DASHBOARD_BASENAME}/tenant-restricted.html`
const TENANT_SUSPENDED_ENTRY_PATH = `${STATIC_DASHBOARD_BASENAME}/tenant-suspended.html`

// 单租户自托管（群晖 NAS、单机 Docker 等）：AFILMORY_SINGLE_TENANT=true 时
// root 租户就是这台机器唯一的站点，通过 IP / 裸域名直连访问。
// 此时不应再把 root 当成"系统保留空间"拦截，否则用户被迫配置域名或子域才能看前台。
function isSingleTenantSelfHostMode(): boolean {
  return process.env.AFILMORY_SINGLE_TENANT === 'true'
}

export const StaticControllerUtils = {
  cloneResponseWithStatus(response: Response, status: number): Response {
    const headers = new Headers(response.headers)
    return new Response(response.body, {
      status,
      headers,
    })
  },

  isReservedTenant({ root = false }: { root?: boolean } = {}): boolean {
    const tenantContext = getTenantContext()
    if (!tenantContext) {
      return false
    }

    const tenantSlug = tenantContext.tenant.slug?.toLowerCase() ?? null
    if (tenantSlug === ROOT_TENANT_SLUG) {
      if (isSingleTenantSelfHostMode()) {
        return false
      }
      return !!root
    }

    const requestedSlug = tenantContext.requestedSlug?.toLowerCase() ?? null

    if (isPlaceholderTenantContext(tenantContext)) {
      if (!requestedSlug) {
        return false
      }
      const candidate = requestedSlug ?? tenantSlug
      return isTenantSlugReserved(candidate)
    }

    // Reserved slugs are a public-registration and auto-provisioning boundary.
    // An active tenant with one of these slugs can only have been provisioned
    // through a trusted administrative path, so it remains routable.
    return false
  },

  shouldRenderTenantRestrictedPage(): boolean {
    return StaticControllerUtils.isReservedTenant({ root: true })
  },

  shouldRenderTenantSuspendedPage(): boolean {
    const tenantContext = getTenantContext()
    if (!tenantContext) {
      return false
    }
    return tenantContext.tenant.banned || tenantContext.tenant.status === 'suspended'
  },

  shouldRenderTenantMissingPage(): boolean {
    const tenantContext = getTenantContext()
    if (!tenantContext) {
      return true
    }

    if (tenantContext.tenant.banned || tenantContext.tenant.status === 'suspended') {
      return false
    }

    return isPlaceholderTenantContext(tenantContext)
  },

  async renderTenantMissingPage(dashboardService: StaticDashboardService): Promise<Response> {
    const response = await dashboardService.handleRequest(TENANT_MISSING_ENTRY_PATH, false)
    if (response) {
      return StaticControllerUtils.cloneResponseWithStatus(response, 404)
    }

    throw new BizException(ErrorCode.COMMON_NOT_FOUND, {
      message: 'Workspace unavailable',
    })
  },

  async renderTenantRestrictedPage(dashboardService: StaticDashboardService): Promise<Response> {
    const response = await dashboardService.handleRequest(TENANT_RESTRICTED_ENTRY_PATH, false)
    if (response) {
      return StaticControllerUtils.cloneResponseWithStatus(response, 403)
    }

    throw new BizException(ErrorCode.COMMON_FORBIDDEN, {
      message: 'Workspace access restricted',
    })
  },

  async renderTenantSuspendedPage(dashboardService: StaticDashboardService): Promise<Response> {
    const response = await dashboardService.handleRequest(TENANT_SUSPENDED_ENTRY_PATH, false)
    if (response) {
      return StaticControllerUtils.cloneResponseWithStatus(response, 403)
    }

    throw new BizException(ErrorCode.COMMON_FORBIDDEN, {
      message: 'Workspace suspended',
    })
  },

  async ensureTenantAvailable(dashboardService: StaticDashboardService): Promise<Response | null> {
    if (StaticControllerUtils.shouldRenderTenantRestrictedPage()) {
      return await StaticControllerUtils.renderTenantRestrictedPage(dashboardService)
    }
    if (StaticControllerUtils.shouldRenderTenantSuspendedPage()) {
      return await StaticControllerUtils.renderTenantSuspendedPage(dashboardService)
    }
    if (StaticControllerUtils.shouldRenderTenantMissingPage()) {
      return await StaticControllerUtils.renderTenantMissingPage(dashboardService)
    }
    return null
  },
}
