import { useEffect, useRef } from 'react'
import { useLocation, useNavigate } from 'react-router'

import { isPublicRoute } from '~/constants/routes'
import type { SessionResponse } from '~/modules/auth/api/session'
import { useManagedStoragePlansQuery } from '~/modules/storage-plans'
import { useStorageProvidersQuery } from '~/modules/storage-providers'

const STORAGE_SETUP_PATH = '/photos/storage'

type UseRequireStorageProviderArgs = {
  session: SessionResponse | null
  isLoading: boolean
}

export function useRequireStorageProvider({ session, isLoading }: UseRequireStorageProviderArgs) {
  const location = useLocation()
  const navigate = useNavigate()

  const pathname = location.pathname || '/'
  // 存储与计费设置只对 owner 开放（后端 BillingController 是 @TenantRoles('owner')）。
  // 若对 admin / member 也发这些请求，会拿到 403，而 coreApi 的 403 处理器会把
  // 整个后台判定为「无权限」并弹到 /no-access——成员连照片页都进不去。
  const isOwner = session?.requestedMembership?.role === 'owner'
  const shouldCheck
    = !isLoading
      && !!session
      && session.user.role !== 'superadmin'
      && isOwner
      && !isPublicRoute(pathname)
      && !pathname.startsWith('/superadmin')

  const storageProvidersQuery = useStorageProvidersQuery({
    enabled: shouldCheck,
  })

  const managedStoragePlansQuery = useManagedStoragePlansQuery({
    enabled: shouldCheck,
  })

  const hasManagedStoragePlan
    = managedStoragePlansQuery.isSuccess
      && managedStoragePlansQuery.data.managedStorageEnabled
      && Boolean(managedStoragePlansQuery.data.currentPlanId)

  const isCheckingManagedStoragePlan = managedStoragePlansQuery.isPending

  const needsSetup
    = shouldCheck
      && storageProvidersQuery.isSuccess
      && (storageProvidersQuery.data?.providers.length ?? 0) === 0
      && !storageProvidersQuery.isFetching
      && !isCheckingManagedStoragePlan
      && !hasManagedStoragePlan

  const navigateOnceRef = useRef(false)
  useEffect(() => {
    if (navigateOnceRef.current) {
      return
    }
    if (!needsSetup) {
      return
    }
    if (pathname === STORAGE_SETUP_PATH) {
      return
    }

    navigateOnceRef.current = true

    navigate(STORAGE_SETUP_PATH, { replace: true })
  }, [navigate, needsSetup, pathname])
}
