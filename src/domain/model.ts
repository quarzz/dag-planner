import { z } from 'zod'
import { validDay, weekdays } from './calendar'

const day = z.string().refine(validDay, 'Use a real date in YYYY-MM-DD format.')
const title = z.string().refine((s) => !!s.trim(), 'Enter a title.')
const duration = z.number().int().positive('Enter a positive number of working days.')
export const MAX_START_LAYER = 1000
const id = z
  .string()
  .regex(
    /^[\p{L}_][\p{L}\p{N}_.-]*$/u,
    'Start IDs with a letter or underscore and use letters, digits, _, - or .',
  )
  .refine((s) => !(s in Object.prototype), 'Reserved ID. Choose another task ID.')
const link = z.string().refine((s) => {
  try {
    return ['http:', 'https:', 'obsidian:', 'mailto:', 'file:'].includes(new URL(s).protocol)
  } catch {
    return false
  }
}, 'Enter a valid http, https, obsidian, mailto or file URL.')
const taskSchema = z.strictObject({
  title,
  days: duration,
  remaining: duration.optional(),
  description: z.string().optional(),
  after: z.array(id).optional(),
  layer: z.number().int().min(1).max(MAX_START_LAYER).optional(),
  completed: day.optional(),
  links: z.array(link).optional(),
  color: z
    .string()
    .regex(/^([a-zA-Z]+|#[\da-fA-F]{6})$/, 'Use a color name or #rrggbb.')
    .optional(),
})
export const projectSchema = z.strictObject({
  version: z.literal(1),
  name: title,
  start: day,
  workdays: z
    .array(z.enum(weekdays))
    .min(1, 'Select at least one working day.')
    .refine((a) => new Set(a).size === a.length, 'Remove repeated weekdays.'),
  order: z.array(id).optional(),
  tasks: z.record(id, taskSchema),
})
export type Project = z.infer<typeof projectSchema>
export type Task = z.infer<typeof taskSchema>
export type Tasks = Project['tasks']

export function emptyProject(start: string): Project {
  return { version: 1, name: 'Untitled project', start, workdays: weekdays.slice(0, 5), tasks: {} }
}

export function newId(title: string, tasks: Tasks) {
  const slug = title
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-|-$/g, '')
  const base = /^\p{L}/u.test(slug) ? slug : 'task' + (slug ? '-' + slug : '')
  let result = base
  for (let i = 2; result in tasks; i++) result = base + '-' + i
  return result
}
