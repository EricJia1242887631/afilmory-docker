import { Button } from '@afilmory/ui'
import { useTranslation } from 'react-i18next'
import { useShallow } from 'zustand/shallow'

import { usePhotoUploadStore } from '../store'
import { UploadFileList } from '../UploadFileList'

export function UploadingStep() {
  const { t } = useTranslation()
  const { uploadEntries, progress } = usePhotoUploadStore(
    useShallow((state) => ({
      uploadEntries: state.uploadEntries,
      progress: state.totalSize === 0 ? 0 : Math.min(1, state.uploadedBytes / state.totalSize),
    })),
  )
  const abortCurrent = usePhotoUploadStore((state) => state.abortCurrent)

  return (
    <div className="flex min-h-0 w-full flex-1 flex-col gap-4">
      <div className="shrink-0 space-y-2">
        <h2 className="text-text text-lg font-semibold">{t('photos.upload.uploading.title')}</h2>
        <p className="text-text-tertiary text-sm">{t('photos.upload.uploading.description')}</p>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto pr-1">
        <UploadFileList entries={uploadEntries} overallProgress={progress} />
      </div>

      <div className="flex shrink-0 items-center justify-end gap-2">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={abortCurrent}
          className="text-rose-300 hover:text-rose-200"
        >
          {t('photos.upload.uploading.stop')}
        </Button>
        <Button type="button" variant="primary" size="sm" disabled isLoading>
          {t('photos.upload.uploading.submitting')}
        </Button>
      </div>
    </div>
  )
}
