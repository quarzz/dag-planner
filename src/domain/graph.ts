import { nextDay } from './calendar'
import { MAX_START_LAYER, type Project, type Tasks, type Task } from './model'

export function missing(id: string, tasks: Tasks) {
  return (tasks[id].after ?? []).filter((p) => !tasks[p]?.completed)
}

// Layer numbers shown in the UI start at 1; internal ranks start at 0.
export function prerequisiteLayer(after: readonly string[], rank: Record<string, number>) {
  return after.reduce((layer, parent) => Math.max(layer, rank[parent] + 2), 1)
}

// Kahn's algorithm. Always take the earliest currently available task in priority.
export function analyze(tasks: Tasks, priority: string[] = []) {
  const ids = Object.keys(tasks)
  const children: Record<string, string[]> = Object.fromEntries(ids.map((i) => [i, []]))
  const rank: Record<string, number> = {}
  for (const [id, t] of Object.entries(tasks)) {
    if (
      t.layer !== undefined &&
      (!Number.isSafeInteger(t.layer) || t.layer < 1 || t.layer > MAX_START_LAYER)
    ) {
      throw Error(t.title + ' must have a minimum layer between 1 and ' + MAX_START_LAYER + '.')
    }
    const after = t.after ?? []
    if (new Set(after).size !== after.length) throw Error(t.title + ' has a duplicate prerequisite.')
    for (const p of after) {
      if (p === id) throw Error(t.title + ' cannot depend on itself.')
      if (!Object.hasOwn(tasks, p)) throw Error(t.title + ' refers to missing task "' + p + '".')
      children[p].push(id)
    }
  }
  const pending = new Set([...priority.filter((id) => Object.hasOwn(tasks, id)), ...ids])
  const sorted: string[] = []
  while (pending.size) {
    const id = Array.from(pending).find((i) => tasks[i].after?.every((p) => !pending.has(p)) ?? true)
    if (!id) throw Error('Dependency cycle. Check prerequisites of ' + [...pending].join(', ') + '.')
    const after = tasks[id].after ?? []
    rank[id] = Math.max(prerequisiteLayer(after, rank), tasks[id].layer ?? 1) - 1
    if (tasks[id].completed) {
      const unfinished = missing(id, tasks)
      if (unfinished.length)
        throw Error(
          'Complete ' +
            unfinished.map((p) => tasks[p].title).join(', ') +
            ' before ' +
            tasks[id].title +
            '.',
        )
      const later = after.find((p) => tasks[p].completed! > tasks[id].completed!)
      if (later)
        throw Error(
          tasks[id].title + ' cannot finish before ' + tasks[later].title + '. Check the actual dates.',
        )
    }
    sorted.push(id)
    pending.delete(id)
  }
  const layers: string[][] = []
  for (const id of ids) {
    // Keep empty rows when a chain begins below the first layer.
    while (layers.length <= rank[id]) layers.push([])
    layers[rank[id]].push(id)
  }
  return { children, rank, layers, sorted }
}

export function checkOrder(tasks: Tasks, order: string[]) {
  if (
    order.length !== Object.keys(tasks).length ||
    new Set(order).size !== order.length ||
    order.some((id) => !Object.hasOwn(tasks, id))
  )
    throw Error('Order must list every task ID exactly once.')
  const seen = new Set<string>()
  for (const id of order) {
    const p = tasks[id].after?.find((i) => !seen.has(i))
    if (p) throw Error(tasks[id].title + ' must follow ' + tasks[p].title + '.')
    seen.add(id)
  }
}

export function completedFirst(tasks: Tasks, ids: string[]) {
  return [...ids.filter((i) => tasks[i].completed), ...ids.filter((i) => !tasks[i].completed)]
}

export function moveTask(tasks: Tasks, ids: string[], id: string, index: number) {
  const order = ids.filter((i) => i !== id)
  if (tasks[id].completed || index < 0 || index >= ids.length || tasks[ids[index]].completed)
    throw Error('Move unfinished tasks within the queue.')
  order.splice(index, 0, id)
  checkOrder(tasks, order)
  return order
}

export function setTask(project: Project, id: string, task: Task) {
  const updated = repair(project, { ...project.tasks, [id]: task })
  const finished = project.tasks[id]?.completed
  // Reopening adds work to the existing queue. If this was the only finish
  // holding the queue in place, keep its boundary in the planned start.
  if (
    finished &&
    !task.completed &&
    finished >= project.start &&
    !Object.values(updated.tasks).some((t) => t.completed && t.completed >= finished)
  ) {
    return { ...updated, start: nextDay(finished) }
  }
  return updated
}
export function setTaskLayer(project: Project, id: string, layer?: number) {
  const task = { ...project.tasks[id] }
  if (layer === undefined) delete task.layer
  else task.layer = layer
  return setTask(project, id, task)
}

function repair(project: Project, tasks: Tasks): Project {
  const { sorted } = analyze(tasks, project.order)
  return project.order
    ? { ...project, tasks, order: completedFirst(tasks, sorted) }
    : { ...project, tasks }
}

export function changeEdge(project: Project, from: string, to: string, add: boolean) {
  const t = { ...project.tasks[to] }
  const after = t.after ?? []
  t.after = add ? [...after, from] : after.filter((i) => i !== from)
  if (!t.after.length) delete t.after
  return setTask(project, to, t)
}

export function removeTask(project: Project, id: string, reconnect: boolean) {
  const tasks = { ...project.tasks }
  const parents = tasks[id].after ?? []
  delete tasks[id]
  for (const [key, t] of Object.entries(tasks)) {
    if (!t.after?.includes(id)) continue
    const after = [...new Set(t.after.flatMap((p) => (p === id ? (reconnect ? parents : []) : [p])))]
    tasks[key] = { ...t, after }
    if (!after.length) delete tasks[key].after
  }
  return repair(project, tasks)
}
