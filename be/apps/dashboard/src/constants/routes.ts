export const ROUTE_PATHS = {
  LOGIN: '/login',
  ROOT_LOGIN: '/root-login',
  SETUP: '/setup',
  WELCOME: '/welcome',
  TENANT_MISSING: '/tenant-missing',
  TENANT_RESTRICTED: '/tenant-restricted',
  DEFAULT_AUTHENTICATED: '/',
  SUPERADMIN_ROOT: '/superadmin',
  SUPERADMIN_DEFAULT: '/superadmin/settings',
  NO_ACCESS: '/no-access',
} as const

export const PUBLIC_ROUTES = new Set<string>([
  ROUTE_PATHS.LOGIN,
  ROUTE_PATHS.ROOT_LOGIN,
  ROUTE_PATHS.SETUP,
  ROUTE_PATHS.WELCOME,
  ROUTE_PATHS.TENANT_MISSING,
  ROUTE_PATHS.TENANT_RESTRICTED,
  ROUTE_PATHS.NO_ACCESS,
])

/**
 * 带参数的公开路由前缀。
 *
 * `PUBLIC_ROUTES` 是精确匹配集合，装不下 `/invite/:token` 这类动态路径。
 * 邀请链接必须在未登录时也能打开，否则会被未登录守卫弹回登录页——
 * 对方点开链接看到的永远是登录框，邀请功能等于不存在。
 */
const PUBLIC_ROUTE_PREFIXES = ['/invite/'] as const

export function isPublicRoute(pathname: string): boolean {
  if (PUBLIC_ROUTES.has(pathname)) {
    return true
  }
  return PUBLIC_ROUTE_PREFIXES.some(prefix => pathname.startsWith(prefix))
}

/**
 * 相册前台首页（相对于站点根）。
 *
 * 后台 SPA 的 basename 是 `/platform`，因此 `<Link to="/">` 会被 react-router
 * 解析成 `/platform/` —— 仍然停留在 SPA 内部，紧接着被未登录守卫重定向回
 * `/platform/login`。任何「离开后台、回到相册」的入口都必须使用原生 `<a>`
 * 或 `window.location.assign()` 触发整页导航。
 */
export const GALLERY_HOME_HREF = '/'
