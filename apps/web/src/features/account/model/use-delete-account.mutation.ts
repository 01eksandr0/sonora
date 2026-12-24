import { useMutation, useQueryClient } from '@tanstack/vue-query'
import { useRouter } from 'vue-router'
import type { DeleteAccountRequest } from '@music-app/shared-types'
import { api } from '@/shared/api/client'
import { ROUTE_NAMES } from '@/app/router/routes'
import { useSessionStore } from '@/features/auth'

export function useDeleteAccountMutation() {
  const router = useRouter()
  const queryClient = useQueryClient()
  const session = useSessionStore()

  return useMutation({
    mutationFn: (body: DeleteAccountRequest) => api.users.deleteMe(body),
    onSuccess: () => {
      session.clear()
      queryClient.clear()
      router.push({ name: ROUTE_NAMES.login })
    },
  })
}
