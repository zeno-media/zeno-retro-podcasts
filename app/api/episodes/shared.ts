import { z } from 'zod'

const optionalPositiveInt = z
  .union([z.number(), z.string(), z.null()])
  .optional()
  .transform((v) => (v === '' || v === null || v === undefined ? undefined : Number(v)))
  .pipe(z.number().int().positive().max(100000).optional())

export const episodeFieldsSchema = z.object({
  title: z.string().trim().min(2, 'at least 2 characters').max(300),
  description: z.string().trim().min(1, 'required').max(10000),
  season: optionalPositiveInt,
  episode_number: optionalPositiveInt,
  explicit: z.boolean().optional().default(false),
})
