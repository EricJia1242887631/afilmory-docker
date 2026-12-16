import { Prompt } from '@afilmory/ui'
import { toast } from 'sonner'
import type { StoreApi } from 'zustand'

import { getI18n } from '~/i18n'
import { getRequestErrorMessage } from '~/lib/errors'

import type { PhotoAssetListItem } from '../../../types'
import { DeleteFromStorageOption } from '../DeleteFromStorageOption'
import type { DeleteAssetOptions } from '../types'
import type { PhotoUploadRequestOptions } from '../upload.types'
import type { PhotoLibraryState } from './initialState'

type StoreShape = PhotoLibraryState & PhotoLibraryAction
type Setter = StoreApi<StoreShape>['setState']
type Getter = () => StoreShape

export type PhotoLibraryDeps = {
  requestDeleteAssets: (ids: string[], options?: DeleteAssetOptions) => Promise<void>
  requestUploadAssets: (files: File[], options?: PhotoUploadRequestOptions) => Promise<void>
  refetchAssets: () => void
}

export class PhotoLibraryActionImpl {
  readonly #set: Setter
  readonly #get: Getter
  readonly #deps: PhotoLibraryDeps

  constructor(set: Setter, get: Getter, deps: PhotoLibraryDeps) {
    this.#set = set
    this.#get = get
    this.#deps = deps
  }

  toggleSelect = (id: string): void => {
    this.#set((state) => {
      const next = state.selectedIds.includes(id)
        ? state.selectedIds.filter(item => item !== id)
        : [...state.selectedIds, id]
      return { selectedIds: next }
    })
  }

  clearSelection = (): void => {
    this.#set({ selectedIds: [] })
  }

  selectAll = (): void => {
    this.#set((state) => {
      if (!state.assets || state.assets.length === 0) {
        return {}
      }
      return { selectedIds: state.assets.map(asset => asset.id) }
    })
  }

  deleteAsset = (asset: PhotoAssetListItem, options?: DeleteAssetOptions): Promise<void> => {
    if (options) {
      return this.#performDelete([asset.id], options)
    }
    const assetLabel = this.#getAssetLabel(asset)
    return this.#presentDeletePrompt(assetLabel, promptOptions => this.#performDelete([asset.id], promptOptions))
  }

  deleteSelected = (): Promise<void> => {
    const ids = this.#get().selectedIds
    if (ids.length === 0) {
      return Promise.resolve()
    }

    const assets = this.#get().assets ?? []
    const selectedAssets = assets.filter(asset => ids.includes(asset.id))
    const targetLabel
      = selectedAssets.length === 1
          ? this.#getAssetLabel(selectedAssets[0])
          : getI18n().t('photos.library.delete.selected', { count: ids.length })

    return this.#presentDeletePrompt(targetLabel, promptOptions => this.#performDelete(ids, promptOptions))
  }

  uploadAssets = (files: FileList, options?: PhotoUploadRequestOptions): Promise<void> => {
    return this.#performUpload(Array.from(files), options)
  }

  openAsset = async (asset: PhotoAssetListItem): Promise<void> => {
    const photoId = asset.manifest?.data?.id ?? asset.photoId
    if (!photoId) {
      toast.error(getI18n().t('photos.library.toast.open-failed'), {
        description: getI18n().t('photos.library.toast.open-failed-description'),
      })
      return
    }

    const url = `${window.location.origin}/photos/${encodeURIComponent(photoId)}`
    window.open(url, '_blank', 'noopener,noreferrer')
  }

  refetchAssets = (): void => {
    this.#deps.refetchAssets()
  }

  #getAssetLabel = (asset: PhotoAssetListItem): string =>
    asset.manifest?.data?.title ?? asset.manifest?.data?.id ?? asset.photoId

  #presentDeletePrompt = (
    label: string,
    onConfirm: (options: DeleteAssetOptions) => Promise<void> | void,
  ): Promise<void> => {
    let deleteFromStorage = false

    return new Promise((resolve) => {
      const t = getI18n().t.bind(getI18n())
      Prompt.prompt({
        title: t('photos.library.delete.title'),
        description: t('photos.library.delete.description', { name: label }),
        variant: 'danger',
        onConfirmText: t('photos.library.delete.confirm'),
        onCancelText: t('photos.library.delete.cancel'),
        content: (
          <DeleteFromStorageOption
            onChange={(checked) => {
              deleteFromStorage = checked
            }}
          />
        ),
        onConfirm: () => Promise.resolve(onConfirm({ deleteFromStorage })).finally(resolve),
        onCancel: resolve,
      })
    })
  }

  #performDelete = async (ids: string[], options?: DeleteAssetOptions): Promise<void> => {
    if (ids.length === 0) {
      return
    }
    this.#set({ isDeleting: true })
    try {
      await this.#deps.requestDeleteAssets(ids, options)
      toast.success(getI18n().t('photos.library.toast.deleted', { count: ids.length }))
      this.#set(state => ({
        selectedIds: state.selectedIds.filter(id => !ids.includes(id)),
      }))
      this.#deps.refetchAssets()
    }
    catch (error) {
      const message = getRequestErrorMessage(error, getI18n().t('photos.library.toast.delete-failed-description'))
      toast.error(getI18n().t('photos.library.toast.delete-failed'), { description: message })
    }
    finally {
      this.#set({ isDeleting: false })
    }
  }

  #performUpload = async (files: File[], options?: PhotoUploadRequestOptions): Promise<void> => {
    if (files.length === 0) {
      return
    }
    this.#set({ isUploading: true })
    try {
      await this.#deps.requestUploadAssets(files, options)
      toast.success(getI18n().t('photos.library.toast.uploaded', { count: files.length }))
      this.#deps.refetchAssets()
    }
    catch (error) {
      const message = getRequestErrorMessage(error, getI18n().t('photos.library.toast.upload-failed-description'))
      toast.error(getI18n().t('photos.library.toast.upload-failed'), { description: message })
      throw error
    }
    finally {
      this.#set({ isUploading: false })
    }
  }
}

export type PhotoLibraryAction = Pick<PhotoLibraryActionImpl, keyof PhotoLibraryActionImpl>
