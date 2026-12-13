import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'

import {
  acceptWorkspaceInvitation,
  createWorkspaceInvitation,
  fetchInvitationDetail,
  listWorkspaceMembers,
  removeWorkspaceMember,
  revokeWorkspaceInvitation,
  updateWorkspaceMemberRole,
} from './api'
import type { AcceptInvitationPayload, CreateInvitationPayload } from './types'

export const WORKSPACE_MEMBERS_QUERY_KEY = ['workspace', 'members'] as const

export function useWorkspaceMembersQuery(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: WORKSPACE_MEMBERS_QUERY_KEY,
    queryFn: listWorkspaceMembers,
    staleTime: 30 * 1000,
    enabled: options?.enabled ?? true,
  })
}

export function useCreateInvitationMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (payload: CreateInvitationPayload) => await createWorkspaceInvitation(payload),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: WORKSPACE_MEMBERS_QUERY_KEY })
    },
  })
}

export function useRevokeInvitationMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (invitationId: string) => await revokeWorkspaceInvitation(invitationId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: WORKSPACE_MEMBERS_QUERY_KEY })
    },
  })
}

export function useUpdateMemberRoleMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (params: { membershipId: string, role: 'member' | 'admin' }) =>
      await updateWorkspaceMemberRole(params.membershipId, params.role),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: WORKSPACE_MEMBERS_QUERY_KEY })
    },
  })
}

export function useRemoveMemberMutation() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (membershipId: string) => await removeWorkspaceMember(membershipId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: WORKSPACE_MEMBERS_QUERY_KEY })
    },
  })
}

export function useInvitationDetailQuery(token: string) {
  return useQuery({
    queryKey: ['workspace', 'invitation', token],
    queryFn: async () => await fetchInvitationDetail(token),
    retry: false,
    staleTime: 0,
  })
}

export function useAcceptInvitationMutation(token: string) {
  return useMutation({
    mutationFn: async (payload: AcceptInvitationPayload) => await acceptWorkspaceInvitation(token, payload),
  })
}
