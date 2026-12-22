import { z } from 'zod'
import { HttpError } from '@/lib/auth/guards'
import { CATEGORIES } from '@/lib/podcast-meta'

const checkbox = z
  .union([z.literal('on'), z.literal('true'), z.literal('false'), z.literal('')])
  .optional()
  .transform((v) => v === 'on' || v === 'true')

export const showFieldsSchema = z.object({
  title: z.string().trim().min(2, 'at least 2 characters').max(200),
  description: z.string().trim().min(10, 'at least 10 characters').max(4000),
  author: z.string().trim().max(200).optional().default(''),
  category: z
    .string()
    .optional()
    .refine((v) => !v || (CATEGORIES as readonly string[]).includes(v), 'unknown category'),
  language: z.string().trim().min(2).max(10).default('en'),
  explicit: checkbox,
})

const IMAGE_TYPES = ['image/jpeg', 'image/png']
const MAX_COVER_BYTES = 4 * 1024 * 1024 // stays under serverless request limits

export async function readCover(value: FormDataEntryValue | null, opts: { required: boolean }) {
  if (!(value instanceof File) || value.size === 0) {
    if (opts.required) throw new HttpError(400, 'Cover art is required (square JPG or PNG, 1400–3000 px)')
    return undefined
  }
  if (!IMAGE_TYPES.includes(value.type)) throw new HttpError(400, 'Cover art must be a JPG or PNG')
  if (value.size > MAX_COVER_BYTES) throw new HttpError(400, 'Cover art must be under 4 MB')
  const ext = value.type === 'image/png' ? 'png' : 'jpg'
  return { blob: value as Blob, name: `cover.${ext}` }
}
