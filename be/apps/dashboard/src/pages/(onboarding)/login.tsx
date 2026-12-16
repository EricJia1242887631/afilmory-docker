import { Button, Input, Label, LinearBorderContainer } from '@afilmory/ui'
import { Spring } from '@afilmory/utils'
import { CircleAlert } from 'lucide-react'
import { m } from 'motion/react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { GALLERY_HOME_HREF } from '~/constants/routes'
import { SocialAuthButtons } from '~/modules/auth/components/SocialAuthButtons'
import { useLogin } from '~/modules/auth/hooks/useLogin'
import { useSocialProviders } from '~/modules/auth/hooks/useSocialProviders'

export function Component() {
  const { t } = useTranslation()
  // 邀请链接接受后会带 ?email= 过来（账号已有密码时无法自动登录），
  // 预填能省掉对方手打一遍邮箱。
  const [email, setEmail] = useState(() => {
    try {
      return new URLSearchParams(window.location.search).get('email')?.trim() ?? ''
    }
    catch {
      return ''
    }
  })
  const [password, setPassword] = useState('')
  const { login, isLoading, error, clearError } = useLogin()

  const providersQuery = useSocialProviders()
  const hasSocialProviders = (providersQuery.data?.providers.length ?? 0) > 0
  // 加载中先占位，避免「分隔线闪现 → 又消失」的跳动
  const showSocialSection = providersQuery.isLoading || hasSocialProviders

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()

    if (!email.trim() || !password.trim()) {
      return
    }

    login({ email: email.trim(), password })
  }

  const handleEmailChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setEmail(e.target.value)
    if (error) {
      clearError()
    }
  }

  const handlePasswordChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setPassword(e.target.value)
    if (error) {
      clearError()
    }
  }

  return (
    <div className="relative flex min-h-dvh flex-1 flex-col">
      <div className="bg-background flex flex-1 items-center justify-center px-4 py-8">
        <LinearBorderContainer className="border-fill-tertiary/40 w-full max-w-[600px] overflow-hidden rounded-xl border">
          <div className="bg-background-tertiary relative w-full">
            <div className="p-6 sm:p-10">
              <div className="mb-8">
                <h1 className="text-text mb-2 text-2xl font-bold sm:text-3xl">{t('auth.login.title')}</h1>
                <p className="text-text-secondary text-sm">{t('auth.login.description')}</p>
              </div>

              {error && (
                <m.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={Spring.presets.snappy}
                  className="border-red/60 bg-red/10 mb-6 rounded-lg border px-4 py-3.5"
                >
                  <div className="flex items-start gap-3">
                    <CircleAlert className="text-red mt-0.5 size-4" />
                    <p className="text-red flex-1 text-sm">{error}</p>
                  </div>
                </m.div>
              )}

              {/*
                邮箱密码表单始终渲染。上游原本用 `!tenantSlug` 决定是否展示，
                任何三级域名（含群晖 DDNS）都会把表单藏起来，只剩一个可能为空的
                第三方登录列表，表现为「登录页什么都没有」。
              */}
              <form onSubmit={handleSubmit}>
                <div className="mb-5 space-y-2">
                  <Label htmlFor="email">{t('auth.login.field.email')}</Label>
                  <Input
                    id="email"
                    type="email"
                    placeholder={t('auth.login.placeholder.email')}
                    value={email}
                    onChange={handleEmailChange}
                    disabled={isLoading}
                    error={!!error}
                    autoComplete="email"
                    autoFocus
                  />
                </div>

                <div className="mb-6 space-y-2">
                  <Label htmlFor="password">{t('auth.login.field.password')}</Label>
                  <Input
                    id="password"
                    type="password"
                    placeholder={t('auth.login.placeholder.password')}
                    value={password}
                    onChange={handlePasswordChange}
                    disabled={isLoading}
                    error={!!error}
                    autoComplete="current-password"
                  />
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  size="md"
                  className="w-full"
                  disabled={!email.trim() || !password.trim()}
                  isLoading={isLoading}
                  loadingText={t('auth.login.action.submitting')}
                >
                  {t('auth.login.action.submit')}
                </Button>
              </form>

              {showSocialSection ? (
                <>
                  <div className="relative my-8">
                    <div className="absolute inset-0 flex items-center">
                      <div className="via-text/20 h-[0.5px] w-full bg-linear-to-r from-transparent to-transparent" />
                    </div>
                    <div className="relative flex justify-center text-xs uppercase">
                      <span className="bg-background-tertiary text-text-tertiary px-3 tracking-wide">
                        {t('auth.login.social.divider')}
                      </span>
                    </div>
                  </div>

                  <SocialAuthButtons layout="row" title="" showEmptyHint={false} />
                </>
              ) : (
                <p className="text-text-tertiary mt-6 text-xs">{t('auth.login.social.none')}</p>
              )}

              <p className="text-text-tertiary mt-8 text-xs">
                <a href={GALLERY_HOME_HREF} className="hover:text-text underline-offset-4 hover:underline">
                  {t('auth.login.back')}
                </a>
              </p>
            </div>
          </div>
        </LinearBorderContainer>
      </div>
    </div>
  )
}
