import { nextDay, workingDay } from './calendar'
import { analyze, checkOrder, completedFirst, missing } from './graph'
import type { Project } from './model'

export type Entry = { start?: string; finish: string; blocked: boolean; overdue: boolean }
const latest = (days: string[]) => days.reduce((a, b) => (a > b ? a : b), '')

export function schedule(project: Project, today: string) {
  const { tasks, workdays } = project
  const graph = analyze(tasks)
  if (project.order) checkOrder(tasks, project.order)
  const order = completedFirst(tasks, project.order ?? graph.layers.flat())
  const done = order.filter((i) => tasks[i].completed)
  const queue = order.slice(done.length)
  const dates: Record<string, Entry> = {}
  for (const i of done) dates[i] = { finish: tasks[i].completed!, blocked: false, overdue: false }
  const lastActual = latest(done.map((i) => dates[i].finish))
  // The planned start is inclusive. A day already used to finish work is not.
  let cursor = project.start
  if (queue.length && lastActual && lastActual >= cursor) cursor = nextDay(lastActual)
  let remaining = 0
  for (const [index, id] of queue.entries()) {
    const t = tasks[id]
    const days = t.remaining ?? t.days
    const start = workingDay(cursor, workdays)
    const finish = workingDay(start, workdays, days)
    dates[id] = { start, finish, blocked: missing(id, tasks).length > 0, overdue: finish < today }
    remaining += days
    if (index < queue.length - 1) cursor = nextDay(finish)
  }
  return {
    ...graph,
    order,
    done,
    queue,
    dates,
    remaining,
    finish: latest(order.map((i) => dates[i].finish)),
    layerDates: graph.layers.map((layer) => latest(layer.map((i) => dates[i].finish))),
  }
}
export type Plan = ReturnType<typeof schedule>
