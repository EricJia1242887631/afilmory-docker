import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { AUTH_SESSION_QUERY_KEY, fetchSession, switchWorkspace } from '~/modules/auth/api/session'
import { buildTenantUrl } from '~/modules/auth/utils/domain'

export function WorkspaceSwitcher() {
  const queryClient = useQueryClient()
  const { t } = useTranslation()
  const [switching, setSwitching] = useState(false)
  const { data: session } = useQuery({
    queryKey: AUTH_SESSION_QUERY_KEY,
    queryFn: fetchSession,
    staleTime: 5 * 60 * 1000,
  })

  const memberships
    = session?.memberships.filter(
      membership =>
        membership.status === 'active'
        && membership.workspace.status === 'active'
        && (membership.role === 'admin' || membership.role === 'owner'),
    ) ?? []
  if (memberships.length <= 1) {
    return null
  }

  const selectedWorkspace = session?.requestedMembership ? session.requestedWorkspace : session?.activeWorkspace

  const handleChange = async (tenantId: string) => {
    const target = memberships.find(membership => membership.workspace.id === tenantId)
    if (!target?.workspace.slug || switching) {
      return
    }

    setSwitching(true)
    try {
      await switchWorkspace(tenantId)
      await queryClient.invalidateQueries({ queryKey: AUTH_SESSION_QUERY_KEY })
      window.location.assign(buildTenantUrl(target.workspace.slug, '/'))
    }
    catch (error) {
      toast.error(t('common.workspace-switch-failed'), {
        description: error instanceof Error ? error.message : t('common.workspace-switch-failed-description'),
      })
    }
    finally {
      setSwitching(false)
    }
  }

  return (
    <label className="hidden items-center md:flex">
      <span className="sr-only">{t('common.workspace')}</span>
      <select
        aria-label={t('common.workspace')}
        className="bg-background-tertiary text-text hover:bg-fill/30 border-fill-tertiary/40 max-w-48 rounded-lg border px-2 py-1 text-xs font-medium outline-none transition disabled:opacity-50"
        disabled={switching}
        value={selectedWorkspace?.id ?? ''}
        onChange={event => void handleChange(event.target.value)}
      >
        {memberships.map(({ role, workspace }) => (
          <option key={workspace.id} value={workspace.id}>
            {workspace.name}
            {' · '}
            {t(`common.role.${role}` as I18nKeys)}
          </option>
        ))}
      </select>
    </label>
  )
}
