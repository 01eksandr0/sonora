import { useMutation, useQueryClient } from '@tanstack/vue-query'
import { api } from '@/shared/api/client'
import { queryKeys } from '@/shared/api/query-keys'
import { useSessionStore } from '@/features/auth'

export function useAvatarMutations() {
  const queryClient = useQueryClient()
  const session = useSessionStore()

  function updateUserCache(updatedUser: Awaited<ReturnType<typeof api.users.uploadAvatar>>) {
    queryClient.setQueryData(queryKeys.currentUser, updatedUser)
    session.setSession(updatedUser)
  }

  const uploadAvatarMutation = useMutation({
    mutationFn: (file: File) => api.users.uploadAvatar(file),
    onSuccess: updateUserCache,
  })

  const deleteAvatarMutation = useMutation({
    mutationFn: () => api.users.deleteAvatar(),
    onSuccess: updateUserCache,
  })

  return {
    uploadAvatarMutation,
    deleteAvatarMutation,
  }
}
