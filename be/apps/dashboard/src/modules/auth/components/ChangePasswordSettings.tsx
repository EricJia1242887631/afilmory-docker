import { Button, Input, Label, Switch } from '@afilmory/ui'
import { useMutation } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { LinearBorderPanel } from '~/components/common/LinearBorderPanel'
import { getRequestErrorMessage } from '~/lib/errors'

import { changePassword } from '../auth-client'

const MIN_PASSWORD_LENGTH = 8

/**
 * 修改密码面板。
 *
 * 自托管 + 邀请制场景里，成员拿到初始密码后必须能自己改；
 * 上游后台此前完全没有这个入口（`/settings/account` 只有一个第三方绑定面板）。
 */
export function ChangePasswordSettings() {
  const { t } = useTranslation()

  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [revokeOtherSessions, setRevokeOtherSessions] = useState(true)

  // better-auth 的错误码是英文短语（`INVALID_PASSWORD` / `PASSWORD_TOO_SHORT`），
  // 直接抛给用户看不懂，这里翻译成可读提示；其余错误交给通用提取器。
  const resolveChangePasswordError = (error: unknown): string => {
    const code = (error as { code?: unknown } | null)?.code
    const message = (error as { message?: unknown } | null)?.message
    const normalized = `${typeof code === 'string' ? code : ''} ${typeof message === 'string' ? message : ''}`.toLowerCase()

    if (normalized.includes('invalid password') || normalized.includes('invalid_password')) {
      return t('auth.password.hint.current-incorrect')
    }
    if (normalized.includes('too short') || normalized.includes('too_short')) {
      return t('auth.password.hint.too-short', { min: MIN_PASSWORD_LENGTH })
    }
    return getRequestErrorMessage(error, t('common.retry-later'))
  }

  const mutation = useMutation({
    mutationFn: async () => {
      return await changePassword({
        currentPassword,
        newPassword,
        revokeOtherSessions,
      })
    },
    onSuccess: () => {
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      toast.success(t('auth.password.toast.success'), {
        description: revokeOtherSessions ? t('auth.password.toast.success-revoked') : undefined,
      })
    },
    onError: (error: unknown) => {
      toast.error(t('auth.password.toast.failure'), {
        description: resolveChangePasswordError(error),
      })
    },
  })

  const tooShort = newPassword.length > 0 && newPassword.length < MIN_PASSWORD_LENGTH
  const mismatch = confirmPassword.length > 0 && newPassword !== confirmPassword
  const canSubmit
    = currentPassword.length > 0
      && newPassword.length >= MIN_PASSWORD_LENGTH
      && newPassword === confirmPassword
      && !mutation.isPending

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    if (!canSubmit) {
      return
    }
    mutation.mutate()
  }

  return (
    <LinearBorderPanel className="p-4 sm:p-6">
      <form onSubmit={handleSubmit} className="space-y-4 sm:space-y-6">
        <div>
          <p className="text-text-tertiary text-xs sm:text-sm font-semibold tracking-wide uppercase">
            {t('auth.password.section.label')}
          </p>
          <h2 className="mt-1 text-xl sm:text-2xl font-semibold">{t('auth.password.section.title')}</h2>
          <p className="text-text-tertiary mt-1.5 sm:mt-2 text-xs sm:text-sm">
            {t('auth.password.section.description')}
          </p>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-2 sm:col-span-2">
            <Label htmlFor="current-password">{t('auth.password.field.current')}</Label>
            <Input
              id="current-password"
              type="password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={event => setCurrentPassword(event.target.value)}
              disabled={mutation.isPending}
              placeholder={t('auth.password.placeholder.current')}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="new-password">{t('auth.password.field.new')}</Label>
            <Input
              id="new-password"
              type="password"
              autoComplete="new-password"
              value={newPassword}
              onChange={event => setNewPassword(event.target.value)}
              disabled={mutation.isPending}
              placeholder={t('auth.password.placeholder.new')}
              error={tooShort}
            />
            {tooShort ? (
              <p className="text-red text-xs">{t('auth.password.hint.too-short', { min: MIN_PASSWORD_LENGTH })}</p>
            ) : null}
          </div>

          <div className="space-y-2">
            <Label htmlFor="confirm-password">{t('auth.password.field.confirm')}</Label>
            <Input
              id="confirm-password"
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={event => setConfirmPassword(event.target.value)}
              disabled={mutation.isPending}
              placeholder={t('auth.password.placeholder.confirm')}
              error={mismatch}
            />
            {mismatch ? <p className="text-red text-xs">{t('auth.password.hint.mismatch')}</p> : null}
          </div>
        </div>

        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <Label htmlFor="revoke-other-sessions">{t('auth.password.revoke.label')}</Label>
            <p className="text-text-tertiary mt-1 text-xs">{t('auth.password.revoke.description')}</p>
          </div>
          <Switch
            id="revoke-other-sessions"
            checked={revokeOtherSessions}
            onCheckedChange={setRevokeOtherSessions}
            disabled={mutation.isPending}
          />
        </div>

        <div className="flex justify-end">
          <Button
            type="submit"
            variant="primary"
            size="sm"
            disabled={!canSubmit}
            isLoading={mutation.isPending}
            loadingText={t('auth.password.action.submitting')}
          >
            {t('auth.password.action.submit')}
          </Button>
        </div>
      </form>
    </LinearBorderPanel>
  )
}
