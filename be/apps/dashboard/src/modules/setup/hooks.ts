import { useQuery } from '@tanstack/react-query'

import { fetchSetupStatus, SETUP_STATUS_QUERY_KEY } from './api'

export function useSetupStatusQuery(options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: SETUP_STATUS_QUERY_KEY,
    queryFn: fetchSetupStatus,
    staleTime: 10 * 1000,
    retry: false,
    enabled: options?.enabled ?? true,
  })
}
