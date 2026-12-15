import { isSecureRequest } from '@core/context/http-context.helper'
import { TenantRoles } from '@core/guards/roles.decorator'
import { BypassResponseTransform } from '@core/interceptors/response-transform.decorator'
import { Body, ContextParam, Controller, Get, Post } from '@tsuki-hono/common'
import type { Context } from 'hono'

import { UpdateSiteAuthorDto, UpdateSiteSettingsDto } from './site-setting.dto'
import { SiteSettingService } from './site-setting.service'

function resolveRequestOrigin(context: Context): string | null {
  const forwardedHost = context.req.header('x-forwarded-host')?.split(',')[0]?.trim()
  const host = forwardedHost || context.req.header('host')?.trim()
  if (host) {
    const protocol = isSecureRequest(context) ? 'https' : 'http'
    return `${protocol}://${host}`
  }
  try {
    return new URL(context.req.url).origin
  }
  catch {
    return null
  }
}

@Controller('site/settings')
@TenantRoles('admin')
export class SiteSettingController {
  constructor(private readonly siteSettingService: SiteSettingService) {}

  @Get('/ui-schema')
  @BypassResponseTransform()
  async getUiSchema(@ContextParam() context: Context) {
    return await this.siteSettingService.getUiSchema({ fallbackSiteUrl: resolveRequestOrigin(context) })
  }

  @Post('/')
  async update(@Body() { entries }: UpdateSiteSettingsDto) {
    await this.siteSettingService.setMany(entries)
    return { updated: entries }
  }

  @Get('/author')
  async getAuthorProfile() {
    return await this.siteSettingService.getAuthorProfile()
  }

  @Post('/author')
  async updateAuthorProfile(@Body() payload: UpdateSiteAuthorDto) {
    return await this.siteSettingService.updateAuthorProfile(payload)
  }
}
