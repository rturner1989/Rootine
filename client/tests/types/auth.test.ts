import { describe, expect, it } from 'vitest'
import { authResponseSchema, passwordResetResponseSchema, tokenResponseSchema } from '../../src/types/auth'
import authResponseFixture from '../fixtures/api/auth-response.json'

describe('authResponseSchema', () => {
  it('parses a login or registration response', () => {
    expect(authResponseSchema.safeParse(authResponseFixture).success).toBe(true)
  })

  it('rejects a response with no access token', () => {
    const { access_token: _accessToken, ...withoutToken } = authResponseFixture
    expect(authResponseSchema.safeParse(withoutToken).success).toBe(false)
  })

  it('rejects a response whose user fails userSchema', () => {
    const { email: _email, ...userWithoutEmail } = authResponseFixture.user
    expect(authResponseSchema.safeParse({ ...authResponseFixture, user: userWithoutEmail }).success).toBe(false)
  })
})

describe('tokenResponseSchema', () => {
  it('parses a refresh response', () => {
    expect(tokenResponseSchema.safeParse({ access_token: 'fresh' }).success).toBe(true)
  })

  it('rejects the 401 body a dead refresh cookie gets', () => {
    expect(tokenResponseSchema.safeParse({ error: 'Invalid or expired refresh token' }).success).toBe(false)
  })
})

describe('passwordResetResponseSchema', () => {
  it('parses the confirmation message', () => {
    expect(passwordResetResponseSchema.safeParse({ message: 'Password updated' }).success).toBe(true)
  })
})
