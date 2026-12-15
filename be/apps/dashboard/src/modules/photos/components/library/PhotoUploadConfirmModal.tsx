import type { ModalComponent } from '@afilmory/ui'

import { PhotoUploadSteps } from './photo-upload/steps'
import { PhotoUploadStoreProvider } from './photo-upload/store'
import type { PhotoUploadRequestOptions } from './upload.types'

type PhotoUploadConfirmModalProps = {
  files: File[]
  availableTags: string[]
  onUpload: (files: FileList, options: PhotoUploadRequestOptions) => void | Promise<void>
}

export const PhotoUploadConfirmModal: ModalComponent<PhotoUploadConfirmModalProps> = ({
  files,
  availableTags,
  onUpload,
  dismiss,
}) => {
  return (
    <PhotoUploadStoreProvider files={files} availableTags={availableTags} onUpload={onUpload} onClose={dismiss}>
      <div className="flex min-h-0 w-full min-w-0 flex-1 flex-col gap-4">
        <PhotoUploadSteps />
      </div>
    </PhotoUploadStoreProvider>
  )
}

PhotoUploadConfirmModal.contentClassName = 'flex w-[min(520px,calc(100vw-1rem))] max-h-[calc(100dvh-1rem)] flex-col overflow-hidden'
