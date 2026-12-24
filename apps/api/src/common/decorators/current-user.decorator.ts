import { createParamDecorator, type ExecutionContext } from '@nestjs/common'
import type { Request } from 'express'
import type { UserWithProfileEntity } from '../../modules/users/users.service.js'

export type AuthenticatedUser = UserWithProfileEntity & {
  sid: string
}

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedUser | null => {
    const request = ctx.switchToHttp().getRequest<Request & { user?: AuthenticatedUser }>()

    return request.user ?? null
  },
)
