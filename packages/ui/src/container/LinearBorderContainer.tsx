import { clsxm } from '@afilmory/utils'
import type { FC, ReactNode } from 'react'

type LinearBorderContainerProps = {
  children: ReactNode
  className?: string

  /**
   * 保留兼容旧调用方；统一样式后不再使用渐变描边。
   * @deprecated 统一使用站点 box 样式（参考 /platform/settings/members）
   */
  tint?: string
}

/**
 * 全站通用卡片容器：统一为成员页规范的背景色、边框与圆角。
 * 调用方可用 className 覆盖尺寸/布局，但建议不要再叠加背景色与圆角。
 */
export const LinearBorderContainer: FC<LinearBorderContainerProps> = ({ children, className }) => (
  <div
    className={clsxm(
      'border-fill-tertiary/40 bg-background-tertiary relative overflow-hidden rounded-xl border',
      className,
    )}
  >
    {children}
  </div>
)
