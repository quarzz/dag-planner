import { Check } from 'lucide-react'
import type { CSSProperties, ButtonHTMLAttributes } from 'react'
import { noon } from '../domain/calendar'
import type { Project, Task } from '../domain/model'
import type { Plan } from '../domain/schedule'

export type Selection = { id: string; from?: string } | null
export interface Shared {
  project: Project
  plan: Plan
  select: (item: Selection) => void
  selection: Selection
  hover: (id: string) => void
  hovered: string
  edit: (id: string) => void
  toggle: (id: string) => void
  change: (modify: (p: Project) => Project) => boolean
}
export const palette = {
  blue: ['#e4f0ff', '#b3cff5', '#5695e8'],
  purple: ['#f0e9ff', '#d5c2fa', '#9a72e5'],
  amber: ['#fff1d9', '#f0d19a', '#e9a33e'],
  green: ['#def5eb', '#abdfc8', '#49b58c'],
  rose: ['#ffe6ee', '#f4bdcc', '#eb7996'],
  cyan: ['#dcf5fb', '#9ddbe9', '#35accc'],
  orange: ['#ffe9dc', '#f3bea1', '#eb8953'],
  gray: ['#eff1f6', '#cdd3e0', '#8c96ac'],
}
export function tint(color = 'blue') {
  const c = CSS.supports('color', color) || Object.hasOwn(palette, color) ? color.toLowerCase() : 'gray'
  const [bg, line, dot] = Object.hasOwn(palette, c)
    ? palette[c as keyof typeof palette]
    : [`color-mix(in srgb,${c} 12%,white)`, `color-mix(in srgb,${c} 32%,white)`, c]
  return { '--tint': bg, '--outline': line, '--dot': dot } as CSSProperties
}
const format = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
export function date(day?: string) {
  return day ? format.format(noon(day)) : '—'
}
export function duration(t: Task) {
  return t.completed ? t.days : (t.remaining ?? t.days)
}
export function IconButton({
  title,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { title: string }) {
  return <button type="button" className="icon-btn" title={title} aria-label={title} {...props} />
}
export function Checkbox({ task, onClick }: { task: Task; onClick: () => void }) {
  const label = (task.completed ? 'Reopen ' : 'Complete ') + task.title
  return (
    <button
      type="button"
      className="check nodrag nopan"
      role="checkbox"
      aria-label={label}
      title={label}
      aria-checked={!!task.completed}
      onDoubleClick={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation()
        onClick()
      }}
    >
      {task.completed && <Check size={14} strokeWidth={3} />}
    </button>
  )
}
