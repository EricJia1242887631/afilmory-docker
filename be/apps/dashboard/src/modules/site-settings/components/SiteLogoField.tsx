import { Button, Input } from '@afilmory/ui'
import { clsxm } from '@afilmory/utils'
import { useMutation } from '@tanstack/react-query'
import { ImagePlus, Loader2, RotateCcw, Trash2, Upload } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { toast } from 'sonner'

import { getRequestErrorMessage } from '~/lib/errors'

import { uploadSiteLogo } from '../api'

const MAX_LOGO_BYTES = 4 * 1024 * 1024
const ACCEPTED_LOGO_TYPES = 'image/png,image/jpeg,image/webp,image/avif'

/** 与后端 `normalizeSiteLogoUrl` 保持同一套规则，避免「后台显示有效、前台却回落」 */
const UNSAFE_SCHEME_PATTERN = /^(?:javascript|data|vbscript|file):/i
const SITE_RELATIVE_PATTERN = /^\/(?!\/)\S*$/
const PROTOCOL_RELATIVE_PATTERN = /^\/\/[^/\s]\S*$/
const ABSOLUTE_HTTP_PATTERN = /^https?:\/\/[^/\s]\S*$/i

function normalizeLogoUrl(value: string): string | null {
  const normalized = value.trim()
  if (normalized.length === 0 || normalized.length > 2048) {
    return null
  }

  if (UNSAFE_SCHEME_PATTERN.test(normalized)) {
    return null
  }

  if (
    SITE_RELATIVE_PATTERN.test(normalized)
    || PROTOCOL_RELATIVE_PATTERN.test(normalized)
    || ABSOLUTE_HTTP_PATTERN.test(normalized)
  ) {
    return normalized
  }

  return null
}

export interface SiteLogoFieldProps {
  value: string
  /** 未配置自定义图标时，前台实际使用的兜底图标（作者头像） */
  fallbackSrc?: string | null
  onChange: (next: string) => void
}

/**
 * 站点图标字段。
 *
 * 通过 schema-form 的 slot 机制挂载：字段本身在 UiSchema 里声明为
 * `{ type: 'slot', name: 'site-logo' }`，值仍然是 `site.logoUrl` 这个字符串，
 * 因此「改动检测 / 保存」沿用通用表单逻辑，无需额外状态。
 *
 * 输入框的行为需要特别说明：`site.logoUrl` 为空时前台会用作者头像兜底，
 * 但空输入框完全看不出「现在到底用的哪张图」，因此未配置时把作者头像地址
 * **回显**到输入框里，让默认状态可见、可预览。
 *
 * 回显值只存在于 `draft`，不会写回表单值——一旦写回就会把作者头像的地址
 * 快照进配置，之后作者换头像，站点图标反而不会跟着变。用户手动编辑后
 * `draft` 才成为真正的输入值；失焦时若输入框为空，则重新回到「回显默认」。
 */
export function SiteLogoField({ value, fallbackSrc, onChange }: SiteLogoFieldProps) {
  const { t } = useTranslation()
  const inputId = useId()
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [previewFailed, setPreviewFailed] = useState(false)
  const [localError, setLocalError] = useState<string | null>(null)
  // null 表示「输入框跟着默认值走」，非 null 表示用户正在编辑的手输内容
  const [draft, setDraft] = useState<string | null>(null)

  const trimmedValue = value.trim()
  const customSrc = normalizeLogoUrl(trimmedValue)
  const hasCustom = customSrc !== null
  // 非空但不是合法地址（历史脏数据如 "false"）：既不隐藏，也不让它冒充有效值
  const hasInvalidValue = trimmedValue.length > 0 && !hasCustom
  const fallback = fallbackSrc?.trim() || null
  const effectiveSrc = customSrc ?? fallback
  const usingFallback = !hasCustom && Boolean(fallback)
  // 用户手填的地址恰好就是作者头像：语义上仍然是「默认」，只是显式写了出来
  const isDefaultValue = hasCustom
    && fallback !== null
    && normalizeLogoUrl(fallback) === customSrc

  // 非空就原样回显（哪怕是脏数据），只有真正空值才回显默认地址：
  // 把 "false" 藏起来换成头像，用户会以为配置里存的是头像地址。
  const displayValue = draft ?? (trimmedValue.length > 0 ? value : (fallback ?? ''))
  const showsDefaultInInput = draft === null && trimmedValue.length === 0 && Boolean(fallback)

  // 换了地址就重置预览失败标记，否则改完链接仍显示占位
  useEffect(() => {
    setPreviewFailed(false)
  }, [effectiveSrc])

  const uploadMutation = useMutation({
    mutationFn: async (file: File) => await uploadSiteLogo(file),
    onSuccess: (result) => {
      setDraft(null)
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

  const handleReset = () => {
    setDraft(null)
    onChange('')
    setLocalError(null)
    setPreviewFailed(false)
  }

  const handleInput = (event: React.FormEvent<HTMLInputElement>) => {
    const next = event.currentTarget.value
    setDraft(next)
    onChange(next)
  }

  // 输入框被清空时（而不是手动编辑成其它内容），回到「回显默认地址」的状态：
  // 空值本身就是「用默认图标」，继续摆一个空框反而看不出到底生效了哪张图。
  const handleBlur = (event: React.FocusEvent<HTMLInputElement>) => {
    if (event.currentTarget.value.trim().length === 0) {
      setDraft(null)
    }
  }

  const uploading = uploadMutation.isPending
  const showPreview = Boolean(effectiveSrc) && !previewFailed
  const showDefaultBadge = (usingFallback || isDefaultValue) && showPreview
  const isFallbackState = usingFallback || isDefaultValue

  return (
    <div className="space-y-3">
      <div className="flex items-start gap-4">
        <div
          className={clsxm(
            'border-fill-tertiary/50 bg-background relative flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-xl border',
            uploading && 'opacity-60',
          )}
        >
          {showPreview ? (
            <img
              src={effectiveSrc ?? undefined}
              alt={t('site.logo.preview.alt')}
              className="size-full object-contain"
              onError={() => setPreviewFailed(true)}
            />
          ) : (
            <ImagePlus className="text-text-tertiary size-6" aria-hidden="true" />
          )}
          {showDefaultBadge ? (
            <span className="absolute top-0 right-0 rounded-bl-md bg-black/60 px-1 py-px text-[9px] leading-tight text-white/85">
              {t('site.logo.badge.default')}
            </span>
          ) : null}
        </div>

        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="secondary" size="sm" onClick={handlePickFile} disabled={uploading}>
              {uploading ? (
                <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Upload className="size-3.5" aria-hidden="true" />
              )}
              {hasCustom && !isDefaultValue ? t('site.logo.action.replace') : t('site.logo.action.upload')}
            </Button>

            {hasCustom && !isDefaultValue ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleReset}
                disabled={uploading}
                className="text-text-secondary"
              >
                <RotateCcw className="size-3.5" aria-hidden="true" />
                {t('site.logo.action.reset')}
              </Button>
            ) : null}

            {hasInvalidValue ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={handleReset}
                disabled={uploading}
                className="text-text-secondary"
              >
                <Trash2 className="size-3.5" aria-hidden="true" />
                {t('site.logo.action.clear-invalid')}
              </Button>
            ) : null}
          </div>

          {localError ? <p className="text-red text-xs">{localError}</p> : null}

          <p className="text-text-tertiary text-xs">
            {isFallbackState
              ? t('site.logo.status.fallback')
              : hasCustom
                ? t('site.logo.status.custom')
                : t('site.logo.status.placeholder')}
            {isFallbackState ? (
              <>
                {' '}
                <Link to="/settings/account" className="text-accent hover:underline">
                  {t('site.logo.status.fallback-link')}
                </Link>
              </>
            ) : null}
          </p>

          <div className="space-y-1.5">
            <label htmlFor={inputId} className="text-text-secondary text-xs">
              {t('site.logo.url.label')}
            </label>
            <div className="relative">
              <Input
                id={inputId}
                value={displayValue}
                onInput={handleInput}
                onBlur={handleBlur}
                placeholder={t('site.logo.url.placeholder')}
                autoComplete="off"
                spellCheck={false}
                className={clsxm(
                  'border-fill-tertiary/50 bg-background focus:border-accent/40',
                  hasInvalidValue && 'border-red/60',
                  showsDefaultInInput && 'text-text-secondary pr-16',
                )}
              />
              {showsDefaultInInput ? (
                <span className="text-text-tertiary pointer-events-none absolute inset-y-0 right-2 flex items-center text-[10px]">
                  {t('site.logo.badge.default-source')}
                </span>
              ) : null}
            </div>
            {showsDefaultInInput ? (
              <p className="text-text-tertiary text-[11px]">{t('site.logo.url.default-hint')}</p>
            ) : null}
          </div>
        </div>
      </div>

      {hasInvalidValue ? <p className="text-red text-xs">{t('site.logo.url.invalid')}</p> : null}
      {previewFailed ? (
        <p className="text-amber text-xs">
          {hasCustom ? t('site.logo.preview.failed') : t('site.logo.preview.fallback-failed')}
        </p>
      ) : null}

      <p className="text-text-tertiary text-[11px]">{t('site.logo.hint.assets')}</p>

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
