import { coreApi } from '~/lib/api-client'
import { camelCaseKeys } from '~/lib/case'

import type {
  SiteAuthorProfile,
  SiteLogoUploadResult,
  SiteSettingEntryInput,
  SiteSettingUiSchemaResponse,
  TenantDomain,
  TenantDomainsResponse,
  UpdateSiteAuthorPayload,
} from './types'

const SITE_SETTINGS_ENDPOINT = '/site/settings'

export async function getSiteSettingUiSchema() {
  return await coreApi<SiteSettingUiSchemaResponse>(`${SITE_SETTINGS_ENDPOINT}/ui-schema`)
}

export async function updateSiteSettings(entries: readonly SiteSettingEntryInput[]) {
  return await coreApi<{ updated: readonly SiteSettingEntryInput[] }>(`${SITE_SETTINGS_ENDPOINT}`, {
    method: 'POST',
    body: { entries },
  })
}

export async function getSiteAuthorProfile() {
  return camelCaseKeys<SiteAuthorProfile>(await coreApi<SiteAuthorProfile>(`${SITE_SETTINGS_ENDPOINT}/author`))
}

export async function updateSiteAuthorProfile(payload: UpdateSiteAuthorPayload) {
  return await coreApi<SiteAuthorProfile>(`${SITE_SETTINGS_ENDPOINT}/author`, {
    method: 'POST',
    body: payload,
  })
}

/**
 * 上传站点图标。
 *
 * 服务端会用 sharp 生成 16/32/48/180/192/512 与 maskable-512 六档，
 * 返回值里的 url 指向 512 版本，直接写进 `site.logoUrl` 即可。
 */
export async function uploadSiteLogo(file: File) {
  const form = new FormData()
  form.append('logo', file, file.name || 'logo.png')

  const result = await coreApi<SiteLogoUploadResult>('/site/logo', {
    method: 'POST',
    body: form,
  })

  return camelCaseKeys(result) as SiteLogoUploadResult
}

export async function listTenantDomains() {
  const result = await coreApi<TenantDomainsResponse>('/tenant/domains')
  return camelCaseKeys(result) as TenantDomainsResponse
}

export async function requestTenantDomain(domain: string) {
  const result = await coreApi<{ cnameTarget: string, domain: TenantDomain }>('/tenant/domains', {
    method: 'POST',
    body: { domain },
  })
  return camelCaseKeys(result) as { cnameTarget: string, domain: TenantDomain }
}

export async function verifyTenantDomain(domainId: string) {
  const result = await coreApi<{ cnameTarget: string, domain: TenantDomain }>(`/tenant/domains/${domainId}/verify`, {
    method: 'POST',
  })
  return camelCaseKeys(result) as { cnameTarget: string, domain: TenantDomain }
}

export async function deleteTenantDomain(domainId: string) {
  return await coreApi<{ deleted: boolean }>(`/tenant/domains/${domainId}`, { method: 'DELETE' })
}
