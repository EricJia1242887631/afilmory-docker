import { Button, Input } from '@afilmory/ui'
import { clsxm } from '@afilmory/utils'
import { Check, Copy, Loader2, MailPlus, ShieldCheck, Trash2, UserRound, X } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { useAuthUserValue } from '~/atoms/auth'
import { getRequestErrorMessage } from '~/lib/errors'

import {
  useCreateInvitationMutation,
  useRemoveMemberMutation,
  useRevokeInvitationMutation,
  useUpdateMemberRoleMutation,
  useWorkspaceMembersQuery,
} from '../hooks'
import type { CreateInvitationResponse, InviteRole, WorkspaceMember, WorkspaceRole } from '../types'

/**
 * 内网 http 下 `navigator.clipboard` 是 undefined（非安全上下文），
 * 直接调用会静默失败——而「复制邀请链接」是这个页面最关键的交互。
 * 因此保留 execCommand 兜底。
 */
async function copyText(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text)
      return true
    }
  }
  catch {
    // 继续走兜底
  }

  try {
    const textarea = document.createElement('textarea')
    textarea.value = text
    textarea.setAttribute('readonly', 'true')
    textarea.style.position = 'fixed'
    textarea.style.top = '0'
    textarea.style.opacity = '0'
    document.body.appendChild(textarea)
    textarea.select()
    const ok = document.execCommand('copy')
    document.body.removeChild(textarea)
    return ok
  }
  catch {
    return false
  }
}

/**
 * 服务端可能返回 `2026-12-20 12:28:46` 这种没有 `T` 的时间戳，
 * 直接 `new Date()` 在 Safari 上会得到 Invalid Date。统一转一次。
 */
function parseTimestamp(value: string): number {
  const normalized = value.includes('T') ? value : value.replace(' ', 'T')
  const time = new Date(normalized).getTime()
  return Number.isNaN(time) ? 0 : time
}

function formatDate(value: string): string {
  const time = parseTimestamp(value)
  if (time === 0) {
    return value
  }
  return new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' }).format(new Date(time))
}

const ROLE_ICON: Record<WorkspaceRole, typeof UserRound> = {
  owner: ShieldCheck,
  admin: ShieldCheck,
  member: UserRound,
}

function MemberAvatar({ name, image }: { name: string, image: string | null }) {
  const [failed, setFailed] = useState(false)
  const initial = name.trim().charAt(0).toUpperCase() || '?'

  if (image && !failed) {
    return (
      <img
        src={image}
        alt=""
        className="border-fill-tertiary/40 size-9 shrink-0 rounded-full border object-cover"
        onError={() => setFailed(true)}
      />
    )
  }

  return (
    <span className="bg-fill/10 text-text-secondary flex size-9 shrink-0 items-center justify-center rounded-full text-sm font-medium">
      {initial}
    </span>
  )
}

export function WorkspaceMembersPanel() {
  const { t } = useTranslation()
  const currentUser = useAuthUserValue()
  const membersQuery = useWorkspaceMembersQuery()
  const createMutation = useCreateInvitationMutation()
  const revokeMutation = useRevokeInvitationMutation()
  const roleMutation = useUpdateMemberRoleMutation()
  const removeMutation = useRemoveMemberMutation()

  const [inviteOpen, setInviteOpen] = useState(false)
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<InviteRole>('member')
  const [created, setCreated] = useState<CreateInvitationResponse | null>(null)
  const [copied, setCopied] = useState(false)
  const [pendingRemoveId, setPendingRemoveId] = useState<string | null>(null)

  const members = membersQuery.data?.members ?? []
  const invitations = membersQuery.data?.invitations ?? []

  const handleCreate = () => {
    const normalized = email.trim()
    if (!normalized) {
      return
    }

    createMutation.mutate(
      { email: normalized, role },
      {
        onSuccess: (result) => {
          setCreated(result)
          setCopied(false)
          setEmail('')
          toast.success(t('members.invite.created'))
        },
        onError: (error: unknown) => {
          toast.error(t('members.invite.failed'), {
            description: getRequestErrorMessage(error, t('common.retry-later')),
          })
        },
      },
    )
  }

  const handleCopy = async () => {
    if (!created) {
      return
    }
    const ok = await copyText(created.inviteUrl)
    setCopied(ok)
    if (ok) {
      toast.success(t('members.invite.copied'))
    }
    else {
      toast.error(t('members.invite.copy-failed'))
    }
  }

  const handleRoleChange = (member: WorkspaceMember, next: InviteRole) => {
    roleMutation.mutate(
      { membershipId: member.id, role: next },
      {
        onSuccess: () => toast.success(t('members.member.role-updated')),
        onError: (error: unknown) => {
          toast.error(t('members.member.action-failed'), {
            description: getRequestErrorMessage(error, t('common.retry-later')),
          })
        },
      },
    )
  }

  const handleRemove = (member: WorkspaceMember) => {
    removeMutation.mutate(member.id, {
      onSuccess: () => {
        setPendingRemoveId(null)
        toast.success(t('members.member.removed'))
      },
      onError: (error: unknown) => {
        toast.error(t('members.member.action-failed'), {
          description: getRequestErrorMessage(error, t('common.retry-later')),
        })
      },
    })
  }

  return (
    <div className="space-y-6">
      {/* 成员列表 */}
      <section className="border-fill-tertiary/40 bg-background-tertiary rounded-xl border">
        <header className="border-fill-tertiary/30 flex items-center justify-between border-b px-5 py-3.5">
          <div>
            <h2 className="text-text text-sm font-semibold">
              {t('members.list.title')}
              <span className="text-text-tertiary ml-2 font-normal">{members.length}</span>
            </h2>
            <p className="text-text-tertiary mt-1 text-xs">{t('members.list.description')}</p>
          </div>
          <Button
            variant={inviteOpen ? 'secondary' : 'primary'}
            size="sm"
            onClick={() => {
              setInviteOpen(open => !open)
              setCreated(null)
            }}
          >
            <MailPlus className="size-3.5" aria-hidden="true" />
            {inviteOpen ? t('members.invite.close') : t('members.invite.open')}
          </Button>
        </header>

        {membersQuery.isLoading ? (
          <div className="text-text-tertiary flex items-center justify-center py-10 text-sm">
            <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" />
            {t('members.loading')}
          </div>
        ) : membersQuery.isError ? (
          <div className="text-red px-5 py-6 text-sm">
            {getRequestErrorMessage(membersQuery.error, t('members.load-failed'))}
          </div>
        ) : (
          <ul className="divide-fill-tertiary/25 divide-y">
            {members.map((member) => {
              const isSelf = member.userId === currentUser?.id
              const canManage = member.role !== 'owner' && !isSelf
              const RoleIcon = ROLE_ICON[member.role]
              const busy
                = (roleMutation.isPending && roleMutation.variables?.membershipId === member.id)
                  || (removeMutation.isPending && removeMutation.variables === member.id)

              return (
                <li key={member.id} className="flex flex-wrap items-center gap-3 px-5 py-3.5">
                  <MemberAvatar name={member.name} image={member.image} />

                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="text-text truncate text-sm font-medium">{member.name}</span>
                      {isSelf ? (
                        <span className="bg-fill/10 text-text-tertiary rounded px-1.5 py-0.5 text-[10px]">
                          {t('members.member.self')}
                        </span>
                      ) : null}
                      {member.status === 'suspended' ? (
                        <span className="bg-amber/15 text-amber rounded px-1.5 py-0.5 text-[10px]">
                          {t('members.member.suspended')}
                        </span>
                      ) : null}
                    </div>
                    <p className="text-text-tertiary mt-0.5 truncate text-xs">{member.email}</p>
                  </div>

                  <span
                    className={clsxm(
                      'inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs',
                      member.role === 'member' ? 'bg-fill/8 text-text-secondary' : 'bg-accent/12 text-accent',
                    )}
                  >
                    <RoleIcon className="size-3.5" aria-hidden="true" />
                    {t(`members.role.${member.role}`)}
                  </span>

                  {canManage ? (
                    <div className="flex items-center gap-1.5">
                      <select
                        value={member.role === 'admin' ? 'admin' : 'member'}
                        disabled={busy}
                        onChange={event => handleRoleChange(member, event.target.value as InviteRole)}
                        className="border-fill-tertiary/50 bg-background text-text-secondary focus:border-accent/50 rounded-md border px-2 py-1 text-xs outline-none disabled:opacity-50"
                        aria-label={t('members.member.role-label')}
                      >
                        <option value="member">{t('members.role.member')}</option>
                        <option value="admin">{t('members.role.admin')}</option>
                      </select>

                      {pendingRemoveId === member.id ? (
                        <>
                          <Button
                            variant="text"
                            size="xs"
                            className="text-red"
                            disabled={busy}
                            onClick={() => handleRemove(member)}
                          >
                            {t('members.member.confirm-remove')}
                          </Button>
                          <Button variant="text" size="xs" onClick={() => setPendingRemoveId(null)}>
                            {t('common.cancel')}
                          </Button>
                        </>
                      ) : (
                        <Button
                          variant="text"
                          size="xs"
                          className="text-text-tertiary hover:text-red"
                          disabled={busy}
                          onClick={() => setPendingRemoveId(member.id)}
                          aria-label={t('members.member.remove')}
                        >
                          {busy ? (
                            <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                          ) : (
                            <Trash2 className="size-3.5" aria-hidden="true" />
                          )}
                        </Button>
                      )}
                    </div>
                  ) : null}
                </li>
              )
            })}
          </ul>
        )}
      </section>

      {/* 邀请表单 */}
      {inviteOpen ? (
        <section className="border-fill-tertiary/40 bg-background-tertiary rounded-xl border p-5">
          <h3 className="text-text text-sm font-semibold">{t('members.invite.title')}</h3>
          <p className="text-text-tertiary mt-1 text-xs">{t('members.invite.description')}</p>

          <div className="mt-4 flex flex-wrap items-end gap-3">
            <div className="min-w-0 flex-1 basis-full sm:min-w-[220px] sm:basis-auto">
              <label htmlFor="invite-email" className="text-text-secondary mb-1.5 block text-xs">
                {t('members.invite.email-label')}
              </label>
              <Input
                id="invite-email"
                type="email"
                value={email}
                placeholder={t('members.invite.email-placeholder')}
                autoComplete="off"
                spellCheck={false}
                onChange={event => setEmail(event.currentTarget.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault()
                    handleCreate()
                  }
                }}
              />
            </div>

            <div>
              <label htmlFor="invite-role" className="text-text-secondary mb-1.5 block text-xs">
                {t('members.invite.role-label')}
              </label>
              <select
                id="invite-role"
                value={role}
                onChange={event => setRole(event.target.value as InviteRole)}
                className="border-fill-tertiary/50 bg-background text-text h-9 rounded-md border px-2.5 text-sm outline-none focus:border-accent/50"
              >
                <option value="member">{t('members.role.member')}</option>
                <option value="admin">{t('members.role.admin')}</option>
              </select>
            </div>

            <Button
              variant="primary"
              size="sm"
              onClick={handleCreate}
              disabled={!email.trim()}
              isLoading={createMutation.isPending}
              loadingText={t('members.invite.generating')}
            >
              {t('members.invite.generate')}
            </Button>
          </div>

          {created ? (
            <div className="border-accent/30 bg-accent/8 mt-4 rounded-lg border p-3.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-accent text-xs font-medium">{t('members.invite.link-title')}</p>
                <span className="text-text-tertiary text-[10px]">{t('members.invite.link-once')}</span>
              </div>
              <div className="mt-2 flex items-center gap-2">
                <code className="text-text bg-background min-w-0 flex-1 truncate rounded px-2 py-1.5 font-mono text-xs">
                  {created.inviteUrl}
                </code>
                <Button variant={copied ? 'secondary' : 'primary'} size="sm" onClick={handleCopy}>
                  {copied ? (
                    <Check className="size-3.5" aria-hidden="true" />
                  ) : (
                    <Copy className="size-3.5" aria-hidden="true" />
                  )}
                  {copied ? t('members.invite.copied-short') : t('members.invite.copy')}
                </Button>
              </div>
              <p className="text-text-tertiary mt-2 text-[11px]">
                {t('members.invite.link-hint', { days: created.expiresInDays })}
              </p>
            </div>
          ) : null}
        </section>
      ) : null}

      {/* 待接受邀请 */}
      <section className="border-fill-tertiary/40 bg-background-tertiary rounded-xl border">
        <header className="border-fill-tertiary/30 border-b px-5 py-3.5">
          <h2 className="text-text text-sm font-semibold">
            {t('members.pending.title')}
            <span className="text-text-tertiary ml-2 font-normal">{invitations.length}</span>
          </h2>
          <p className="text-text-tertiary mt-1 text-xs">{t('members.pending.description')}</p>
        </header>

        {invitations.length === 0 ? (
          <p className="text-text-tertiary px-5 py-6 text-sm">{t('members.pending.empty')}</p>
        ) : (
          <ul className="divide-fill-tertiary/25 divide-y">
            {invitations.map((invitation) => {
              const daysLeft = Math.ceil((parseTimestamp(invitation.expiresAt) - Date.now()) / 86_400_000)
              return (
                <li key={invitation.id} className="flex flex-wrap items-center gap-3 px-5 py-3.5">
                  <span className="bg-fill/8 text-text-tertiary flex size-9 shrink-0 items-center justify-center rounded-full">
                    <MailPlus className="size-4" aria-hidden="true" />
                  </span>

                  <div className="min-w-0 flex-1">
                    <p className="text-text truncate text-sm">{invitation.email}</p>
                    <p className="text-text-tertiary mt-0.5 text-xs">
                      {t(`members.role.${invitation.role}`)}
                      {' · '}
                      {daysLeft > 0
                        ? t('members.pending.expires-in', { days: daysLeft })
                        : t('members.pending.expires-soon')}
                      {invitation.invitedByName
                        ? ` · ${t('members.pending.invited-by', { name: invitation.invitedByName })}`
                        : ''}
                    </p>
                  </div>

                  <span className="text-text-tertiary text-[11px]">{formatDate(invitation.createdAt)}</span>

                  <Button
                    variant="text"
                    size="xs"
                    className="text-text-tertiary hover:text-red"
                    disabled={revokeMutation.isPending && revokeMutation.variables === invitation.id}
                    onClick={() => {
                      revokeMutation.mutate(invitation.id, {
                        onSuccess: () => toast.success(t('members.pending.revoked')),
                        onError: (error: unknown) => {
                          toast.error(t('members.member.action-failed'), {
                            description: getRequestErrorMessage(error, t('common.retry-later')),
                          })
                        },
                      })
                    }}
                  >
                    {revokeMutation.isPending && revokeMutation.variables === invitation.id ? (
                      <Loader2 className="size-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <X className="size-3.5" aria-hidden="true" />
                    )}
                    {t('members.pending.revoke')}
                  </Button>
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </div>
  )
}
