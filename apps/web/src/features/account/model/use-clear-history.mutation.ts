import { useMutation, useQueryClient } from '@tanstack/vue-query'
import { api } from '@/shared/api/client'
import { queryKeys } from '@/shared/api/query-keys'

export function useClearHistoryMutation() {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: () => api.history.clear(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.recommendations.collection })
    },
  })
}
