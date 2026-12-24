import type { ConfigService } from '@nestjs/config'
import { BadRequestException, PayloadTooLargeException } from '@nestjs/common'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { AvatarStorageService } from './avatar-storage.service.js'
import type { Env } from '../../infrastructure/config/env.schema.js'

describe('AvatarStorageService', () => {
  let service: AvatarStorageService
  let uploadsDir: string

  beforeEach(async () => {
    uploadsDir = await mkdtemp(join(tmpdir(), 'sonora-avatars-'))

    const configMock = {
      get: () => uploadsDir,
    } as unknown as ConfigService
    service = new AvatarStorageService(configMock as unknown as ConfigService<Env, true>)
  })

  afterEach(async () => {
    await rm(uploadsDir, { recursive: true, force: true })
  })

  it.each([
    ['JPEG', 'ffd8ffe000104a464946000101', '.jpg'],
    ['PNG', '89504e470d0a1a0a0000000d4948445200000001000000010806000000', '.png'],
    ['WebP', '52494646100000005745425056503820', '.webp'],
  ])('saves a valid %s image', async (_format, hex, extension) => {
    const buffer = Buffer.from(hex, 'hex')

    const filename = await service.save(buffer)
    const savedFile = await readFile(join(uploadsDir, 'avatars', filename))

    expect(filename).toMatch(new RegExp(`^[0-9a-f-]+\\${extension}$`))
    expect(savedFile).toEqual(buffer)
  })

  it('rejects an empty file', async () => {
    await expect(service.save(Buffer.alloc(0))).rejects.toThrow(BadRequestException)
  })

  it('rejects files larger than 5 MB', async () => {
    const buffer = Buffer.alloc(5 * 1024 * 1024 + 1)

    await expect(service.save(buffer)).rejects.toThrow(PayloadTooLargeException)
  })

  it('rejects data that is not a real image, even if the client claims it is an image', async () => {
    const fakeImage = Buffer.from('This is not a PNG image')

    await expect(service.save(fakeImage)).rejects.toThrow(BadRequestException)
  })
})
