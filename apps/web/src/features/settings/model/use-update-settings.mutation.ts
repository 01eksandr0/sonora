import { useMutation, useQueryClient } from '@tanstack/vue-query'
import type { UpdateUserSettingsRequest } from '@music-app/shared-types'
import { api } from '@/shared/api/client'
import { queryKeys } from '@/shared/api/query-keys'

export function useUpdateSettingsMutation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: (body: UpdateUserSettingsRequest) => api.users.updateSettings(body),
    onSuccess: (settings) => {
      queryClient.setQueryData(queryKeys.users.settings, settings)
    },
  })
}
