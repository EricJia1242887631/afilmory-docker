import { Navigate } from 'react-router'

/**
 * `/settings/user` 已合并进 `/settings/account`（账号与资料），
 * 保留路由做重定向，兼容旧书签与外部链接。
 */
export function Component() {
  return <Navigate to="/settings/account" replace />
}
