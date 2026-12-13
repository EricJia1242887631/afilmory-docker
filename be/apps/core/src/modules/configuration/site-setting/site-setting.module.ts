import { DatabaseModule } from '@core/database/database.module'
import { Module } from '@tsuki-hono/common'

import { SettingModule } from '../setting/setting.module'
import { SiteLogoServeController, SiteLogoUploadController } from './site-asset.controller'
import { SiteAssetService } from './site-asset.service'
import { SiteSettingController } from './site-setting.controller'
import { SiteSettingPublicController } from './site-setting.public.controller'
import { SiteSettingService } from './site-setting.service'

@Module({
  imports: [SettingModule, DatabaseModule],
  controllers: [SiteSettingController, SiteSettingPublicController, SiteLogoUploadController, SiteLogoServeController],
  providers: [SiteSettingService, SiteAssetService],
})
export class SiteSettingModule {}
