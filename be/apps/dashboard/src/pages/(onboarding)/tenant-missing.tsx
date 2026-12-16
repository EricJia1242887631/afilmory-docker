import { Button, LinearBorderContainer } from '@afilmory/ui'
import { Spring } from '@afilmory/utils'
import { m } from 'motion/react'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'

function getCurrentHostname() {
  try {
    return window.location.hostname
  } catch {
    return null
  }
}

export function Component() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const hostname = useMemo(() => getCurrentHostname(), [])

  return (
    <div className="relative flex min-h-dvh flex-1 flex-col">
      <div className="bg-background flex flex-1 items-center justify-center px-4 py-8">
        <LinearBorderContainer className="border-fill-tertiary/40 w-full max-w-[600px] overflow-hidden rounded-xl border">
          <div className="bg-background-tertiary relative w-full">
            <div className="p-6 sm:p-12">
              <m.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} transition={Spring.presets.smooth}>
                <h1 className="text-text mb-4 text-2xl font-bold sm:text-3xl">{t('welcome.tenant-missing.title')}</h1>
                <p className="text-text-secondary mb-6 text-base leading-relaxed">
                  {t('welcome.tenant-missing.description')}
                </p>
                {hostname && (
                  <div className="border-fill-tertiary/40 bg-background-tertiary mb-6 rounded-xl border px-4 py-3">
                    <p className="text-text-secondary text-sm">
                      {t('welcome.tenant-missing.request')}
                      {' '}
                      <span className="text-text font-medium">{hostname}</span>
                    </p>
                  </div>
                )}
                <div className="flex flex-col gap-3 sm:flex-row">
                  <Button variant="primary" className="flex-1" onClick={() => navigate('/welcome', { replace: true })}>
                    {t('welcome.tenant-missing.create')}
                  </Button>
                  <Button variant="ghost" className="flex-1" onClick={() => navigate('/login', { replace: true })}>
                    {t('welcome.tenant-missing.login')}
                  </Button>
                </div>
              </m.div>
            </div>
          </div>
        </LinearBorderContainer>
      </div>
    </div>
  )
}
