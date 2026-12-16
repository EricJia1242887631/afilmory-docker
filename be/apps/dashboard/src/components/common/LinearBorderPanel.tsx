import { clsxm } from '@afilmory/utils'
import type { ReactNode } from 'react'

/**
 * 全系统统一的卡片容器。
 * 背景色与圆角对齐 `/platform/settings/members`：
 * `border-fill-tertiary/40 bg-background-tertiary rounded-xl border`
 */
export function LinearBorderPanel({ className, children }: { className?: string; children?: ReactNode }) {
  return (
    <div
      className={clsxm(
        'group border-fill-tertiary/40 bg-background-tertiary relative overflow-hidden rounded-xl border',
        className,
      )}
    >
      {children}
    </div>
  )
}
