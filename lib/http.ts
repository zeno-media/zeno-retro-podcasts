import 'server-only'
import { NextResponse } from 'next/server'
import { ZodError } from 'zod'
import { HttpError } from '@/lib/auth/guards'
import { ZenoError } from '@/lib/zeno'

/** Wraps a route handler: maps known errors to JSON responses. */
export function handle<Args extends unknown[]>(fn: (...args: Args) => Promise<Response>) {
  return async (...args: Args): Promise<Response> => {
    try {
      return await fn(...args)
    } catch (e) {
      return errorResponse(e)
    }
  }
}

export function errorResponse(e: unknown) {
  if (e instanceof HttpError) return NextResponse.json({ error: e.message }, { status: e.status })
  if (e instanceof ZodError) {
    return NextResponse.json({ error: e.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') }, { status: 400 })
  }
  if (e instanceof ZenoError) {
    console.error('Zeno error', e.status, e.code, e.message)
    const status = e.status === 401 || e.status === 403 ? 502 : e.status >= 400 && e.status < 500 ? 400 : 502
    const hint =
      e.status === 403
        ? ' The Zeno API key may lack permission for this (publishing and deleting need a full-access key).'
        : ''
    return NextResponse.json({ error: `Zeno: ${e.message}${hint}`, code: e.code }, { status })
  }
  console.error(e)
  return NextResponse.json({ error: 'Something went wrong' }, { status: 500 })
}
