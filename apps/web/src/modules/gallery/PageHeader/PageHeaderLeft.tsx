import * as AvatarPrimitive from '@radix-ui/react-avatar'
import { useState } from 'react'

import { siteConfig } from '~/config'
import { usePhotos } from '~/hooks/usePhotoViewer'

import { resolveSocialUrl, SocialIconButton } from './utils'

export const PageHeaderLeft = () => {
  const visiblePhotoCount = usePhotos().length
  // 自定义图标加载失败（外链失效 / 被墙 / 404）时回落到作者头像，
  // 直接走 Radix 的相机占位会让整个站点看起来像没配好。
  const [customLogoFailed, setCustomLogoFailed] = useState(false)

  // 站点图标优先，未配置时回落到作者头像（历史行为），两者都为空则显示占位相机。
  const customLogo = siteConfig.logo?.trim() || ''
  const logoSrc = customLogo && !customLogoFailed ? customLogo : siteConfig.author.avatar
  const usingCustomLogo = Boolean(customLogo) && !customLogoFailed

  const githubUrl
    = siteConfig.social && siteConfig.social.github
      ? resolveSocialUrl(siteConfig.social.github, { baseUrl: 'https://github.com/' })
      : undefined
  const twitterUrl
    = siteConfig.social && siteConfig.social.twitter
      ? resolveSocialUrl(siteConfig.social.twitter, { baseUrl: 'https://twitter.com/', stripAt: true })
      : undefined
  const hasRss = true

  return (
    <div className="flex items-center gap-2">
      {logoSrc ? (
        <AvatarPrimitive.Root>
          <AvatarPrimitive.Image
            src={logoSrc}
            className="size-7 rounded-lg object-contain lg:size-8"
            alt={siteConfig.name || siteConfig.author.name}
            onError={() => {
              if (usingCustomLogo) {
                setCustomLogoFailed(true)
              }
            }}
          />
          <AvatarPrimitive.Fallback>
            <div className="flex size-7 items-center justify-center rounded-lg bg-white/10 lg:size-8">
              <i className="i-mingcute-camera-2-line text-sm text-white/60 lg:text-base" />
            </div>
          </AvatarPrimitive.Fallback>
        </AvatarPrimitive.Root>
      ) : (
        <div className="flex size-7 items-center justify-center rounded-lg bg-white/10 lg:size-8">
          <i className="i-mingcute-camera-2-line text-sm text-white/60 lg:text-base" />
        </div>
      )}
      <div className="flex items-center gap-1.5">
        <h1 className="truncate text-sm font-semibold text-white lg:text-base">{siteConfig.name}</h1>
        <span className="text-xs text-white/40 lg:text-sm">{visiblePhotoCount}</span>
      </div>
      {(githubUrl || twitterUrl || hasRss) && (
        <div className="ml-1 hidden items-center gap-1 border-l border-white/10 pl-2 lg:flex">
          {githubUrl && <SocialIconButton icon="i-mingcute-github-fill" title="GitHub" href={githubUrl} />}
          {twitterUrl && <SocialIconButton icon="i-mingcute-twitter-fill" title="Twitter" href={twitterUrl} />}
          {hasRss && <SocialIconButton icon="i-mingcute-rss-2-fill" title="RSS" href="/feed.xml" />}
        </div>
      )}
    </div>
  )
}
