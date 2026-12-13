import { Buffer } from 'node:buffer'
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import process from 'node:process'

import { BizException, ErrorCode } from '@core/errors'
import type { Color, Metadata } from 'sharp'
import sharp from 'sharp'
import { injectable } from 'tsyringe'

/** 单张上传图的上限。图标不需要更大，超过这个尺寸只说明用户传错了文件。 */
export const SITE_LOGO_MAX_BYTES = 4 * 1024 * 1024

/** 对外暴露的路由前缀，同时被 favicon 注入与前端预览复用。 */
export const SITE_LOGO_ROUTE_PREFIX = '/site-assets/logo'

const SUPPORTED_INPUT_FORMATS = new Set(['jpeg', 'png', 'webp', 'avif'])
const HASH_PATTERN = /^[a-f0-9]{12}$/

/**
 * 需要生成的产物。
 *
 * - 16 / 32：浏览器标签页（32 是主流，16 给老式抓取器兜底）
 * - 48：部分 Windows / Android 启动器
 * - 180：iOS 主屏（apple-touch-icon，必须不透明，系统会自己切圆角）
 * - 192 / 512：Android 主屏与 PWA 启动图
 * - maskable-512：Android 自适应图标，内容需收进中间 80%，否则会被系统裁掉
 */
const LOGO_VARIANTS = [
  { fileName: '16.png', size: 16, opaque: false },
  { fileName: '32.png', size: 32, opaque: false },
  { fileName: '48.png', size: 48, opaque: false },
  { fileName: '180.png', size: 180, opaque: true },
  { fileName: '192.png', size: 192, opaque: false },
  { fileName: '512.png', size: 512, opaque: false },
] as const

const MASKABLE_SIZE = 512
const MASKABLE_SAFE_AREA = 0.8

export const SITE_LOGO_FILE_NAMES: ReadonlySet<string> = new Set([
  ...LOGO_VARIANTS.map(variant => variant.fileName),
  'maskable-512.png',
])

const TRANSPARENT: Color = { r: 0, g: 0, b: 0, alpha: 0 }

export interface SiteLogoUploadResult {
  /** 可直接写入 `site.logoUrl` 的地址（512 尺寸，足够清晰且体积可控） */
  url: string
  hash: string
  width: number
  height: number
  /** 原图是否小于 512，用于提示用户“放大后会模糊” */
  upscaled: boolean
}

export interface SiteLogoAsset {
  buffer: Buffer
  contentType: string
}

function resolveDataRoot(): string {
  const configured = process.env.AFILMORY_DATA_DIR?.trim()
  if (configured) {
    return configured
  }

  // 全合一镜像里 /data 是持久卷；本地开发没有该目录时退回工作目录。
  if (existsSync('/data')) {
    return '/data'
  }

  return resolve(process.cwd(), 'data')
}

function logoDirectory(hash: string): string {
  return resolve(resolveDataRoot(), 'site-assets', 'logo', hash)
}

@injectable()
export class SiteAssetService {
  /**
   * 从上传的原始图片生成全套图标并落盘。
   *
   * 输出目录以内容 hash 命名，因此同一张图重复上传不会产生新目录，
   * URL 也可以安全地标记为 immutable 缓存。
   */
  async saveLogo(input: Buffer, options: { background?: string } = {}): Promise<SiteLogoUploadResult> {
    if (input.byteLength === 0) {
      throw new BizException(ErrorCode.COMMON_BAD_REQUEST, { message: '上传的文件为空' })
    }

    if (input.byteLength > SITE_LOGO_MAX_BYTES) {
      throw new BizException(ErrorCode.COMMON_BAD_REQUEST, {
        message: `图标文件不能超过 ${Math.round(SITE_LOGO_MAX_BYTES / 1024 / 1024)} MB`,
      })
    }

    let metadata: Metadata
    try {
      // `failOn: 'none'` 让轻微损坏的图片也能解析，避免用户反复重试。
      metadata = await sharp(input, { failOn: 'none' }).metadata()
    }
    catch {
      throw new BizException(ErrorCode.COMMON_BAD_REQUEST, { message: '无法识别该图片，请更换文件后重试' })
    }

    const format = metadata.format ?? ''
    if (!SUPPORTED_INPUT_FORMATS.has(format)) {
      throw new BizException(ErrorCode.COMMON_BAD_REQUEST, {
        message: '仅支持 PNG / JPEG / WebP / AVIF 格式的图片',
      })
    }

    const width = metadata.width ?? 0
    const height = metadata.height ?? 0
    if (width < 8 || height < 8) {
      throw new BizException(ErrorCode.COMMON_BAD_REQUEST, { message: '图片尺寸过小，至少需要 8×8 像素' })
    }

    const hash = createHash('sha256').update(input).digest('hex').slice(0, 12)
    const directory = logoDirectory(hash)
    await mkdir(directory, { recursive: true })

    const background = options.background?.trim() || '#ffffff'

    for (const variant of LOGO_VARIANTS) {
      const buffer = await this.renderVariant(input, variant.size, {
        opaque: variant.opaque,
        background,
      })
      await writeFile(resolve(directory, variant.fileName), buffer)
    }

    const maskable = await this.renderMaskable(input, background)
    await writeFile(resolve(directory, 'maskable-512.png'), maskable)

    return {
      url: `${SITE_LOGO_ROUTE_PREFIX}/${hash}/512.png`,
      hash,
      width,
      height,
      upscaled: width < 512 || height < 512,
    }
  }

  async readAsset(hash: string, fileName: string): Promise<SiteLogoAsset | null> {
    if (!HASH_PATTERN.test(hash) || !SITE_LOGO_FILE_NAMES.has(fileName)) {
      return null
    }

    try {
      const buffer = await readFile(resolve(logoDirectory(hash), fileName))
      return { buffer, contentType: 'image/png' }
    }
    catch {
      return null
    }
  }

  /** 上传产物是否已落盘（用于判断某个 logoUrl 能否派生多尺寸） */
  hasGeneratedVariants(hash: string): boolean {
    if (!HASH_PATTERN.test(hash)) {
      return false
    }

    return existsSync(resolve(logoDirectory(hash), '512.png'))
  }

  private async renderVariant(
    input: Buffer,
    size: number,
    options: { opaque: boolean, background: string },
  ): Promise<Buffer> {
    // 注意 sharp 的处理阶段：flatten 属于「resize 之前」的操作，即使写在
    // `.resize()` 之后也会先执行。因此必须显式按 flatten → resize 的顺序组织，
    // 并且 resize 的 contain 留白也要填同一个底色，否则 180 图标仍会残留
    // alpha=0 的像素，被 iOS 渲染成黑底。
    const background = options.opaque ? options.background : TRANSPARENT

    let pipeline = sharp(input, { failOn: 'none' }).rotate()

    if (options.opaque) {
      pipeline = pipeline.flatten({ background })
    }

    return await pipeline
      .resize(size, size, {
        fit: 'contain',
        background,
      })
      .png({ compressionLevel: 9 })
      .toBuffer()
  }

  private async renderMaskable(input: Buffer, background: string): Promise<Buffer> {
    const inner = Math.round(MASKABLE_SIZE * MASKABLE_SAFE_AREA)
    const content = await sharp(input, { failOn: 'none' })
      .rotate()
      .resize(inner, inner, { fit: 'contain', background: TRANSPARENT })
      .png()
      .toBuffer()

    const canvas = sharp({
      create: {
        width: MASKABLE_SIZE,
        height: MASKABLE_SIZE,
        channels: 4,
        background,
      },
    })

    return await canvas
      .composite([{ input: content, gravity: 'centre' }])
      .png({ compressionLevel: 9 })
      .toBuffer()
  }
}
