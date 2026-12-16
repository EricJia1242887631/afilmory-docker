import { Button, Input, Label, LinearBorderContainer } from '@afilmory/ui'
import { Spring } from '@afilmory/utils'
import { CircleAlert, CircleCheck, Clock, Link2Off, Loader2 } from 'lucide-react'
import { m } from 'motion/react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate, useParams } from 'react-router'

import { signInAuth } from '~/modules/auth/auth-client'
import { GALLERY_HOME_HREF } from '~/constants/routes'
import { getRequestErrorMessage } from '~/lib/errors'
import { useAcceptInvitationMutation, useInvitationDetailQuery } from '~/modules/workspace/hooks'

const MIN_PASSWORD_LENGTH = 8

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-dvh flex-1 flex-col">
      <div className="bg-background flex flex-1 items-center justify-center px-4 py-8">
        <LinearBorderContainer className="border-fill-tertiary/40 w-full max-w-[600px] overflow-hidden rounded-xl border">
          <div className="bg-background-tertiary relative w-full">
            <div className="p-6 sm:p-10">{children}</div>
          </div>
        </LinearBorderContainer>
      </div>
    </div>
  )
}

function StateBlock({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode
  title: string
  description: string
  action: React.ReactNode
}) {
  return (
    <div className="text-center">
      <div className="bg-fill/8 text-text-secondary mx-auto mb-5 flex size-12 items-center justify-center rounded-full">
        {icon}
      </div>
      <h1 className="text-text text-xl font-bold">{title}</h1>
      <p className="text-text-secondary mt-2 text-sm">{description}</p>
      <div className="mt-7">{action}</div>
    </div>
  )
}

export function Component() {
  const { t } = useTranslation()
  const { token = '' } = useParams<{ token: string }>()
  const navigate = useNavigate()
  const detailQuery = useInvitationDetailQuery(token)
  const acceptMutation = useAcceptInvitationMutation(token)
  const [signingIn, setSigningIn] = useState(false)

  const [name, setName] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [formError, setFormError] = useState<string | null>(null)

  const backHome = (
    <a
      href={GALLERY_HOME_HREF}
      className="text-text-secondary hover:text-text text-sm underline-offset-4 hover:underline"
    >
      {t('invite.back-home')}
    </a>
  )

  if (detailQuery.isLoading) {
    return (
      <Shell>
        <div className="text-text-tertiary flex items-center justify-center py-10 text-sm">
          <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" />
          {t('invite.loading')}
        </div>
      </Shell>
    )
  }

  if (detailQuery.isError) {
    return (
      <Shell>
        <StateBlock
          icon={<CircleAlert className="size-5" aria-hidden="true" />}
          title={t('invite.error.title')}
          description={getRequestErrorMessage(detailQuery.error, t('invite.error.description'))}
          action={backHome}
        />
      </Shell>
    )
  }

  const detail = detailQuery.data

  if (!detail || detail.state === 'not-found') {
    return (
      <Shell>
        <StateBlock
          icon={<Link2Off className="size-5" aria-hidden="true" />}
          title={t('invite.invalid.title')}
          description={t('invite.invalid.description')}
          action={backHome}
        />
      </Shell>
    )
  }

  if (detail.state === 'expired') {
    return (
      <Shell>
        <StateBlock
          icon={<Clock className="size-5" aria-hidden="true" />}
          title={t('invite.expired.title')}
          description={t('invite.expired.description')}
          action={backHome}
        />
      </Shell>
    )
  }

  if (detail.state === 'accepted') {
    return (
      <Shell>
        <StateBlock
          icon={<CircleCheck className="size-5" aria-hidden="true" />}
          title={t('invite.accepted.title')}
          description={t('invite.accepted.description')}
          action={(
            <Button variant="primary" size="md" className="w-full" onClick={() => navigate('/login')}>
              {t('invite.accepted.action')}
            </Button>
          )}
        />
      </Shell>
    )
  }

  const requiresPassword = detail.requiresPassword
  const submitting = acceptMutation.isPending || signingIn
  const passwordsMatch = password.length === 0 || password === confirmPassword
  // 不用 disabled 拦校验：按钮被禁用时用户点不动、也看不到任何原因，
  // 只会以为页面坏了。统一在提交时给出具体错误。
  const canSubmit = !submitting

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setFormError(null)

    if (requiresPassword && password.length < MIN_PASSWORD_LENGTH) {
      setFormError(t('invite.form.error.too-short', { min: MIN_PASSWORD_LENGTH }))
      return
    }
    if (requiresPassword && password !== confirmPassword) {
      setFormError(t('invite.form.error.mismatch'))
      return
    }

    acceptMutation.mutate(
      requiresPassword ? { name: name.trim() || undefined, password } : {},
      {
        onSuccess: async (result) => {
          if (result.requiresSignIn) {
            // 账号已有密码：不覆盖，交给对方用原密码登录
            navigate(`/login?email=${encodeURIComponent(result.email)}`, { replace: true })
            return
          }

          // 刚设好的密码直接登录，避免「设置完密码还要再输一次」。
          // 登录后整页跳到相册前台，而不是后台：member 没有计费/存储权限，
          // 进后台会被权限守卫丢到「无权限」页——而对方此刻只想看照片。
          setSigningIn(true)
          try {
            await signInAuth.email({ email: result.email, password, rememberMe: true })
            window.location.assign(GALLERY_HOME_HREF)
          }
          catch (error) {
            setSigningIn(false)
            setFormError(getRequestErrorMessage(error, t('invite.form.error.sign-in-failed')))
          }
        },
        onError: (error: unknown) => {
          setFormError(getRequestErrorMessage(error, t('invite.form.error.failed')))
        },
      },
    )
  }

  const roleLabel = detail.role ? t(`members.role.${detail.role}`) : t('members.role.member')

  return (
    <Shell>
      <div className="mb-8">
        <p className="text-text-tertiary text-xs tracking-wide uppercase">{t('invite.eyebrow')}</p>
        <h1 className="text-text mt-2 text-2xl font-bold">
          {t('invite.title', { workspace: detail.workspaceName ?? '' })}
        </h1>
        <p className="text-text-secondary mt-2 text-sm">
          {!detail.requiresPassword
            ? detail.inviterName
              ? t('invite.subtitle.existing-with-inviter', { name: detail.inviterName, role: roleLabel })
              : t('invite.subtitle.existing', { role: roleLabel })
            : detail.inviterName
              ? t('invite.subtitle.with-inviter', { name: detail.inviterName, role: roleLabel })
              : t('invite.subtitle.plain', { role: roleLabel })}
        </p>
      </div>

      <div className="border-fill-tertiary/40 bg-background-tertiary mb-6 rounded-xl border px-4 py-3">
        <p className="text-text-tertiary text-[11px]">{t('invite.email-label')}</p>
        <p className="text-text mt-0.5 truncate text-sm font-medium">{detail.email}</p>
        <p className="text-text-tertiary mt-1 text-[11px]">{t('invite.email-locked')}</p>
      </div>

      {formError ? (
        <m.div
          initial={{ opacity: 0, height: 0 }}
          animate={{ opacity: 1, height: 'auto' }}
          transition={Spring.presets.snappy}
          className="border-red/60 bg-red/10 mb-5 rounded-lg border px-4 py-3"
        >
          <div className="flex items-start gap-2.5">
            <CircleAlert className="text-red mt-0.5 size-4 shrink-0" aria-hidden="true" />
            <p className="text-red flex-1 text-sm">{formError}</p>
          </div>
        </m.div>
      ) : null}

      {requiresPassword ? (
        <form onSubmit={handleSubmit}>
          <div className="mb-4 space-y-2">
            <Label htmlFor="invite-name">{t('invite.form.name.label')}</Label>
            <Input
              id="invite-name"
              value={name}
              onChange={event => setName(event.currentTarget.value)}
              placeholder={detail.email?.split('@')[0] ?? t('invite.form.name.placeholder')}
              autoComplete="nickname"
              disabled={submitting}
            />
            <p className="text-text-tertiary text-xs">{t('invite.form.name.helper')}</p>
          </div>

          <div className="mb-4 space-y-2">
            <Label htmlFor="invite-password">{t('invite.form.password.label')}</Label>
            <Input
              id="invite-password"
              type="password"
              value={password}
              onChange={event => setPassword(event.currentTarget.value)}
              placeholder={t('invite.form.password.placeholder', { min: MIN_PASSWORD_LENGTH })}
              autoComplete="new-password"
              disabled={submitting}
              error={!passwordsMatch}
            />
          </div>

          <div className="mb-6 space-y-2">
            <Label htmlFor="invite-password-confirm">{t('invite.form.confirm.label')}</Label>
            <Input
              id="invite-password-confirm"
              type="password"
              value={confirmPassword}
              onChange={event => setConfirmPassword(event.currentTarget.value)}
              placeholder={t('invite.form.confirm.placeholder')}
              autoComplete="new-password"
              disabled={submitting}
              error={!passwordsMatch}
            />
            {!passwordsMatch ? (
              <p className="text-red text-xs">{t('invite.form.error.mismatch')}</p>
            ) : null}
          </div>

          <Button
            type="submit"
            variant="primary"
            size="md"
            className="w-full"
            disabled={!canSubmit || submitting}
            isLoading={submitting}
            loadingText={t('invite.form.submitting')}
          >
            {t('invite.form.submit')}
          </Button>
        </form>
      ) : (
        <div className="space-y-4">
          <div className="border-fill-tertiary/40 bg-background-tertiary rounded-xl border px-4 py-3">
            <p className="text-text-secondary text-sm">{t('invite.existing-account.title')}</p>
            <p className="text-text-tertiary mt-1 text-xs">{t('invite.existing-account.description')}</p>
          </div>

          <Button
            variant="primary"
            size="md"
            className="w-full"
            isLoading={submitting}
            loadingText={t('invite.form.submitting')}
            onClick={() => {
              acceptMutation.mutate(
                {},
                {
                  onSuccess: () => navigate(`/login?email=${encodeURIComponent(detail.email ?? '')}`, { replace: true }),
                  onError: (error: unknown) => {
                    setFormError(getRequestErrorMessage(error, t('invite.form.error.failed')))
                  },
                },
              )
            }}
          >
            {t('invite.existing-account.action')}
          </Button>
        </div>
      )}

      <p className="text-text-tertiary mt-8 text-xs">
        <a href={GALLERY_HOME_HREF} className="hover:text-text underline-offset-4 hover:underline">
          {t('invite.back-home')}
        </a>
      </p>
    </Shell>
  )
}
