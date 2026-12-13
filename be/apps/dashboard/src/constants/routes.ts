export const ROUTE_PATHS = {
  LOGIN: '/login',
  ROOT_LOGIN: '/root-login',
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
  ROUTE_PATHS.WELCOME,
  ROUTE_PATHS.TENANT_MISSING,
  ROUTE_PATHS.TENANT_RESTRICTED,
  ROUTE_PATHS.NO_ACCESS,
])

/**
 * 相册前台首页（相对于站点根）。
 *
 * 后台 SPA 的 basename 是 `/platform`，因此 `<Link to="/">` 会被 react-router
 * 解析成 `/platform/` —— 仍然停留在 SPA 内部，紧接着被未登录守卫重定向回
 * `/platform/login`。任何「离开后台、回到相册」的入口都必须使用原生 `<a>`
 * 或 `window.location.assign()` 触发整页导航。
 */
export const GALLERY_HOME_HREF = '/'
