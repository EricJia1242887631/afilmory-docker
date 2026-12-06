import { $fetch } from 'ofetch'

import { getAccessDenied, setAccessDenied } from '~/atoms/access-denied'
import { withLanguageHeader } from '~/lib/request-language'

export const coreApiBaseURL = import.meta.env.VITE_APP_CORE_API_URL || '/api'

/**
 * `crypto.randomUUID` 只在安全上下文（HTTPS / localhost）可用。
 * 通过 http://<内网IP>:1841 直连时它是 undefined，若直接调用会让每个
 * 请求在 onRequest 阶段抛 TypeError，表现为「登录接口 200 但页面报错」。
 * 这里回落到 getRandomValues（不受安全上下文限制）再回落到时间戳。
 */
function createRequestId(): string {
  const webCrypto = globalThis.crypto

  if (typeof webCrypto?.randomUUID === 'function') {
    return webCrypto.randomUUID()
  }

  const bytes = new Uint8Array(16)
  if (typeof webCrypto?.getRandomValues === 'function') {
    webCrypto.getRandomValues(bytes)
  }
  else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256)
    }
  }

  // RFC 4122 version 4
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80

  const hex = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

export const coreApi = $fetch.create({
  baseURL: coreApiBaseURL,
  credentials: 'include',
  onRequest({ options }) {
    options.headers = withLanguageHeader(options.headers)
    options.headers.set('x-afilmory-surface', 'dashboard')
    options.headers.set('x-request-id', createRequestId())
  },
  onResponseError({ response }) {
    if (response?.status !== 403) {
      return
    }

    const current = getAccessDenied()
    const detail = (response._data as { message?: string } | undefined)?.message ?? current?.reason ?? null
    setAccessDenied({
      active: true,
      status: 403,
      path: window.location.pathname,
      scope: current?.scope ?? 'api',
      reason: detail,
      source: 'api',
      timestamp: Date.now(),
    })
  },
})
