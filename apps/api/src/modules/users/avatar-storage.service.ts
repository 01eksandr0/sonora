import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  NotFoundException,
  PayloadTooLargeException,
} from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import { randomUUID } from 'node:crypto'
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileTypeFromBuffer } from 'file-type'
import type { Env } from '../../infrastructure/config/env.schema.js'

const MAX_FILE_SIZE = 5 * 1024 * 1024

const ALLOWED_TYPES = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
} as const

type AllowedMimeType = keyof typeof ALLOWED_TYPES

const MIME_BY_EXTENSION = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
} as const

const UUID_FILENAME_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.(jpg|png|webp)$/i

@Injectable()
export class AvatarStorageService {
  private readonly uploadDirectory: string

  constructor(config: ConfigService<Env, true>) {
    this.uploadDirectory = resolve(config.get('UPLOADS_DIR', { infer: true }), 'avatars')
  }

  async save(buffer: Buffer): Promise<string> {
    if (buffer.length === 0) {
      throw new BadRequestException('Avatar file is empty.')
    }

    if (buffer.length > MAX_FILE_SIZE) {
      throw new PayloadTooLargeException('Avatar file must not exceed 5 MB.')
    }

    const detectedType = await fileTypeFromBuffer(buffer)

    if (!detectedType || !(detectedType.mime in ALLOWED_TYPES)) {
      throw new BadRequestException('Only JPEG, PNG and WebP images are allowed.')
    }

    const mime = detectedType.mime as AllowedMimeType
    const filename = `${randomUUID()}${ALLOWED_TYPES[mime]}`

    try {
      await mkdir(this.uploadDirectory, { recursive: true })
      await writeFile(resolve(this.uploadDirectory, filename), buffer, { flag: 'wx' })
    } catch {
      throw new InternalServerErrorException('Could not save avatar.')
    }

    return filename
  }

  async read(filename: string): Promise<{ buffer: Buffer; mime: string }> {
    if (!UUID_FILENAME_REGEX.test(filename)) {
      throw new BadRequestException('Invalid avatar filename.')
    }

    try {
      const buffer = await readFile(resolve(this.uploadDirectory, filename))
      const extension = filename.split('.').pop() as keyof typeof MIME_BY_EXTENSION
      const detectedType = await fileTypeFromBuffer(buffer)

      if (!detectedType || detectedType.mime !== MIME_BY_EXTENSION[extension]) {
        throw new NotFoundException('Avatar not found.')
      }

      return {
        buffer,
        mime: detectedType.mime,
      }
    } catch (error) {
      if (error instanceof BadRequestException || error instanceof NotFoundException) {
        throw error
      }

      if ((error as NodeJS.ErrnoException).code === 'ENOENT') {
        throw new NotFoundException('Avatar not found.')
      }

      throw new InternalServerErrorException('Could not read avatar.')
    }
  }

  async remove(filename: string): Promise<void> {
    if (!UUID_FILENAME_REGEX.test(filename)) {
      return
    }

    try {
      await unlink(resolve(this.uploadDirectory, filename))
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        throw new InternalServerErrorException('Could not remove avatar.')
      }
    }
  }
}
