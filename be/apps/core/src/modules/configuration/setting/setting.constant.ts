import { z } from 'zod'

import { isValidTimeZone } from '@core/helpers/timezone.helper'

import {
  BUILDER_SYSTEM_CONFIG_SETTING_KEY,
  BUILDER_USER_CONFIG_SETTING_KEY,
} from '../builder-config/builder-config.constants'
import { normalizeSiteLogoUrl } from '../site-setting/site-logo-url'
import type { SettingDefinition, SettingMetadata } from './setting.type'

const HEX_COLOR_REGEX = /^#(?:[0-9a-f]{3}){1,2}$/i

function createJsonStringArraySchema(options: {
  allowEmpty?: boolean
  validator?: (value: unknown) => boolean
  errorMessage: string
}) {
  return z.string().transform((value, ctx) => {
    const normalized = value.trim()

    if (normalized.length === 0) {
      if (options.allowEmpty) {
        return '[]'
      }

      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: options.errorMessage,
      })
      return z.NEVER
    }

    try {
      const parsed = JSON.parse(normalized)
      if (!Array.isArray(parsed) || (options.validator && !parsed.every(options.validator))) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: options.errorMessage,
        })
        return z.NEVER
      }
      return JSON.stringify(parsed)
    }
    catch {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: options.errorMessage,
      })
      return z.NEVER
    }
  })
}

export const DEFAULT_SETTING_DEFINITIONS = {
  // 'ai.openai.apiKey': {
  //   isSensitive: true,
  //   schema: z.string().min(1, 'OpenAI API key cannot be empty'),
  // },
  // 'ai.openai.baseUrl': {
  //   isSensitive: false,
  //   schema: z.url('OpenAI Base URL cannot be empty'),
  // },
  // 'ai.embedding.model': {
  //   isSensitive: false,
  //   schema: z.string().min(1, 'AI Model name cannot be empty'),
  // },
  'builder.storage.providers': {
    isSensitive: false,
    schema: createJsonStringArraySchema({
      allowEmpty: true,
      errorMessage: 'Builder storage providers must be a JSON array',
    }),
  },
  'builder.storage.activeProvider': {
    isSensitive: false,
    schema: z.string().transform(value => value.trim()),
  },
  [BUILDER_SYSTEM_CONFIG_SETTING_KEY]: {
    isSensitive: false,
    schema: z.string().trim(),
  },
  [BUILDER_USER_CONFIG_SETTING_KEY]: {
    isSensitive: true,
    schema: z.string().trim(),
  },
  'site.name': {
    isSensitive: false,
    schema: z.string().trim().min(1, 'Site name cannot be empty'),
  },
  'site.title': {
    isSensitive: false,
    schema: z.string().trim().min(1, 'Site title cannot be empty'),
  },
  'site.description': {
    isSensitive: false,
    schema: z.string().trim().min(1, 'Site description cannot be empty'),
  },
  'site.url': {
    isSensitive: false,
    schema: z.string().trim().url('Site URL must be a valid URL'),
  },
  'site.timezone': {
    isSensitive: false,
    // 服务端时区（日志 / 数据库会话）。只接受 IANA 时区名，避免任意字符串被
    // 拼进 PostgreSQL 的 ALTER SYSTEM 语句。
    schema: z
      .string()
      .trim()
      .refine(value => isValidTimeZone(value), '时区必须是有效的 IANA 时区名称'),
  },
  'site.accentColor': {
    isSensitive: false,
    schema: z
      .string()
      .trim()
      .superRefine((value, ctx) => {
        if (value.length === 0) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'Accent color cannot be empty',
          })
          return
        }

        if (!HEX_COLOR_REGEX.test(value)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'Accent color must be a valid hex color',
          })
        }
      }),
  },
  'site.logoUrl': {
    isSensitive: false,
    // 空字符串表示「使用默认图标」；上传产物是 /site-assets/... 相对路径，
    // 也允许手填 https 外链。合法性判断与消费侧（图标渲染、favicon 注入）共用
    // 同一个 normalize，避免「保存通过了但前台用不了」。
    schema: z
      .string()
      .trim()
      .max(2048)
      .superRefine((value, ctx) => {
        if (value.length === 0) {
          return
        }

        if (!normalizeSiteLogoUrl(value)) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'Site logo URL must be an http(s) URL or a site-relative path',
          })
        }
      }),
  },
  'site.viewer.regions.labelPlacement': {
    isSensitive: false,
    schema: z
      .string()
      .trim()
      .superRefine((value, ctx) => {
        if (value.length === 0 || value === 'edge' || value === 'floating') {
          return
        }

        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'Region label placement must be either edge or floating',
        })
      }),
  },
  'site.social.twitter': {
    isSensitive: false,
    schema: z.string().trim(),
  },
  'site.social.github': {
    isSensitive: false,
    schema: z.string().trim(),
  },
  'site.feed.folo.challenge.feedId': {
    isSensitive: false,
    schema: z.string().trim(),
  },
  'site.feed.folo.challenge.userId': {
    isSensitive: false,
    schema: z.string().trim(),
  },
  'site.map.providers': {
    isSensitive: false,
    schema: createJsonStringArraySchema({
      allowEmpty: true,
      errorMessage: 'Map providers must be a JSON array of provider identifiers',
      validator: (value): value is string => typeof value === 'string',
    }),
  },
  'site.mapStyle': {
    isSensitive: false,
    schema: z.string().trim(),
  },
  'site.mapProjection': {
    isSensitive: false,
    schema: z
      .string()
      .trim()
      .superRefine((value, ctx) => {
        if (value.length === 0) {
          return
        }

        if (value !== 'globe' && value !== 'mercator') {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            message: 'Map projection must be either globe or mercator',
          })
        }
      }),
  },
} as const satisfies Record<string, SettingDefinition>

export const DEFAULT_SETTING_METADATA = Object.fromEntries(
  Object.entries(DEFAULT_SETTING_DEFINITIONS).map(([key, definition]) => [
    key,
    { isSensitive: definition.isSensitive } satisfies SettingMetadata,
  ]),
) as Record<keyof typeof DEFAULT_SETTING_DEFINITIONS, SettingMetadata>

const settingKeys = Object.keys(DEFAULT_SETTING_DEFINITIONS) as Array<keyof typeof DEFAULT_SETTING_DEFINITIONS>

export const SettingKeys = settingKeys as [
  keyof typeof DEFAULT_SETTING_DEFINITIONS,
  ...Array<keyof typeof DEFAULT_SETTING_DEFINITIONS>,
]

export const SETTING_SCHEMAS = Object.fromEntries(
  Object.entries(DEFAULT_SETTING_DEFINITIONS).map(([key, definition]) => [key, definition.schema]),
) as Record<
  keyof typeof DEFAULT_SETTING_DEFINITIONS,
  (typeof DEFAULT_SETTING_DEFINITIONS)[keyof typeof DEFAULT_SETTING_DEFINITIONS]['schema']
>

export const AES_ALGORITHM = 'aes-256-gcm'
export const IV_LENGTH = 12
export const AUTH_TAG_LENGTH = 16
