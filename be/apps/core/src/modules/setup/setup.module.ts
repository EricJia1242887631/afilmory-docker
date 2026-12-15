import { DatabaseModule } from '@core/database/database.module'
import { AppInitializationModule } from '@core/modules/app/app-initialization.module'
import { AppStateModule } from '@core/modules/app/app-state/app-state.module'
import { SettingModule } from '@core/modules/configuration/setting/setting.module'
import { TenantModule } from '@core/modules/platform/tenant/tenant.module'
import { Module } from '@tsuki-hono/common'

import { SetupController } from './setup.controller'
import { SetupService } from './setup.service'

@Module({
  imports: [DatabaseModule, TenantModule, SettingModule, AppStateModule, AppInitializationModule],
  controllers: [SetupController],
  providers: [SetupService],
})
export class SetupModule {}
