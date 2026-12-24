import { Injectable, UnauthorizedException } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { PassportStrategy } from '@nestjs/passport'
import type { Request } from 'express'
import { ExtractJwt, Strategy } from 'passport-jwt'
import type { Env } from '../../../infrastructure/config/env.schema.js'
import { CacheService } from '../../../infrastructure/cache/cache.service.js'
import { UsersService } from '../../users/users.service.js'

export interface AccessTokenPayload {
  sub: string
  email: string
  sid: string
}

function cookieExtractor(req: Request): string | null {
  if (req && req.cookies && typeof req.cookies === 'object') {
    return (req.cookies as Record<string, string>)['access_token'] ?? null
  }
  return null
}

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(
    config: ConfigService<Env, true>,
    private readonly usersService: UsersService,
    private readonly cache: CacheService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromExtractors([
        cookieExtractor,
        ExtractJwt.fromAuthHeaderAsBearerToken(),
      ]),
      ignoreExpiration: false,
      secretOrKey: config.get('JWT_ACCESS_SECRET', { infer: true }),
    })
  }

  async validate(payload: AccessTokenPayload) {
    if (!payload.sid) {
      throw new UnauthorizedException('Invalid access token session')
    }

    const session = await this.cache.get(`session:${payload.sub}:${payload.sid}`)

    if (!session) {
      throw new UnauthorizedException('Session expired or revoked')
    }

    const user = await this.usersService.findById(payload.sub)

    if (!user) {
      throw new UnauthorizedException('User no longer exists')
    }

    return {
      ...user,
      sid: payload.sid,
    }
  }
}
