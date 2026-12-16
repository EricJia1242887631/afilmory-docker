import { useState } from 'react'

import { siteConfig } from '~/config'
import { usePhotos } from '~/hooks/usePhotoViewer'

import { resolveSocialUrl, SocialIconButton } from './utils'

const DEFAULT_SITE_LOGO_URL = 'https://cdn.jsdelivr.net/gh/Innei/static@master/avatar.png'

export const PageHeaderLeft = () => {
  const visiblePhotoCount = usePhotos().length
  const [failedLogoUrls, setFailedLogoUrls] = useState<string[]>([])

  // 站点图标优先；未配置自定义图标时回落到作者头像，作者头像也为空时
  // 使用作者给定的默认相册头像——默认状态下也必须有内容。
  const customLogo = siteConfig.logo?.trim() || ''
  const authorAvatar = siteConfig.author.avatar?.trim() || ''
  const logoCandidates = Array.from(new Set([customLogo, authorAvatar, DEFAULT_SITE_LOGO_URL].filter(Boolean) as string[]))
  const logoSrc = logoCandidates.find(candidate => !failedLogoUrls.includes(candidate))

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
        <img
          className="size-7 rounded-lg object-contain lg:size-8"
          alt="相册"
          src={logoSrc}
          onError={() => setFailedLogoUrls(prev => (prev.includes(logoSrc) ? prev : [...prev, logoSrc]))}
        />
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
