import { useQuery } from '@tanstack/vue-query'
import { api } from '@/shared/api/client'
import { queryKeys } from '@/shared/api/query-keys'

export function useUserSettingsQuery() {
  return useQuery({
    queryKey: queryKeys.users.settings,
    queryFn: () => api.users.getSettings(),
  })
}
