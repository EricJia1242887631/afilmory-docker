import { coreApi } from '~/lib/api-client'
import { camelCaseKeys } from '~/lib/case'

import type {
  AcceptInvitationPayload,
  AcceptInvitationResponse,
  CreateInvitationPayload,
  CreateInvitationResponse,
  InvitationDetail,
  InviteRole,
  WorkspaceMembersResponse,
} from './types'

const WORKSPACE_ENDPOINT = '/workspace'

export async function listWorkspaceMembers() {
  const result = await coreApi<WorkspaceMembersResponse>(`${WORKSPACE_ENDPOINT}/members`)
  return camelCaseKeys<WorkspaceMembersResponse>(result)
}

export async function createWorkspaceInvitation(payload: CreateInvitationPayload) {
  const result = await coreApi<CreateInvitationResponse>(`${WORKSPACE_ENDPOINT}/invitations`, {
    method: 'POST',
    body: payload,
  })
  return camelCaseKeys<CreateInvitationResponse>(result)
}

export async function revokeWorkspaceInvitation(invitationId: string) {
  return await coreApi<{ revoked: boolean }>(`${WORKSPACE_ENDPOINT}/invitations/${invitationId}`, {
    method: 'DELETE',
  })
}

export async function updateWorkspaceMemberRole(membershipId: string, role: InviteRole) {
  const result = await coreApi<{ member: unknown }>(`${WORKSPACE_ENDPOINT}/members/${membershipId}`, {
    method: 'PATCH',
    body: { role },
  })
  return camelCaseKeys<{ member: unknown }>(result)
}

export async function removeWorkspaceMember(membershipId: string) {
  return await coreApi<{ removed: boolean, revokedSessions: number }>(
    `${WORKSPACE_ENDPOINT}/members/${membershipId}`,
    { method: 'DELETE' },
  )
}

/**
 * 公开接口：邀请链接可能在未登录、甚至无租户上下文的裸域名上打开，
 * 因此这里刻意不走任何带会话前置的封装。
 */
export async function fetchInvitationDetail(token: string) {
  const result = await coreApi<InvitationDetail>(`${WORKSPACE_ENDPOINT}/invite-links/${encodeURIComponent(token)}`)
  return camelCaseKeys<InvitationDetail>(result)
}

export async function acceptWorkspaceInvitation(token: string, payload: AcceptInvitationPayload) {
  const result = await coreApi<AcceptInvitationResponse>(
    `${WORKSPACE_ENDPOINT}/invite-links/${encodeURIComponent(token)}/accept`,
    { method: 'POST', body: payload },
  )
  return camelCaseKeys<AcceptInvitationResponse>(result)
}
