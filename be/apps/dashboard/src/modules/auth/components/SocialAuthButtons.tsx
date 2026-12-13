import { cx } from '@afilmory/utils'
import { memo, useCallback, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

import { signInSocial } from '../auth-client'
import { useSocialProviders } from '../hooks/useSocialProviders'

export interface SocialAuthButtonsProps {
  className?: string
  title?: string
  requestSignUp?: boolean
  callbackURL?: string
  errorCallbackURL?: string
  newUserCallbackURL?: string
  disableRedirect?: boolean
  layout?: 'grid' | 'row'
  /**
   * 未配置任何 OAuth Provider 时是否显示提示。
   *
   * 上游在 `providers.length === 0` 时直接 `return null`，于是「只有第三方登录」
   * 的页面会变成一张白纸——用户看不到任何可点的东西，也不知道该去配置什么。
   * 默认显示提示；调用方自己有兜底文案时可关掉。
   */
  showEmptyHint?: boolean
}

export const SocialAuthButtons = memo(({
  className,
  title = 'Or continue with',
  requestSignUp = false,
  callbackURL,
  errorCallbackURL,
  newUserCallbackURL,
  disableRedirect,
  layout = 'grid',
  showEmptyHint = true,
}: SocialAuthButtonsProps) => {
  const { t } = useTranslation()
  const { data, isLoading } = useSocialProviders()

  const providers = data?.providers ?? []

  const resolvedCallbackURL = useMemo(() => {
    if (callbackURL) {
      return callbackURL
    }

    return window.location.href
  }, [callbackURL])

  const handleSocialClick = useCallback(
    async (providerId: string) => {
      try {
        await signInSocial({
          provider: providerId,
          requestSignUp,
          callbackURL: resolvedCallbackURL,
          errorCallbackURL,
          newUserCallbackURL,
          disableRedirect,
        })
      }
      catch (error) {
        console.error('Failed to initiate social sign-in', error)
      }
    },
    [disableRedirect, errorCallbackURL, newUserCallbackURL, requestSignUp, resolvedCallbackURL],
  )

  if (isLoading) {
    return <div className={cx('text-text-tertiary text-xs italic', className)}>{t('auth.social.loading')}</div>
  }

  if (providers.length === 0) {
    if (!showEmptyHint) {
      return null
    }

    return (
      <div className={cx('text-text-tertiary space-y-1.5 text-xs', className)}>
        <p>{t('auth.social.empty.login-hint')}</p>
        <p>
          <Link to="/login" className="text-accent underline-offset-4 hover:underline">
            {t('auth.social.empty.login-link')}
          </Link>
        </p>
      </div>
    )
  }

  const containerClass = layout === 'row' ? 'flex flex-wrap gap-3' : 'grid gap-2 sm:grid-cols-2'

  const providerIconBackgrounds: Record<string, string> = {
    github: 'bg-white',
  }

  return (
    <div className={cx('space-y-3', className)}>
      {title ? <p className="text-text-tertiary text-xs tracking-wide uppercase">{title}</p> : null}
      <div className={containerClass}>
        {providers.map(provider => (
          <button
            key={provider.id}
            type="button"
            className={cx(
              'inline-flex items-center justify-center',
              'size-11 rounded-full',
              'border border-fill-tertiary bg-background',
              'transition-all duration-200',
              'hover:border-text/30 hover:bg-fill/50 hover:scale-110',
              'active:scale-95',
              'focus:outline-none focus:ring-2 focus:ring-accent/40',
              'disabled:opacity-50 disabled:cursor-not-allowed',
              providerIconBackgrounds[provider.id],
            )}
            onClick={() => handleSocialClick(provider.id)}
            title={`Continue with ${provider.name}`}
            aria-label={`Continue with ${provider.name}`}
          >
            <i className={cx('text-xl', provider.icon)} aria-hidden />
          </button>
        ))}
      </div>
    </div>
  )
})
