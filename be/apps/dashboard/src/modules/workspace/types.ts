export type WorkspaceRole = 'member' | 'admin' | 'owner'
export type InviteRole = 'member' | 'admin'

export interface WorkspaceMember {
  id: string
  userId: string
  name: string
  email: string
  image: string | null
  role: WorkspaceRole
  status: 'active' | 'suspended'
  joinedAt: string
}

export interface WorkspaceInvitation {
  id: string
  email: string
  role: InviteRole
  expiresAt: string
  createdAt: string
  invitedByName: string | null
  expired: boolean
}

export interface WorkspaceMembersResponse {
  members: WorkspaceMember[]
  invitations: WorkspaceInvitation[]
}

export interface CreateInvitationPayload {
  email: string
  role: InviteRole
}

export interface CreateInvitationResponse {
  invitation: WorkspaceInvitation
  inviteUrl: string
  expiresInDays: number
}

export type InvitationState = 'valid' | 'expired' | 'accepted' | 'not-found'

export interface InvitationDetail {
  state: InvitationState
  workspaceName: string | null
  workspaceSlug: string | null
  inviterName: string | null
  email: string | null
  role: InviteRole | null
  expiresAt: string | null
  accountExists: boolean
  requiresPassword: boolean
}

export interface AcceptInvitationPayload {
  name?: string
  password?: string
}

export interface AcceptInvitationResponse {
  ok: boolean
  /** 账号已有密码：需要对方用原密码登录，而不是自动登录 */
  requiresSignIn: boolean
  workspaceSlug: string
  workspaceName: string
  email: string
}
