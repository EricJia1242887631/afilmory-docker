import { Button } from '@afilmory/ui'
import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { useShallow } from 'zustand/shallow'

import { LinearBorderPanel } from '~/components/common/LinearBorderPanel'

import { AutoSelect } from '../AutoSelect'
import { usePhotoUploadStore } from '../store'
import { UploadFileList } from '../UploadFileList'
import { formatBytes, readRecentTags } from '../utils'

export function ReviewStep() {
  const { t } = useTranslation()
  const { filesCount, totalSize, hasMovFile, unmatchedMovFiles, availableTags, selectedTags } = usePhotoUploadStore(
    useShallow(state => ({
      filesCount: state.files.length,
      totalSize: state.totalSize,
      hasMovFile: state.hasMovFile,
      unmatchedMovFiles: state.unmatchedMovFiles,
      availableTags: state.availableTags,
      selectedTags: state.selectedTags,
    })),
  )
  const { uploadEntries, progress } = usePhotoUploadStore(
    useShallow(state => ({
      uploadEntries: state.uploadEntries,
      progress: state.totalSize === 0 ? 0 : Math.min(1, state.uploadedBytes / state.totalSize),
    })),
  )

  const beginUpload = usePhotoUploadStore(state => state.beginUpload)
  const closeModal = usePhotoUploadStore(state => state.closeModal)
  const setSelectedTags = usePhotoUploadStore(state => state.setSelectedTags)
  const removeEntry = usePhotoUploadStore(state => state.removeEntry)

  const recentTags = useMemo(() => readRecentTags(), [])
  const tagOptions = useMemo(() => {
    const options = availableTags.map(tag => ({ label: tag, value: tag.toLowerCase() }))
    if (recentTags.length === 0) {
      return options
    }
    const priority = new Map(recentTags.map((tag, index) => [tag, index]))
    return options.toSorted((a, b) => {
      const aIndex = priority.get(a.value) ?? Number.POSITIVE_INFINITY
      const bIndex = priority.get(b.value) ?? Number.POSITIVE_INFINITY
      return aIndex - bIndex
    })
  }, [availableTags, recentTags])
  const hasUnmatched = unmatchedMovFiles.length > 0

  return (
    <div className="flex min-h-0 w-full flex-1 flex-col gap-4">
      <div className="shrink-0 space-y-2">
        <h2 className="text-text text-lg font-semibold">{t('photos.upload.review.title')}</h2>
        <p className="text-text-tertiary text-sm">
          {t('photos.upload.review.summary', {
            files: filesCount,
            size: formatBytes(totalSize, t('photos.library.unknown-size')),
          })}
        </p>
      </div>

      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto pr-1">
        {hasUnmatched ? (
          <LinearBorderPanel className="rounded-lg border-rose-400/40 bg-rose-500/5 px-3 py-2 text-xs text-rose-300">
            <p>{t('photos.upload.review.mov-unmatched')}</p>
            <ul className="mt-1 space-y-1">
              {unmatchedMovFiles.map(file => (
                <li key={`${file.name}-${file.lastModified}`}>{file.name}</li>
              ))}
            </ul>
          </LinearBorderPanel>
        ) : hasMovFile ? (
          <p className="text-text-tertiary text-xs">{t('photos.upload.review.mov-live-photo')}</p>
        ) : null}

        <AutoSelect
          options={tagOptions}
          value={selectedTags}
          onChange={setSelectedTags}
          placeholder={t('photos.upload.review.tags-placeholder')}
        />

        <UploadFileList entries={uploadEntries} overallProgress={progress} onRemoveEntry={removeEntry} />
      </div>

      <div className="flex shrink-0 items-center justify-end gap-2">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={closeModal}
          className="text-text-secondary hover:text-text"
        >
          {t('photos.upload.review.cancel')}
        </Button>
        <Button type="button" variant="primary" size="sm" onClick={() => void beginUpload()} disabled={hasUnmatched}>
          {t('photos.upload.review.start')}
        </Button>
      </div>
    </div>
  )
}
