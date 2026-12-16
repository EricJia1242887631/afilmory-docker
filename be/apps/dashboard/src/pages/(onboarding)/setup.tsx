import {
  Button,
  Input,
  Label,
  LinearBorderContainer,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@afilmory/ui'
import { Spring } from '@afilmory/utils'
import { CircleAlert, CircleCheck, Loader2 } from 'lucide-react'
import { m } from 'motion/react'
import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

import { ROUTE_PATHS } from '~/constants/routes'
import { getRequestErrorMessage } from '~/lib/errors'
import { signInAuth } from '~/modules/auth/auth-client'
import { submitSetup } from '~/modules/setup/api'
import { useSetupStatusQuery } from '~/modules/setup/hooks'
import { COMMON_TIME_ZONES, detectBrowserTimeZone } from '~/modules/setup/timezones'

const MIN_PASSWORD_LENGTH = 8
const EMAIL_PATTERN = /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-dvh flex-1 flex-col">
      <div className="bg-background flex flex-1 items-center justify-center px-4 py-8">
        <LinearBorderContainer className="border-fill-tertiary/40 w-full max-w-[620px] overflow-hidden rounded-xl border">
          <div className="bg-background-tertiary relative w-full">
            <div className="p-5 sm:p-10">{children}</div>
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

function redirectToDashboardHome() {
  const basename = (Reflect.get(window, '__AFILMORY_DASHBOARD_BASENAME__') as string | undefined) ?? ''
  const normalized = basename.replace(/\/+$/, '')
  window.location.assign(normalized ? `${normalized}/` : '/')
}

export function Component() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const statusQuery = useSetupStatusQuery()

  const detectedTimeZone = useMemo(() => detectBrowserTimeZone(), [])
  const timezoneOptions = useMemo(() => {
    const base: string[] = [...COMMON_TIME_ZONES]
    if (detectedTimeZone && !base.includes(detectedTimeZone)) {
      base.unshift(detectedTimeZone)
    }
    return base
  }, [detectedTimeZone])

  const [email, setEmail] = useState('')
  const [username, setUsername] = useState('root')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [siteName, setSiteName] = useState('')
  const [siteUrl, setSiteUrl] = useState(() => {
    try {
      return window.location.origin
    }
    catch {
      return ''
    }
  })
  const [timezone, setTimezone] = useState(detectedTimeZone)
  const [formError, setFormError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  const passwordsMatch = password.length === 0 || password === confirmPassword

  if (statusQuery.isLoading) {
    return (
      <Shell>
        <div className="text-text-tertiary flex items-center justify-center py-10 text-sm">
          <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" />
          {t('setup.loading')}
        </div>
      </Shell>
    )
  }

  if (statusQuery.isError) {
    return (
      <Shell>
        <StateBlock
          icon={<CircleAlert className="size-5" aria-hidden="true" />}
          title={t('setup.status.error-title')}
          description={getRequestErrorMessage(statusQuery.error, t('setup.status.error-description'))}
          action={(
            <Button variant="primary" size="md" className="w-full" onClick={() => void statusQuery.refetch()}>
              {t('setup.status.retry')}
            </Button>
          )}
        />
      </Shell>
    )
  }

  if (statusQuery.data?.initialized) {
    return (
      <Shell>
        <StateBlock
          icon={<CircleCheck className="size-5" aria-hidden="true" />}
          title={t('setup.completed.title')}
          description={t('setup.completed.description')}
          action={(
            <Button
              variant="primary"
              size="md"
              className="w-full"
              onClick={() => navigate(ROUTE_PATHS.LOGIN, { replace: true })}
            >
              {t('setup.completed.action')}
            </Button>
          )}
        />
      </Shell>
    )
  }

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setFormError(null)

    const trimmedEmail = email.trim().toLowerCase()
    const trimmedUsername = username.trim()
    const trimmedSiteName = siteName.trim()
    const trimmedSiteUrl = siteUrl.trim().replace(/\/+$/, '')

    if (!EMAIL_PATTERN.test(trimmedEmail)) {
      setFormError(t('setup.error.email-invalid'))
      return
    }
    if (!trimmedUsername) {
      setFormError(t('setup.error.username-required'))
      return
    }
    if (password.length < MIN_PASSWORD_LENGTH) {
      setFormError(t('setup.error.password-short', { min: MIN_PASSWORD_LENGTH }))
      return
    }
    if (password !== confirmPassword) {
      setFormError(t('setup.error.password-mismatch'))
      return
    }
    if (!trimmedSiteName) {
      setFormError(t('setup.error.site-name-required'))
      return
    }
    if (!/^https?:\/\//i.test(trimmedSiteUrl) || !URL.canParse(trimmedSiteUrl)) {
      setFormError(t('setup.error.site-url-invalid'))
      return
    }
    if (!timezone) {
      setFormError(t('setup.error.timezone-invalid'))
      return
    }

    setIsSubmitting(true)
    try {
      await submitSetup({
        email: trimmedEmail,
        username: trimmedUsername,
        password,
        siteName: trimmedSiteName,
        timezone,
        siteUrl: trimmedSiteUrl,
      })

      // 创建成功即用刚设的密码登录，直接进入后台，少输一遍
      await signInAuth.email({ email: trimmedEmail, password, rememberMe: true })
      redirectToDashboardHome()
    }
    catch (error) {
      setIsSubmitting(false)
      setFormError(getRequestErrorMessage(error, t('setup.error.failed')))
    }
  }

  return (
    <Shell>
      <div className="mb-8">
        <p className="text-text-tertiary text-xs tracking-wide uppercase">{t('setup.eyebrow')}</p>
        <h1 className="text-text mt-2 text-xl font-bold sm:text-2xl">{t('setup.title')}</h1>
        <p className="text-text-secondary mt-2 text-sm">{t('setup.description')}</p>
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

      <form onSubmit={handleSubmit}>
        <p className="text-text-tertiary mb-4 text-xs font-medium tracking-wide uppercase">
          {t('setup.section.account')}
        </p>

        <div className="mb-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="setup-email">{t('setup.form.email.label')}</Label>
            <Input
              id="setup-email"
              type="email"
              value={email}
              onChange={event => setEmail(event.currentTarget.value)}
              placeholder={t('setup.form.email.placeholder')}
              autoComplete="email"
              disabled={isSubmitting}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="setup-username">{t('setup.form.username.label')}</Label>
            <Input
              id="setup-username"
              value={username}
              onChange={event => setUsername(event.currentTarget.value)}
              placeholder={t('setup.form.username.placeholder')}
              autoComplete="username"
              disabled={isSubmitting}
            />
            <p className="text-text-tertiary text-xs">{t('setup.form.username.helper')}</p>
          </div>
        </div>

        <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label htmlFor="setup-password">{t('setup.form.password.label')}</Label>
            <Input
              id="setup-password"
              type="password"
              value={password}
              onChange={event => setPassword(event.currentTarget.value)}
              placeholder={t('setup.form.password.placeholder', { min: MIN_PASSWORD_LENGTH })}
              autoComplete="new-password"
              disabled={isSubmitting}
              error={!passwordsMatch}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="setup-password-confirm">{t('setup.form.confirm.label')}</Label>
            <Input
              id="setup-password-confirm"
              type="password"
              value={confirmPassword}
              onChange={event => setConfirmPassword(event.currentTarget.value)}
              placeholder={t('setup.form.confirm.placeholder')}
              autoComplete="new-password"
              disabled={isSubmitting}
              error={!passwordsMatch}
            />
            {!passwordsMatch ? <p className="text-red text-xs">{t('setup.error.password-mismatch')}</p> : null}
          </div>
        </div>

        <p className="text-text-tertiary mb-4 text-xs font-medium tracking-wide uppercase">
          {t('setup.section.site')}
        </p>

        <div className="mb-4 space-y-2">
          <Label htmlFor="setup-site-name">{t('setup.form.site-name.label')}</Label>
          <Input
            id="setup-site-name"
            value={siteName}
            onChange={event => setSiteName(event.currentTarget.value)}
            placeholder={t('setup.form.site-name.placeholder')}
            disabled={isSubmitting}
          />
        </div>

        <div className="mb-4 space-y-2">
          <Label htmlFor="setup-site-url">{t('setup.form.site-url.label')}</Label>
          <Input
            id="setup-site-url"
            type="url"
            value={siteUrl}
            onChange={event => setSiteUrl(event.currentTarget.value)}
            placeholder={t('setup.form.site-url.placeholder')}
            autoComplete="url"
            disabled={isSubmitting}
          />
          <p className="text-text-tertiary text-xs">{t('setup.form.site-url.helper')}</p>
        </div>

        <div className="mb-6 space-y-2">
          <Label htmlFor="setup-timezone">{t('setup.form.timezone.label')}</Label>
          <Select value={timezone} onValueChange={setTimezone} disabled={isSubmitting}>
            <SelectTrigger id="setup-timezone" className="border-fill-tertiary/50 bg-background focus:border-accent/40">
              <SelectValue placeholder={t('setup.form.timezone.placeholder')} />
            </SelectTrigger>
            <SelectContent className="border-fill-tertiary bg-background">
              {timezoneOptions.map(option => (
                <SelectItem key={option} value={option}>
                  {option}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-text-tertiary text-xs">{t('setup.form.timezone.helper')}</p>
        </div>

        <Button
          type="submit"
          variant="primary"
          size="md"
          className="w-full"
          isLoading={isSubmitting}
          loadingText={t('setup.form.submitting')}
        >
          {t('setup.form.submit')}
        </Button>
      </form>
    </Shell>
  )
}
