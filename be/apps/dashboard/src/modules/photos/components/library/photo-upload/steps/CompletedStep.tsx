import { Button } from '@afilmory/ui'
import { useShallow } from 'zustand/shallow'

import { usePhotoUploadStore } from '../store'
import { UploadFileList } from '../UploadFileList'

export function CompletedStep() {
  const { uploadEntries, progress } = usePhotoUploadStore(
    useShallow((state) => ({
      uploadEntries: state.uploadEntries,
      progress: state.totalSize === 0 ? 0 : Math.min(1, state.uploadedBytes / state.totalSize),
    })),
  )
  const closeModal = usePhotoUploadStore((state) => state.closeModal)

  return (
    <div className="flex min-h-0 w-full flex-1 flex-col gap-4">
      <div className="shrink-0 space-y-2">
        <h2 className="text-text text-lg font-semibold">上传完成</h2>
        <p className="text-text-tertiary text-sm">所有文件均已上传并处理完成，新的照片已加入图库。</p>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto pr-1">
        <UploadFileList entries={uploadEntries} overallProgress={progress} />
      </div>

      <div className="flex shrink-0 items-center justify-end">
        <Button type="button" variant="primary" size="sm" onClick={closeModal}>
          完成
        </Button>
      </div>
    </div>
  )
}
