import { Button, ScrollArea } from '@afilmory/ui'
import { useTranslation } from 'react-i18next'
import { useShallow } from 'zustand/shallow'

import { ProcessingPanel } from '../ProcessingPanel'
import { usePhotoUploadStore } from '../store'

export function ProcessingStep() {
  const { t } = useTranslation()
  const { processingState, processingLogs } = usePhotoUploadStore(
    useShallow((state) => ({
      uploadEntries: state.uploadEntries,
      progress: state.totalSize === 0 ? 0 : Math.min(1, state.uploadedBytes / state.totalSize),
      processingState: state.processingState,
      processingLogs: state.processingLogs,
    })),
  )
  const abortCurrent = usePhotoUploadStore((state) => state.abortCurrent)

  return (
    <div className="flex min-h-0 w-full flex-1 flex-col gap-4">
      <div className="shrink-0 space-y-2">
        <h2 className="text-text text-lg font-semibold">{t('photos.upload.processing.title')}</h2>
        <p className="text-text-tertiary text-sm">{t('photos.upload.processing.description')}</p>
      </div>
      <ScrollArea rootClassName="min-h-0 flex-1 -mx-4" viewportClassName="px-4">
        <ProcessingPanel state={processingState} logs={processingLogs} />
      </ScrollArea>

      <div className="flex shrink-0 items-center justify-end gap-2">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={abortCurrent}
          className="text-rose-300 hover:text-rose-200"
        >
          {t('photos.upload.processing.stop')}
        </Button>
        <Button type="button" variant="primary" size="sm" disabled isLoading>
          {t('photos.upload.processing.submitting')}
        </Button>
      </div>
    </div>
  )
}
