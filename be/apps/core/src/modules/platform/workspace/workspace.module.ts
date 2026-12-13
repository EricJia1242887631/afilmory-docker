import { DatabaseModule } from '@core/database/database.module'
import { Module } from '@tsuki-hono/common'

import { WorkspaceController, WorkspaceInviteLinkController } from './workspace.controller'
import { WorkspaceInvitationService } from './workspace-invitation.service'
import { WorkspaceMemberService } from './workspace-member.service'

@Module({
  imports: [DatabaseModule],
  controllers: [WorkspaceController, WorkspaceInviteLinkController],
  providers: [WorkspaceInvitationService, WorkspaceMemberService],
})
export class WorkspaceModule {}
