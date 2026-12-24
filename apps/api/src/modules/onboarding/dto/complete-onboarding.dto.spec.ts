import 'reflect-metadata'
import { plainToInstance } from 'class-transformer'
import { validate } from 'class-validator'
import { describe, expect, it } from 'vitest'
import { CompleteOnboardingDto } from './complete-onboarding.dto.js'

describe('CompleteOnboardingDto', () => {
  const validData = {
    genres: ['Rock', 'Electronic'],
    artists: ['Radiohead'],
    moods: ['Relaxed'],
  }

  async function validateDto(data: unknown) {
    const dto = plainToInstance(CompleteOnboardingDto, data)
    return validate(dto)
  }

  it('accepts valid data', async () => {
    const errors = await validateDto(validData)

    expect(errors).toHaveLength(0)
  })

  it('trims whitespace from array values', async () => {
    const dto = plainToInstance(CompleteOnboardingDto, {
      genres: [' Rock '],
      artists: [' Radiohead '],
      moods: [' Relaxed '],
    })

    expect(dto.genres).toEqual(['Rock'])
    expect(dto.artists).toEqual(['Radiohead'])
    expect(dto.moods).toEqual(['Relaxed'])

    const errors = await validate(dto)
    expect(errors).toHaveLength(0)
  })

  it('rejects empty arrays', async () => {
    const errors = await validateDto({
      genres: [],
      artists: [],
      moods: [],
    })

    expect(errors.length).toBeGreaterThan(0)
  })

  it('rejects non-string array items', async () => {
    const errors = await validateDto({
      ...validData,
      genres: [123],
    })

    expect(errors.some((error) => error.property === 'genres')).toBe(true)
  })

  it('rejects empty strings', async () => {
    const errors = await validateDto({
      ...validData,
      genres: ['   '],
    })

    expect(errors.some((error) => error.property === 'genres')).toBe(true)
  })

  it('rejects duplicate values', async () => {
    const errors = await validateDto({
      ...validData,
      genres: ['Rock', 'Rock'],
    })

    expect(errors.some((error) => error.property === 'genres')).toBe(true)
  })

  it('rejects missing fields', async () => {
    const errors = await validateDto({
      genres: ['Rock'],
    })

    expect(errors.length).toBeGreaterThan(0)
  })
})
