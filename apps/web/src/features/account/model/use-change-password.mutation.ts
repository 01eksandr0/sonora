import { useMutation } from '@tanstack/vue-query'
import type { ChangePasswordRequest } from '@music-app/shared-types'
import { api } from '@/shared/api/client'

export function useChangePasswordMutation() {
  return useMutation({
    mutationFn: (body: ChangePasswordRequest) => api.auth.changePassword(body),
  })
}
