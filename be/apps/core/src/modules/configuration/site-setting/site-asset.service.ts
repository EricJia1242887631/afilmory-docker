import { Buffer } from 'node:buffer'
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { extname, resolve } from 'node:path'
import process from 'node:process'

import { BizException, ErrorCode } from '@core/errors'
import type { Color, Metadata } from 'sharp'
import sharp from 'sharp'
import { injectable } from 'tsyringe'

/** 单张上传图的上限。图标不需要更大，超过这个尺寸只说明用户传错了文件。 */
export const SITE_LOGO_MAX_BYTES = 4 * 1024 * 1024

/** 对外暴露的路由前缀，同时被 favicon 注入与前端预览复用。 */
export const SITE_LOGO_ROUTE_PREFIX = '/site-assets/logo'

/** PWA manifest 的固定地址：内容随配置变化，URL 不变（由 max-age 控制刷新）。 */
export const SITE_MANIFEST_PATH = '/site-assets/site.webmanifest'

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

/** favicon.ico 内嵌的几种尺寸：老浏览器/书签管理器只认这个文件 */
const ICO_SIZES = [16, 32, 48] as const

const CONTENT_TYPES: Record<string, string> = {
  '.png': 'image/png',
  '.ico': 'image/x-icon',
}

export const SITE_LOGO_FAVICON_FILE = 'favicon.ico'

export const SITE_LOGO_FILE_NAMES: ReadonlySet<string> = new Set([
  ...LOGO_VARIANTS.map(variant => variant.fileName),
  'maskable-512.png',
  SITE_LOGO_FAVICON_FILE,
])

const TRANSPARENT: Color = { r: 0, g: 0, b: 0, alpha: 0 }

/**
 * 把多张 PNG 封装成 ICO 容器。
 *
 * ICO 自 Vista 起支持直接内嵌 PNG 数据（而不是 BMP + AND 掩码），
 * 因此不需要再做一遍像素转换，直接把 16/32/48 三档写进目录即可。
 * 目录项里的宽高是单字节，256 用 0 表示——本函数只用于 ≤255 的尺寸。
 */
function buildIco(entries: ReadonlyArray<{ size: number, png: Buffer }>): Buffer {
  const header = Buffer.alloc(6)
  header.writeUInt16LE(0, 0) // reserved
  header.writeUInt16LE(1, 2) // type: 1 = icon
  header.writeUInt16LE(entries.length, 4)

  const directory = Buffer.alloc(16 * entries.length)
  let offset = header.byteLength + directory.byteLength

  entries.forEach((entry, index) => {
    const base = index * 16
    directory.writeUInt8(entry.size >= 256 ? 0 : entry.size, base)
    directory.writeUInt8(entry.size >= 256 ? 0 : entry.size, base + 1)
    directory.writeUInt8(0, base + 2) // 调色板数量，真彩图为 0
    directory.writeUInt8(0, base + 3) // reserved
    directory.writeUInt16LE(1, base + 4) // color planes
    directory.writeUInt16LE(32, base + 6) // bits per pixel
    directory.writeUInt32LE(entry.png.byteLength, base + 8)
    directory.writeUInt32LE(offset, base + 12)
    offset += entry.png.byteLength
  })

  return Buffer.concat([header, directory, ...entries.map(entry => entry.png)])
}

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
    const rendered = new Map<number, Buffer>()

    for (const variant of LOGO_VARIANTS) {
      const buffer = await this.renderVariant(input, variant.size, {
        opaque: variant.opaque,
        background,
      })
      await writeFile(resolve(directory, variant.fileName), buffer)
      rendered.set(variant.size, buffer)
    }

    // favicon.ico 让「保存到书签」「Windows 快捷方式」这类只认 /favicon.ico
    // 的老客户端也能拿到正确图标，不至于掉回默认的蓝底相机。
    const icoEntries = ICO_SIZES.map((size) => {
      const png = rendered.get(size)
      if (!png) {
        throw new BizException(ErrorCode.COMMON_INTERNAL_SERVER_ERROR, { message: `图标生成失败：缺少 ${size}px 变体` })
      }

      return { size, png }
    })
    await writeFile(resolve(directory, SITE_LOGO_FAVICON_FILE), buildIco(icoEntries))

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
      return { buffer, contentType: CONTENT_TYPES[extname(fileName)] ?? 'image/png' }
    }
    catch {
      // .10 生成的目录里没有 favicon.ico。让它在第一次被请求时用现成的
      // 16/32/48 补齐，而不是逼用户重传一遍图标。
      if (fileName === SITE_LOGO_FAVICON_FILE) {
        return await this.buildFaviconOnDemand(hash)
      }

      return null
    }
  }

  private async buildFaviconOnDemand(hash: string): Promise<SiteLogoAsset | null> {
    const directory = logoDirectory(hash)
    const entries: Array<{ size: number, png: Buffer }> = []

    for (const size of ICO_SIZES) {
      try {
        entries.push({ size, png: await readFile(resolve(directory, `${size}.png`)) })
      }
      catch {
        // 缺任意一档就放弃：宁可 404，也不要返回残缺的 ico
        return null
      }
    }

    const buffer = buildIco(entries)
    try {
      await writeFile(resolve(directory, SITE_LOGO_FAVICON_FILE), buffer)
    }
    catch {
      // 只读卷（或宿主机权限不对）时仍然把结果返回给这次请求
    }

    return { buffer, contentType: 'image/x-icon' }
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
