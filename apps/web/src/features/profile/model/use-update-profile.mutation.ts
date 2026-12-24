import { useMutation, useQueryClient } from '@tanstack/vue-query'
import type { UpdateProfileRequest } from '@music-app/shared-types'
import { api } from '@/shared/api/client'
import { queryKeys } from '@/shared/api/query-keys'
import { useSessionStore } from '@/features/auth'

export function useUpdateProfileMutation() {
  const queryClient = useQueryClient()
  const session = useSessionStore()

  return useMutation({
    mutationFn: (body: UpdateProfileRequest) => api.users.updateProfile(body),
    onSuccess: (updatedUser) => {
      queryClient.setQueryData(queryKeys.currentUser, updatedUser)
      session.setSession(updatedUser)
    },
  })
}
