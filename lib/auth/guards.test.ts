import { describe, expect, it, vi } from 'vitest'
import { assertOwner, HttpError } from './guards'

vi.mock('@/lib/supabase/server', () => ({ createClient: vi.fn() }))
vi.mock('@/lib/supabase/admin', () => ({ createAdminClient: vi.fn() }))

// vi.mock calls are hoisted above the import, so guards.ts sees the mocks.

describe('assertOwner', () => {
  it('passes for the owner', () => {
    expect(() => assertOwner({ owner_id: 'u1' }, 'u1')).not.toThrow()
  })

  it('returns 404 (not 403) for someone else’s show', () => {
    try {
      assertOwner({ owner_id: 'u1' }, 'u2')
      expect.unreachable()
    } catch (e) {
      expect(e).toBeInstanceOf(HttpError)
      expect((e as InstanceType<typeof HttpError>).status).toBe(404)
    }
  })

  it('returns 404 for a missing show', () => {
    expect(() => assertOwner(null, 'u1')).toThrow(HttpError)
  })
})
