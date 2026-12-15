import { Module } from '@tsuki-hono/common'

import { SettingModule } from '../configuration/setting/setting.module'
import { TenantModule } from '../platform/tenant/tenant.module'
import { AppInitializationProvider } from './app-initialization.provider'
import { AppStateModule } from './app-state/app-state.module'
import { SiteRuntimeService } from './site-runtime.service'

@Module({
  imports: [AppStateModule, TenantModule, SettingModule],
  providers: [AppInitializationProvider, SiteRuntimeService],
})
export class AppInitializationModule {}
