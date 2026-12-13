import { useTranslation } from 'react-i18next'

import { MainPageLayout } from '~/components/layouts/MainPageLayout'
import { SettingsNavigation } from '~/modules/settings'
import { WorkspaceMembersPanel } from '~/modules/workspace/components/WorkspaceMembersPanel'

export function Component() {
  const { t } = useTranslation()
  return (
    <MainPageLayout title={t('settings.members.title')} description={t('settings.members.description')}>
      <div className="space-y-6">
        <SettingsNavigation active="members" />
        <WorkspaceMembersPanel />
      </div>
    </MainPageLayout>
  )
}
