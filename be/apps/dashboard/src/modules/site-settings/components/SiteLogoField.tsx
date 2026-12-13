import { Button, Input } from '@afilmory/ui'
import { clsxm } from '@afilmory/utils'
import { useMutation } from '@tanstack/react-query'
import { ImagePlus, Loader2, Trash2, Upload } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { getRequestErrorMessage } from '~/lib/errors'

import { uploadSiteLogo } from '../api'

const MAX_LOGO_BYTES = 4 * 1024 * 1024
const ACCEPTED_LOGO_TYPES = 'image/png,image/jpeg,image/webp,image/avif'

export interface SiteLogoFieldProps {
  value: string
  onChange: (next: string) => void
}

/**
 * 站点图标字段。
 *
 * 通过 schema-form 的 slot 机制挂载：字段本身在 UiSchema 里声明为
 * `{ type: 'slot', name: 'site-logo' }`，值仍然是 `site.logoUrl` 这个字符串，
 * 因此「改动检测 / 保存」沿用通用表单逻辑，无需额外状态。
 */
export function SiteLogoField({ value, onChange }: SiteLogoFieldProps) {
  const { t } = useTranslation()
  const inputId = useId()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [previewFailed, setPreviewFailed] = useState(false)
  const [localError, setLocalError] = useState<string | null>(null)

  // 换了地址就重置预览失败标记，否则改完链接仍显示占位
  useEffect(() => {
    setPreviewFailed(false)
  }, [value])

  const uploadMutation = useMutation({
    mutationFn: async (file: File) => await uploadSiteLogo(file),
    onSuccess: (result) => {
      onChange(result.url)
      setLocalError(null)
      toast.success(t('site.logo.toast.uploaded'))
      if (result.upscaled) {
        toast.warning(t('site.logo.toast.upscaled'), {
          description: t('site.logo.toast.upscaled.description'),
        })
      }
    },
    onError: (error: unknown) => {
      toast.error(t('site.logo.toast.failed'), {
        description: getRequestErrorMessage(error, t('common.retry-later')),
      })
    },
  })

  const handlePickFile = () => {
    fileInputRef.current?.click()
  }

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    // 清空 value，保证连续选同一个文件也能再次触发 change
    event.target.value = ''
    if (!file) {
      return
    }

    if (file.size > MAX_LOGO_BYTES) {
      setLocalError(t('site.logo.error.too-large'))
      return
    }

    setLocalError(null)
    uploadMutation.mutate(file)
  }

  const handleClear = () => {
    onChange('')
    setLocalError(null)
  }

  const uploading = uploadMutation.isPending
  const showPreview = Boolean(value) && !previewFailed

  return (
    <div className="space-y-3">
      <div className="flex items-start gap-4">
        <div
          className={clsxm(
            'border-fill-tertiary/50 bg-background flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border',
            uploading && 'opacity-60',
          )}
        >
          {showPreview ? (
            <img
              src={value}
              alt={t('site.logo.preview.alt')}
              className="size-full object-contain"
              onError={() => setPreviewFailed(true)}
            />
          ) : (
            <ImagePlus className="text-text-tertiary size-6" aria-hidden="true" />
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={handlePickFile} disabled={uploading}>
              {uploading ? (
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Upload className="size-3.5" aria-hidden="true" />
              )}
              {value ? t('site.logo.action.replace') : t('site.logo.action.upload')}
            </Button>

            {value ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleClear}
                disabled={uploading}
                className="text-text-secondary"
              >
                <Trash2 className="size-3.5" aria-hidden="true" />
                {t('site.logo.action.remove')}
              </Button>
            ) : null}
          </div>

          {localError ? <p className="text-red text-xs">{localError}</p> : null}

          <div className="space-y-1.5">
            <label htmlFor={inputId} className="text-text-secondary text-xs">
              {t('site.logo.url.label')}
            </label>
            <Input
              id={inputId}
              value={value}
              onInput={event => onChange(event.currentTarget.value)}
              placeholder={t('site.logo.url.placeholder')}
              autoComplete="off"
              spellCheck={false}
              className="border-fill-tertiary/50 bg-background focus:border-accent/40"
            />
          </div>
        </div>
      </div>

      {previewFailed ? <p className="text-amber text-xs">{t('site.logo.preview.failed')}</p> : null}

      <input
        ref={fileInputRef}
        type="file"
        accept={ACCEPTED_LOGO_TYPES}
        className="hidden"
        onChange={handleFileChange}
      />
    </div>
  )
}
