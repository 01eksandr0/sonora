import { useMutation, useQueryClient } from '@tanstack/vue-query'
import { useRouter } from 'vue-router'
import { api } from '@/shared/api/client'
import { ROUTE_NAMES } from '@/app/router/routes'
import { useSessionStore } from './session.store'

export function useLogoutAllMutation() {
  const router = useRouter()
  const queryClient = useQueryClient()
  const session = useSessionStore()

  return useMutation({
    mutationFn: () => api.auth.logoutAll(),
    onSuccess: () => {
      session.clear()
      queryClient.clear()
      router.push({ name: ROUTE_NAMES.login })
    },
  })
}
