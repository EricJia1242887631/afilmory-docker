import type { PhotoSyncProgressStage, PhotoSyncResultSummary } from '../../../types'
import type { FileUploadStatus, WorkflowPhase } from './types'

export const WORKFLOW_STEP_LABEL_KEY: Record<Exclude<WorkflowPhase, 'error'>, I18nKeys> = {
  review: 'photos.upload.steps.review',
  uploading: 'photos.upload.steps.uploading',
  processing: 'photos.upload.steps.processing',
  completed: 'photos.upload.steps.completed',
}

export const DISPLAY_STEPS: Array<Exclude<WorkflowPhase, 'error'>> = ['review', 'uploading', 'processing', 'completed']

export const STAGE_CONFIG: Record<
  PhotoSyncProgressStage,
  {
    labelKey: I18nKeys
    descriptionKey: I18nKeys
  }
> = {
  'missing-in-db': {
    labelKey: 'photos.upload.stage.missing-in-db.label',
    descriptionKey: 'photos.upload.stage.missing-in-db.description',
  },
  'orphan-in-db': {
    labelKey: 'photos.upload.stage.orphan-in-db.label',
    descriptionKey: 'photos.upload.stage.orphan-in-db.description',
  },
  'metadata-conflicts': {
    labelKey: 'photos.upload.stage.metadata-conflicts.label',
    descriptionKey: 'photos.upload.stage.metadata-conflicts.description',
  },
  'status-reconciliation': {
    labelKey: 'photos.upload.stage.status-reconciliation.label',
    descriptionKey: 'photos.upload.stage.status-reconciliation.description',
  },
}

export const STAGE_ORDER: PhotoSyncProgressStage[] = [
  'missing-in-db',
  'orphan-in-db',
  'metadata-conflicts',
  'status-reconciliation',
]

export const SUMMARY_FIELDS: Array<{ key: keyof PhotoSyncResultSummary; labelKey: I18nKeys }> = [
  { key: 'inserted', labelKey: 'photos.upload.summary.inserted' },
  { key: 'updated', labelKey: 'photos.upload.summary.updated' },
  { key: 'conflicts', labelKey: 'photos.upload.summary.conflicts' },
  { key: 'errors', labelKey: 'photos.upload.summary.errors' },
]

export const FILE_STATUS_LABEL_KEY: Record<FileUploadStatus, I18nKeys> = {
  pending: 'photos.upload.status.pending',
  uploading: 'photos.upload.status.uploading',
  uploaded: 'photos.upload.status.uploaded',
  processing: 'photos.upload.status.processing',
  done: 'photos.upload.status.done',
  error: 'photos.upload.status.error',
}

export const FILE_STATUS_CLASS: Record<FileUploadStatus, string> = {
  pending: 'text-text-tertiary',
  uploading: 'text-accent',
  uploaded: 'text-sky-300',
  processing: 'text-amber-300',
  done: 'text-emerald-300',
  error: 'text-rose-300',
}
